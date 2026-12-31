import { NextResponse } from "next/server";
import { Type } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { GeminiBusyError, generateWithFallback } from "@/lib/gemini";

const requestSchema = z.object({
  analysisId: z.string().uuid("Invalid analysis ID."),
  mode: z.enum(["improve", "rebuild"]),
});

const resumeResponseSchema = {
  type: Type.OBJECT,
  properties: {
    full_name: { type: Type.STRING },
    contact_line: { type: Type.STRING },
    summary: { type: Type.STRING },
    skills: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          items: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ["category", "items"],
      },
    },
    experience: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          role: { type: Type.STRING },
          company: { type: Type.STRING },
          duration: { type: Type.STRING },
          bullets: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ["role", "company", "duration", "bullets"],
      },
    },
    projects: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          tech: { type: Type.STRING },
          bullets: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ["name", "tech", "bullets"],
      },
    },
    education: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          degree: { type: Type.STRING },
          institution: { type: Type.STRING },
          duration: { type: Type.STRING },
          details: { type: Type.STRING },
        },
        required: ["degree", "institution", "duration"],
      },
    },
    certifications: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    changes_made: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    estimated_new_score: { type: Type.INTEGER },
  },
  required: [
    "full_name",
    "summary",
    "skills",
    "experience",
    "projects",
    "education",
    "changes_made",
    "estimated_new_score",
  ],
};

interface RawGeneratedResume {
  full_name?: string;
  contact_line?: string;
  summary?: string;
  skills?: Array<{ category?: string; items?: string[] }>;
  experience?: Array<{
    role?: string;
    company?: string;
    duration?: string;
    bullets?: string[];
  }>;
  projects?: Array<{ name?: string; tech?: string; bullets?: string[] }>;
  education?: Array<{
    degree?: string;
    institution?: string;
    duration?: string;
    details?: string;
  }>;
  certifications?: string[];
  changes_made?: string[];
  estimated_new_score?: number;
}

export async function POST(request: Request) {
  let step = "init";
  try {
    step = "auth";
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) {
      console.error("[/api/resumes/generate]", step, authError);
    }

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to generate a resume." },
        { status: 401 }
      );
    }

    step = "validate_body";
    const body: unknown = await request.json();
    const parsedRequest = requestSchema.safeParse(body);
    if (!parsedRequest.success) {
      return NextResponse.json(
        { error: "Invalid request parameters." },
        { status: 400 }
      );
    }

    const { analysisId, mode } = parsedRequest.data;

    step = "analysis_lookup";
    const { data: analysis, error: analysisError } = await supabase
      .from("analyses")
      .select(
        "id, resume_id, job_title, company_name, job_description, match_score, missing_skills, matched_skills"
      )
      .eq("id", analysisId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (analysisError) {
      console.error("[/api/resumes/generate]", step, analysisError);
      return NextResponse.json(
        { error: `Failed to load analysis: ${analysisError.message}` },
        { status: 500 }
      );
    }

    if (!analysis) {
      return NextResponse.json(
        { error: "Analysis not found." },
        { status: 404 }
      );
    }

    if (!analysis.resume_id) {
      return NextResponse.json(
        {
          error:
            "The original resume file for this scan was deleted. Please run a new scan on /analyze to generate an optimized resume.",
        },
        { status: 400 }
      );
    }

    step = "resume_lookup";
    const { data: resume, error: resumeError } = await supabase
      .from("resumes")
      .select("id, extracted_text")
      .eq("id", analysis.resume_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (resumeError) {
      console.error("[/api/resumes/generate]", step, resumeError);
      return NextResponse.json(
        { error: `Failed to load linked resume: ${resumeError.message}` },
        { status: 500 }
      );
    }

    if (!resume) {
      return NextResponse.json(
        {
          error:
            "The original resume file for this scan was deleted. Please run a new scan on /analyze to generate an optimized resume.",
        },
        { status: 400 }
      );
    }

    const matchedList = Array.isArray(analysis.matched_skills)
      ? (analysis.matched_skills as string[])
      : [];
    const missingList = Array.isArray(analysis.missing_skills)
      ? (analysis.missing_skills as string[])
      : [];

    const modeInstructions =
      mode === "rebuild"
        ? `MODE: REBUILD (ATS-Optimized Fresh Resume)
- Completely restructure the resume into a clean, modern, ATS-friendly layout tailored specifically for the target role.
- Craft a sharp 2-3 line Professional Summary highlighting the candidate's most relevant real strengths.
- Reorder sections, skills, experience bullets, and projects so the most relevant evidence appears first.
- Explicitly address every supportable missing keyword/skill using truthful phrasing.`
        : `MODE: IMPROVE (Polish Existing Structure)
- Keep the candidate's existing resume structure and section flow.
- Sharpen bullet points using strong action verbs, fix phrasing/clarity, and weave in relevant missing keywords where genuinely supported by the candidate's background.`;

    const prompt = `You are an expert ATS resume writer and career coach.

${modeInstructions}

TARGET ROLE: ${analysis.job_title}${analysis.company_name ? ` at ${analysis.company_name}` : ""}
CURRENT MATCH SCORE: ${analysis.match_score}%
MATCHED SKILLS: ${matchedList.join(", ") || "None"}
MISSING SKILLS TO ADDRESS (ONLY IF TRUTHFULLY SUPPORTED): ${missingList.join(", ") || "None"}

ROLE BENCHMARK / JOB DESCRIPTION:
"""
${analysis.job_description || ""}
"""

STRICT HONESTY GUARDRAIL & 90+ TARGET:
- Optimize the resume to score 90 or above against the target role rubric (matching key required skills, ATS-friendly single-column structure, clean standard section headings, 10–12pt body font guidance, strong action verbs).
- NEVER invent fake companies, job titles, degrees, dates, certifications, or fake numerical metrics.
- Only use facts present in the candidate's original resume.
- If a bullet would benefit from a metric the candidate did NOT provide, insert a clear placeholder like "[add metric, e.g., % or count]".
- Extract full_name and contact_line from the original resume.
- Provide 3 to 5 concise notes in changes_made explaining what was improved.
- Provide a realistic estimated_new_score (0-100 integer).

ORIGINAL RESUME TEXT:
"""
${resume.extracted_text}
"""`;

    step = "gemini_call";
    const { data: raw } = await generateWithFallback<RawGeneratedResume>({
      chain: "default",
      timeoutMs: 40_000,
      contents: prompt,
      config: {
        temperature: 0.15,
        responseMimeType: "application/json",
        responseSchema: resumeResponseSchema,
      },
    });

    step = "normalize_response";
    const normalized = {
      full_name:
        typeof raw.full_name === "string" && raw.full_name.trim()
          ? raw.full_name.trim()
          : "Candidate Name",
      contact_line: typeof raw.contact_line === "string" ? raw.contact_line : "",
      summary: typeof raw.summary === "string" ? raw.summary : "",
      skills: Array.isArray(raw.skills)
        ? raw.skills.map((s) => ({
            category: String(s.category || "Skills"),
            items: Array.isArray(s.items)
              ? s.items.filter((i): i is string => typeof i === "string")
              : [],
          }))
        : [],
      experience: Array.isArray(raw.experience)
        ? raw.experience.map((e) => ({
            role: String(e.role || ""),
            company: String(e.company || ""),
            duration: String(e.duration || ""),
            bullets: Array.isArray(e.bullets)
              ? e.bullets.filter((b): b is string => typeof b === "string")
              : [],
          }))
        : [],
      projects: Array.isArray(raw.projects)
        ? raw.projects.map((p) => ({
            name: String(p.name || ""),
            tech: String(p.tech || ""),
            bullets: Array.isArray(p.bullets)
              ? p.bullets.filter((b): b is string => typeof b === "string")
              : [],
          }))
        : [],
      education: Array.isArray(raw.education)
        ? raw.education.map((ed) => ({
            degree: String(ed.degree || ""),
            institution: String(ed.institution || ""),
            duration: String(ed.duration || ""),
            details: typeof ed.details === "string" ? ed.details : undefined,
          }))
        : [],
      certifications: Array.isArray(raw.certifications)
        ? raw.certifications.filter((c): c is string => typeof c === "string")
        : [],
      changes_made: Array.isArray(raw.changes_made)
        ? raw.changes_made.filter((c): c is string => typeof c === "string")
        : [],
      estimated_new_score: Math.max(
        0,
        Math.min(100, Math.round(Number(raw.estimated_new_score) || 85))
      ),
    };

    return NextResponse.json({ resume: normalized }, { status: 200 });
  } catch (err) {
    console.error("[/api/resumes/generate]", step, err);
    if (err instanceof GeminiBusyError) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    const msg =
      err instanceof Error
        ? err.message
        : "An unexpected error occurred while generating your resume.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
