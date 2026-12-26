import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const DAILY_LIMIT = 20;

const requestSchema = z.object({
  resumeId: z.string().uuid("Invalid resume selection."),
  jobTitle: z.string().trim().min(2, "Job title is required.").max(160),
  companyName: z.string().trim().max(160).optional().nullable(),
  jobDescription: z
    .string()
    .trim()
    .min(30, "Please paste a fuller job description (at least 30 characters).")
    .max(25000),
});

const analysisOutputSchema = z.object({
  match_score: z.number().min(0).max(100),
  matched_skills: z.array(z.string()),
  missing_skills: z.array(z.string()),
  rewrite_suggestions: z
    .array(
      z.object({
        original: z.string(),
        improved: z.string(),
        reason: z.string(),
      })
    )
    .min(1)
    .max(6),
  summary_feedback: z.string(),
});

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to analyze a resume." },
        { status: 401 }
      );
    }

    const body: unknown = await request.json();
    const parsedRequest = requestSchema.safeParse(body);
    if (!parsedRequest.success) {
      const firstIssue = parsedRequest.error.issues[0]?.message;
      return NextResponse.json(
        { error: firstIssue || "Invalid analysis request." },
        { status: 400 }
      );
    }

    const { resumeId, jobTitle, companyName, jobDescription } =
      parsedRequest.data;

    // Enforce per-user 24-hour rate limit
    const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: recentCount, error: countError } = await supabase
      .from("analyses")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", sinceIso);

    if (countError) {
      return NextResponse.json(
        { error: "Could not verify usage limit. Please try again." },
        { status: 500 }
      );
    }

    if ((recentCount ?? 0) >= DAILY_LIMIT) {
      return NextResponse.json(
        {
          error: `Daily limit reached (${DAILY_LIMIT} analyses per 24 hours). Please try again later.`,
        },
        { status: 429 }
      );
    }

    // Verify resume belongs to the authenticated user
    const { data: resume, error: resumeError } = await supabase
      .from("resumes")
      .select("id, file_name, extracted_text")
      .eq("id", resumeId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (resumeError || !resume) {
      return NextResponse.json(
        { error: "Selected resume was not found." },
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

    const prompt = `You are an honest, practical ATS specialist and career coach.
Compare the candidate's resume text against the target job description.

CRITICAL RULES:
- NEVER invent, fabricate, or assume experience, tools, frameworks, certifications, or numerical metrics that are NOT explicitly mentioned in the candidate's resume.
- When rewriting bullet points, improve clarity, action verbs, structure, and keyword alignment using ONLY facts supported by the resume. If a metric is missing, do not make one up.
- Provide 3 to 5 impactful bullet-point rewrite suggestions.
- Keep matched_skills and missing_skills concise (single skills, tools, or short phrases).
- Score match_score honestly from 0 to 100 based on actual skill, tool, and experience alignment.
- Write summary_feedback as a concise 2 to 3 sentence overall assessment.

TARGET ROLE: ${jobTitle}${companyName ? ` at ${companyName}` : ""}

JOB DESCRIPTION:
"""
${jobDescription}
"""

CANDIDATE RESUME:
"""
${resume.extracted_text}
"""`;

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            match_score: { type: Type.INTEGER },
            matched_skills: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            missing_skills: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            rewrite_suggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  original: { type: Type.STRING },
                  improved: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
                required: ["original", "improved", "reason"],
              },
            },
            summary_feedback: { type: Type.STRING },
          },
          required: [
            "match_score",
            "matched_skills",
            "missing_skills",
            "rewrite_suggestions",
            "summary_feedback",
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
        { error: "Failed to parse AI response. Please try again." },
        { status: 502 }
      );
    }

    const validated = analysisOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      return NextResponse.json(
        { error: "AI response did not match the expected format." },
        { status: 502 }
      );
    }

    const normalizedScore = Math.max(
      0,
      Math.min(100, Math.round(validated.data.match_score))
    );

    const { data: savedAnalysis, error: insertError } = await supabase
      .from("analyses")
      .insert({
        user_id: user.id,
        resume_id: resume.id,
        job_title: jobTitle,
        company_name: companyName || null,
        job_description: jobDescription,
        match_score: normalizedScore,
        matched_skills: validated.data.matched_skills,
        missing_skills: validated.data.missing_skills,
        rewrite_suggestions: validated.data.rewrite_suggestions,
        summary_feedback: validated.data.summary_feedback,
      })
      .select(
        "id, resume_id, job_title, company_name, match_score, matched_skills, missing_skills, rewrite_suggestions, summary_feedback, created_at"
      )
      .single();

    if (insertError || !savedAnalysis) {
      return NextResponse.json(
        { error: `Failed to save analysis: ${insertError?.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { id: savedAnalysis.id, analysis: savedAnalysis },
      { status: 201 }
    );
  } catch (err) {
    console.error("Analyze API error:", err);
    return NextResponse.json(
      { error: "An unexpected error occurred while analyzing your resume." },
      { status: 500 }
    );
  }
}
