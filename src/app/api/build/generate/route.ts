import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { scoreResumeAgainstRubric, type JdRubric } from "@/lib/scoring";

const requestSchema = z.object({
  answers: z
    .array(
      z.object({
        question: z.string(),
        selectedOption: z.string(),
        category: z.string(),
      })
    )
    .min(5, "Please answer more questions before generating your resume.")
    .max(25),
});

const buildOutputSchema = z.object({
  recommended_roles: z
    .array(
      z.object({
        title: z.string(),
        fit_percentage: z.number().min(0).max(100),
        reason: z.string(),
        skills_to_strengthen: z.array(z.string()),
      })
    )
    .min(1)
    .max(3),
  resume: z.object({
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
  }),
  target_rubric: z.object({
    must_have_skills: z.array(z.string()),
    nice_to_have_skills: z.array(z.string()),
    core_responsibilities: z.array(z.string()),
    role_keywords: z.array(z.string()),
  }),
});

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to generate your resume." },
        { status: 401 }
      );
    }

    const body: unknown = await request.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid questionnaire answers." },
        { status: 400 }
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

    const qaText = parsed.data.answers
      .map(
        (a, i) =>
          `Q${i + 1} [${a.category}]: ${a.question}\nAnswer: ${a.selectedOption}`
      )
      .join("\n\n");

    const prompt = `You are a senior career strategist and ATS resume writer.
Using ONLY the candidate's assessment answers below:
1. Recommend their Top 3 Best-Fit Job Roles ranked by fit (combining their skills + psychometric/work-style preferences). Include fit_percentage, a concise reason explaining why their skills and personality match, and 2-4 skills_to_strengthen.
2. Build a complete, ATS-friendly resume tailored specifically to their #1 Best-Fit Role.
   - Use clean placeholders like "[Your Full Name]", "[add contact info: email | phone | LinkedIn]", "[add project link]", and "[add metric]" ONLY for personal details the assessment didn't ask.
   - NEVER invent fake employers, degrees, or fabricated metrics.
3. Also return target_rubric with standard must_have_skills, nice_to_have_skills, core_responsibilities, and role_keywords for the #1 Best-Fit Role.

ASSESSMENT ANSWERS:
${qaText}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommended_roles: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  fit_percentage: { type: Type.INTEGER },
                  reason: { type: Type.STRING },
                  skills_to_strengthen: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: [
                  "title",
                  "fit_percentage",
                  "reason",
                  "skills_to_strengthen",
                ],
              },
            },
            resume: {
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
              },
              required: [
                "full_name",
                "contact_line",
                "summary",
                "skills",
                "experience",
                "projects",
                "education",
              ],
            },
            target_rubric: {
              type: Type.OBJECT,
              properties: {
                must_have_skills: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                nice_to_have_skills: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                core_responsibilities: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                role_keywords: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: [
                "must_have_skills",
                "nice_to_have_skills",
                "core_responsibilities",
                "role_keywords",
              ],
            },
          },
          required: ["recommended_roles", "resume", "target_rubric"],
        },
      },
    });

    const data = buildOutputSchema.parse(JSON.parse(response.text || "{}"));
    const topRoleTitle = data.recommended_roles[0]?.title || "Target Role";
    const rubric: JdRubric = data.target_rubric;

    const resumeText = [
      data.resume.full_name,
      data.resume.summary,
      ...data.resume.skills.map((s) => `${s.category}: ${s.items.join(", ")}`),
      ...data.resume.experience.map(
        (e) => `${e.role} ${e.company}\n${e.bullets.join("\n")}`
      ),
      ...data.resume.projects.map(
        (p) => `${p.name} ${p.tech}\n${p.bullets.join("\n")}`
      ),
      ...data.resume.education.map(
        (e) => `${e.degree} ${e.institution} ${e.details ?? ""}`
      ),
    ].join("\n");

    const verified = await scoreResumeAgainstRubric(
      ai,
      resumeText,
      topRoleTitle,
      rubric
    );

    return NextResponse.json(
      {
        recommended_roles: data.recommended_roles,
        resume: data.resume,
        verified_score: verified.score,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Build generate API error:", err);
    return NextResponse.json(
      { error: "Could not generate your resume. Please try again." },
      { status: 500 }
    );
  }
}
