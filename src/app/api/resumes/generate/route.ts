import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { extractJdRubric, scoreResumeAgainstRubric } from "@/lib/scoring";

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

type GeneratedResume = z.infer<typeof generatedResumeSchema>;

function flattenResumeText(r: GeneratedResume): string {
  const parts: string[] = [
    r.full_name,
    r.contact_line,
    r.summary,
    ...r.skills.map((s) => `${s.category}: ${s.items.join(", ")}`),
    ...r.experience.map(
      (e) => `${e.role} ${e.company} ${e.duration}\n${e.bullets.join("\n")}`
    ),
    ...r.projects.map(
      (p) => `${p.name} ${p.tech}\n${p.bullets.join("\n")}`
    ),
    ...r.education.map(
      (e) => `${e.degree} ${e.institution} ${e.duration} ${e.details ?? ""}`
    ),
    ...(r.certifications ?? []),
  ];
  return parts.join("\n");
}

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
    "contact_line",
    "summary",
    "skills",
    "experience",
    "projects",
    "education",
    "changes_made",
    "estimated_new_score",
  ],
};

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
        {
          error:
            "The original resume linked to this analysis is unavailable.",
        },
        { status: 400 }
      );
    }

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

    const ai = new GoogleGenAI({ apiKey });

    // Extract the locked JD rubric deterministically
    const rubric = await extractJdRubric(
      ai,
      analysis.job_title,
      analysis.job_description
    );

    const matchedList = Array.isArray(analysis.matched_skills)
      ? (analysis.matched_skills as string[])
      : [];
    const missingList = Array.isArray(analysis.missing_skills)
      ? (analysis.missing_skills as string[])
      : [];

    const modeInstructions =
      mode === "rebuild"
        ? `MODE: REBUILD (ATS-Optimized Fresh Resume)
- Completely restructure the resume into a clean, modern, ATS-friendly layout tailored specifically for the target job description.
- Craft a sharp 2-3 line Professional Summary highlighting the candidate's most relevant real strengths.
- Reorder sections, skills, experience bullets, and projects so the most relevant evidence appears first.
- Explicitly address every supportable missing keyword/skill using truthful phrasing.`
        : `MODE: IMPROVE (Polish Existing Structure)
- Keep the candidate's existing resume structure and section flow.
- Sharpen bullet points using strong action verbs, fix phrasing/clarity, and weave in relevant missing keywords where genuinely supported by the candidate's background.`;

    const basePrompt = `You are an expert ATS resume writer and career coach.

${modeInstructions}

LOCKED JD RUBRIC TO ADDRESS:
- Must-have skills: ${rubric.must_have_skills.join(", ") || "None"}
- Nice-to-have skills: ${rubric.nice_to_have_skills.join(", ") || "None"}
- Core responsibilities: ${rubric.core_responsibilities.join("; ") || "None"}
- Role keywords: ${rubric.role_keywords.join(", ") || "None"}
- Currently matched skills: ${matchedList.join(", ") || "None"}
- Currently missing skills to weave in ONLY if truthfully supported: ${missingList.join(", ") || "None"}

STRICT HONESTY GUARDRAIL (NON-NEGOTIABLE):
- NEVER invent fake companies, job titles, degrees, dates, certifications, or fake numerical metrics.
- Only use facts present in the candidate's original resume.
- If a bullet would benefit from a metric the candidate did NOT provide, insert a clear placeholder like "[add metric, e.g., % or count]".
- Extract full_name and contact_line from the original resume.
- Provide 3 to 5 concise notes in changes_made explaining what was improved.

TARGET ROLE: ${analysis.job_title}${analysis.company_name ? ` at ${analysis.company_name}` : ""}

ORIGINAL RESUME TEXT:
"""
${resume.extracted_text}
"""`;

    const initialRes = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: basePrompt,
      config: {
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: resumeResponseSchema,
      },
    });

    let currentResume = generatedResumeSchema.parse(
      JSON.parse(initialRes.text || "{}")
    );

    // Auto-verification & targeted refinement loop (up to 2 passes if score < 95)
    let verified = await scoreResumeAgainstRubric(
      ai,
      flattenResumeText(currentResume),
      analysis.job_title,
      rubric
    );

    for (let pass = 0; pass < 2 && verified.score < 95; pass++) {
      const refinePrompt = `Refine this ATS resume JSON to better satisfy the remaining unmet rubric items below.
Current verified score: ${verified.score}/100 (target: 95+).
Remaining missing keywords: ${verified.missing_skills.join(", ") || "None"}
Remaining unmet requirements: ${verified.unmet_requirements.join("; ") || "None"}

RULES:
- Improve phrasing, action verbs, summary tailoring, and truthful keyword coverage where genuinely supported by the original resume.
- NEVER invent fake companies, degrees, dates, or fake numbers (use [add metric] placeholders).

ORIGINAL RESUME REFERENCE:
"""
${resume.extracted_text}
"""

CURRENT GENERATED RESUME JSON:
${JSON.stringify(currentResume)}`;

      const refinedRes = await ai.models.generateContent({
        model: "gemini-3.6-flash",
        contents: refinePrompt,
        config: {
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: resumeResponseSchema,
        },
      });

      try {
        const candidate = generatedResumeSchema.parse(
          JSON.parse(refinedRes.text || "{}")
        );
        const candidateScore = await scoreResumeAgainstRubric(
          ai,
          flattenResumeText(candidate),
          analysis.job_title,
          rubric
        );

        if (candidateScore.score >= verified.score) {
          currentResume = candidate;
          verified = candidateScore;
        }
      } catch {
        break;
      }
    }

    return NextResponse.json(
      {
        resume: {
          ...currentResume,
          estimated_new_score: verified.score,
          verified_score: verified.score,
          remaining_gaps: verified.unmet_requirements,
        },
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Generate resume API error:", err);
    return NextResponse.json(
      { error: "An unexpected error occurred while generating your resume." },
      { status: 500 }
    );
  }
}
