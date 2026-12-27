import { NextResponse } from "next/server";
import { Type } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { GeminiBusyError, generateWithFallback } from "@/lib/gemini";

const requestSchema = z.object({
  skills: z.string().trim().min(2, "Please enter at least a few skills.").max(1500),
  domain: z.string().trim().min(2, "Please enter your domain or degree.").max(200),
  experience: z.string().trim().min(1, "Please select your experience level.").max(80),
  preferences: z.string().trim().max(1000).optional().nullable(),
});

interface RecommendedRole {
  title: string;
  fit_score: number;
  why_it_fits: string;
  skills_to_highlight: string[];
  skills_to_add: string[];
}

interface RecommendedCompany {
  name: string;
  category: string;
  why_consider: string;
  careers_hint: string;
}

interface RecommendOutput {
  roles?: RecommendedRole[];
  companies?: RecommendedCompany[];
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to use Role Finder." },
        { status: 401 }
      );
    }

    const body: unknown = await request.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message;
      return NextResponse.json(
        { error: msg || "Please fill out all required fields." },
        { status: 400 }
      );
    }

    const { skills, domain, experience, preferences } = parsed.data;

    const prompt = `You are a practical career advisor with broad knowledge across engineering, data, healthcare, design, finance, law, business, and operations.

Based on the candidate's profile below, return a single JSON response with:
1. "roles": 3 to 5 best-fit job roles, ranked strongest-fit first. Each item must have:
   - title: concise role title
   - fit_score: integer 0–100 (honest fit score)
   - why_it_fits: concise 1–2 sentence explanation tied directly to their skills, domain, experience, and preferences
   - skills_to_highlight: array of matching skills they already have
   - skills_to_add: array of 1–3 realistic next skills to strengthen their profile
2. "companies": 6 to 8 notable companies known for actively hiring in this domain and experience band (matching any location/environment preferences if mentioned). Each item must have:
   - name: real company name
   - category: short label (e.g., "Big Tech", "Startup", "Healthcare Network", "Consulting", "Fintech", "Product")
   - why_consider: 1 concise sentence explaining why it fits their profile/preferences
   - careers_hint: short search hint (e.g., "Search careers page for SDE-1 / Software Engineer")

CANDIDATE PROFILE:
- Skills: ${skills}
- Domain / Degree: ${domain}
- Years of Experience: ${experience}
- Preferences & Specifics: ${preferences || "None specified"}`;

    const { data } = await generateWithFallback<RecommendOutput>({
      chain: "default",
      contents: prompt,
      config: {
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            roles: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  fit_score: { type: Type.INTEGER },
                  why_it_fits: { type: Type.STRING },
                  skills_to_highlight: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  skills_to_add: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: [
                  "title",
                  "fit_score",
                  "why_it_fits",
                  "skills_to_highlight",
                  "skills_to_add",
                ],
              },
            },
            companies: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  category: { type: Type.STRING },
                  why_consider: { type: Type.STRING },
                  careers_hint: { type: Type.STRING },
                },
                required: [
                  "name",
                  "category",
                  "why_consider",
                  "careers_hint",
                ],
              },
            },
          },
          required: ["roles", "companies"],
        },
      },
    });

    const roles: RecommendedRole[] = Array.isArray(data.roles)
      ? data.roles.slice(0, 5).map((r) => ({
          title: String(r.title || "Recommended Role"),
          fit_score: Math.max(
            0,
            Math.min(100, Math.round(Number(r.fit_score) || 70))
          ),
          why_it_fits: String(r.why_it_fits || ""),
          skills_to_highlight: Array.isArray(r.skills_to_highlight)
            ? r.skills_to_highlight.filter((s): s is string => typeof s === "string")
            : [],
          skills_to_add: Array.isArray(r.skills_to_add)
            ? r.skills_to_add.filter((s): s is string => typeof s === "string")
            : [],
        }))
      : [];

    const companies: RecommendedCompany[] = Array.isArray(data.companies)
      ? data.companies.slice(0, 8).map((c) => ({
          name: String(c.name || ""),
          category: String(c.category || "Company"),
          why_consider: String(c.why_consider || ""),
          careers_hint: String(c.careers_hint || "Search official careers page"),
        }))
      : [];

    return NextResponse.json({ roles, companies }, { status: 200 });
  } catch (err) {
    if (err instanceof GeminiBusyError) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    console.error("[/api/build/recommend] Error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not find role recommendations. Please try again.",
      },
      { status: 500 }
    );
  }
}
