import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  generateJsonWithRetry,
  isRateLimitError,
  safeParseJson,
  scoreResumeAgainstRubric,
  type JdRubric,
} from "@/lib/scoring";

const DAILY_LIMIT = 20;

const requestSchema = z.object({
  resumeId: z.string().uuid("Invalid resume selection."),
  jobTitle: z.string().trim().min(2, "Job role is required.").max(160),
  companyName: z.string().trim().max(160).optional().nullable(),
});

interface RewriteItem {
  original: string;
  improved: string;
  reason: string;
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
      console.error("[/api/analyze] Auth error:", authError);
    }

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to analyze a resume." },
        { status: 401 }
      );
    }

    step = "validate_body";
    const body: unknown = await request.json();
    const parsedRequest = requestSchema.safeParse(body);
    if (!parsedRequest.success) {
      const firstIssue = parsedRequest.error.issues[0]?.message;
      return NextResponse.json(
        { error: firstIssue || "Invalid analysis request." },
        { status: 400 }
      );
    }

    const { resumeId, jobTitle, companyName } = parsedRequest.data;

    step = "rate_limit_check";
    const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: recentCount, error: countError } = await supabase
      .from("analyses")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", sinceIso);

    if (countError) {
      console.error("[/api/analyze] Rate limit query error:", countError);
      return NextResponse.json(
        { error: `Could not verify usage limit: ${countError.message}` },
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

    step = "resume_lookup";
    const { data: resume, error: resumeError } = await supabase
      .from("resumes")
      .select("id, file_name, extracted_text")
      .eq("id", resumeId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (resumeError) {
      console.error("[/api/analyze] Resume lookup error:", resumeError);
      return NextResponse.json(
        { error: `Failed to load selected resume: ${resumeError.message}` },
        { status: 500 }
      );
    }

    if (!resume) {
      return NextResponse.json(
        {
          error:
            "Selected resume was not found. Please re-upload or select another resume.",
        },
        { status: 404 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.error("[/api/analyze] Missing GEMINI_API_KEY env var");
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured on the server." },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    // 1. Auto-generate standard role benchmark & locked requirements rubric
    step = "gemini_generate_benchmark";
    const benchmarkPrompt = `Create a realistic, industry-standard job description benchmark and requirements rubric for the role below.
${companyName ? `Factor in the typical domain, engineering/business style, and standards of "${companyName}".` : ""}

Keep skills/keywords concise (1-4 words). Keep the job_description readable and structured (2-3 short paragraphs covering overview, core responsibilities, and key qualifications).

JOB ROLE: ${jobTitle}${companyName ? `\nCOMPANY: ${companyName}` : ""}`;

    const rawBenchmark = await generateJsonWithRetry(ai, {
      model: "gemini-3.6-flash",
      contents: benchmarkPrompt,
      config: {
        temperature: 0,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            job_description: { type: Type.STRING },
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
            "job_description",
            "must_have_skills",
            "nice_to_have_skills",
            "core_responsibilities",
            "role_keywords",
          ],
        },
      },
    });

    const parsedBenchmark = safeParseJson<{
      job_description?: string;
      must_have_skills?: string[];
      nice_to_have_skills?: string[];
      core_responsibilities?: string[];
      role_keywords?: string[];
    }>(rawBenchmark);

    const rubric: JdRubric = {
      must_have_skills: Array.isArray(parsedBenchmark.must_have_skills)
        ? parsedBenchmark.must_have_skills
        : [],
      nice_to_have_skills: Array.isArray(parsedBenchmark.nice_to_have_skills)
        ? parsedBenchmark.nice_to_have_skills
        : [],
      core_responsibilities: Array.isArray(parsedBenchmark.core_responsibilities)
        ? parsedBenchmark.core_responsibilities
        : [],
      role_keywords: Array.isArray(parsedBenchmark.role_keywords)
        ? parsedBenchmark.role_keywords
        : [],
    };

    const generatedJd =
      typeof parsedBenchmark.job_description === "string" &&
      parsedBenchmark.job_description.trim().length > 0
        ? parsedBenchmark.job_description.trim()
        : `Standard role benchmark for ${jobTitle}${companyName ? ` at ${companyName}` : ""}.\n\nKey skills: ${rubric.must_have_skills.join(", ")}.`;

    // 2. Score deterministically using weighted formula
    step = "gemini_score_rubric";
    const scoreResult = await scoreResumeAgainstRubric(
      ai,
      resume.extracted_text,
      jobTitle,
      rubric
    );

    // 3. Generate honest bullet rewrites & summary feedback (temperature: 0)
    step = "gemini_feedback";
    const feedbackPrompt = `You are an honest, practical ATS specialist and career coach.
Based on the deterministic rubric comparison below, provide:
- 3 to 5 impactful bullet-point rewrite suggestions grounded strictly in the candidate's real resume.
- A concise 2 to 3 sentence summary_feedback explaining the match score (${scoreResult.score}%).

CRITICAL RULES:
- NEVER invent experience, tools, certifications, or numerical metrics not mentioned in the resume.
- Use "[add metric]" placeholders if a number is missing.

TARGET ROLE: ${jobTitle}${companyName ? ` at ${companyName}` : ""}
MATCHED SKILLS: ${scoreResult.matched_skills.join(", ") || "None"}
MISSING SKILLS: ${scoreResult.missing_skills.join(", ") || "None"}

ROLE BENCHMARK:
"""
${generatedJd}
"""

CANDIDATE RESUME:
"""
${resume.extracted_text}
"""`;

    const rawFeedbackText = await generateJsonWithRetry(ai, {
      model: "gemini-3.6-flash",
      contents: feedbackPrompt,
      config: {
        temperature: 0,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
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
          required: ["rewrite_suggestions", "summary_feedback"],
        },
      },
    });

    step = "parse_feedback";
    const parsedFeedback = safeParseJson<{
      rewrite_suggestions?: unknown;
      summary_feedback?: unknown;
    }>(rawFeedbackText);

    const safeRewrites: RewriteItem[] = Array.isArray(
      parsedFeedback.rewrite_suggestions
    )
      ? parsedFeedback.rewrite_suggestions
          .filter(
            (item): item is RewriteItem =>
              typeof item === "object" &&
              item !== null &&
              typeof (item as RewriteItem).original === "string" &&
              typeof (item as RewriteItem).improved === "string" &&
              typeof (item as RewriteItem).reason === "string"
          )
          .slice(0, 6)
      : [];

    const safeSummary =
      typeof parsedFeedback.summary_feedback === "string" &&
      parsedFeedback.summary_feedback.trim().length > 0
        ? parsedFeedback.summary_feedback.trim()
        : `Your resume scored ${scoreResult.score}% against the benchmark for ${jobTitle}.`;

    const clampedScore = Math.max(
      0,
      Math.min(100, Math.round(scoreResult.score))
    );

    step = "supabase_insert";
    const { data: savedAnalysis, error: insertError } = await supabase
      .from("analyses")
      .insert({
        user_id: user.id,
        resume_id: resume.id,
        job_title: jobTitle,
        company_name: companyName || null,
        job_description: generatedJd,
        match_score: clampedScore,
        missing_skills: scoreResult.missing_skills ?? [],
        matched_skills: scoreResult.matched_skills ?? [],
        rewrite_suggestions: safeRewrites,
        summary_feedback: safeSummary,
      })
      .select(
        "id, resume_id, job_title, company_name, match_score, matched_skills, missing_skills, rewrite_suggestions, summary_feedback, created_at"
      )
      .single();

    if (insertError || !savedAnalysis) {
      console.error("[/api/analyze] Supabase insert error:", insertError);
      return NextResponse.json(
        {
          error: `Failed to save analysis: ${insertError?.message || "Unknown database error."}`,
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { id: savedAnalysis.id, analysis: savedAnalysis },
      { status: 201 }
    );
  } catch (err) {
    console.error(`[/api/analyze] Error at step "${step}":`, err);

    if (isRateLimitError(err)) {
      return NextResponse.json(
        {
          error:
            "Gemini API rate limit or quota reached. Please wait a few seconds and try again.",
        },
        { status: 429 }
      );
    }

    const detail =
      err instanceof Error ? err.message : "Unexpected server error.";
    return NextResponse.json(
      { error: `Analysis failed during ${step}: ${detail}` },
      { status: 500 }
    );
  }
}
