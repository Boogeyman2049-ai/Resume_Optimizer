import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const requestSchema = z.object({
  analysisId: z.string().uuid("Invalid analysis ID."),
  mode: z.enum(["improve", "rebuild"]),
});

const generatedResumeSchema = z.object({
  full_name: z.string(),
  contact_line: z.string(),
  summary: z.string(),
  skills: z.array(
    z.object({
      category: z.string(),
      items: z.array(z.string()),
    })
  ),
  experience: z.array(
    z.object({
      role: z.string(),
      company: z.string(),
      duration: z.string(),
      bullets: z.array(z.string()),
    })
  ),
  projects: z.array(
    z.object({
      name: z.string(),
      tech: z.string(),
      bullets: z.array(z.string()),
    })
  ),
  education: z.array(
    z.object({
      degree: z.string(),
      institution: z.string(),
      duration: z.string(),
      details: z.string().optional(),
    })
  ),
  certifications: z.array(z.string()).optional(),
  changes_made: z.array(z.string()),
  estimated_new_score: z.number().min(0).max(100),
});

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to generate a resume." },
        { status: 401 }
      );
    }

    const body: unknown = await request.json();
    const parsedRequest = requestSchema.safeParse(body);
    if (!parsedRequest.success) {
      return NextResponse.json(
        { error: "Invalid request parameters." },
        { status: 400 }
      );
    }

    const { analysisId, mode } = parsedRequest.data;

    // Fetch analysis owned by the user
    const { data: analysis, error: analysisError } = await supabase
      .from("analyses")
      .select(
        "id, resume_id, job_title, company_name, job_description, match_score, missing_skills, matched_skills"
      )
      .eq("id", analysisId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (analysisError || !analysis) {
      return NextResponse.json(
        { error: "Analysis not found." },
        { status: 404 }
      );
    }

    if (!analysis.resume_id) {
      return NextResponse.json(
        { error: "The original resume linked to this analysis is unavailable." },
        { status: 400 }
      );
    }

    // Fetch linked resume owned by the user
    const { data: resume, error: resumeError } = await supabase
      .from("resumes")
      .select("id, extracted_text")
      .eq("id", analysis.resume_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (resumeError || !resume) {
      return NextResponse.json(
        { error: "Linked resume was not found." },
        { status: 404 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured on the server." },
        { status: 500 }
      );
    }

    const modeInstructions =
      mode === "rebuild"
        ? `MODE: REBUILD (ATS-Optimized Fresh Resume)
- Completely restructure the resume into a clean, modern, ATS-friendly layout tailored specifically for the target job description.
- Craft a sharp 2-3 line Professional Summary highlighting the candidate's most relevant real strengths.
- Reorder sections, skills, experience bullets, and projects so the most relevant evidence appears first.
- Rewrite every bullet point with strong action verbs and crisp, natural keyword alignment.`
        : `MODE: IMPROVE (Polish Existing Structure)
- Keep the candidate's existing resume structure and section flow.
- Sharpen bullet points using strong action verbs, fix phrasing/clarity, and weave in relevant keywords from the Job Description where genuinely supported by the candidate's background.`;

    const prompt = `You are an expert ATS resume writer and career coach.

${modeInstructions}

STRICT HONESTY GUARDRAIL (NON-NEGOTIABLE):
- NEVER invent fake companies, job titles, degrees, dates, certifications, tools, or fake numerical metrics.
- Only use facts present in the candidate's original resume.
- If a bullet point would strongly benefit from a metric that the candidate did NOT provide, insert a clear placeholder like "[add metric, e.g., % or count]" so the candidate can fill it in honestly.
- Extract full_name and contact_line (email/phone/links) from the original resume.
- Include certifications only if present in the original resume (otherwise return an empty array).
- Provide 3 to 5 concise notes in changes_made explaining what was improved.
- Provide a realistic estimated_new_score (0-100 integer) after these optimizations.

TARGET ROLE: ${analysis.job_title}${analysis.company_name ? ` at ${analysis.company_name}` : ""}
CURRENT MATCH SCORE: ${analysis.match_score}%

JOB DESCRIPTION:
"""
${analysis.job_description}
"""

ORIGINAL RESUME TEXT:
"""
${resume.extracted_text}
"""`;

    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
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
            "contact_line",
            "summary",
            "skills",
            "experience",
            "projects",
            "education",
            "changes_made",
            "estimated_new_score",
          ],
        },
      },
    });

    const rawText = response.text;
    if (!rawText) {
      return NextResponse.json(
        { error: "AI returned an empty response. Please try again." },
        { status: 502 }
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { error: "Failed to parse generated resume. Please try again." },
        { status: 502 }
      );
    }

    const validated = generatedResumeSchema.safeParse(parsedJson);
    if (!validated.success) {
      return NextResponse.json(
        { error: "Generated resume did not match the expected format." },
        { status: 502 }
      );
    }

    return NextResponse.json({ resume: validated.data }, { status: 200 });
  } catch (err) {
    console.error("Generate resume API error:", err);
    return NextResponse.json(
      { error: "An unexpected error occurred while generating your resume." },
      { status: 500 }
    );
  }
}
