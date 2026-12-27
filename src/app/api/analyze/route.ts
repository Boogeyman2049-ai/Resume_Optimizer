import { NextResponse } from "next/server";
import { Type } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { GeminiBusyError, generateWithFallback } from "@/lib/gemini";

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

interface SingleCallAnalysisOutput {
  job_description?: string;
  must_have_skills?: string[];
  nice_to_have_skills?: string[];
  core_responsibilities?: string[];
  role_keywords?: string[];
  matched_skills?: string[];
  missing_skills?: string[];
  alignment_score?: number;
  clarity_score?: number;
  rewrite_suggestions?: RewriteItem[];
  summary_feedback?: string;
}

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

    const { resumeId, jobTitle, companyName } = parsedRequest.data;

    // Enforce per-user 24-hour rate limit
    const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: recentCount } = await supabase
      .from("analyses")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", sinceIso);

    if ((recentCount ?? 0) >= DAILY_LIMIT) {
      return NextResponse.json(
        {
          error: `Daily limit reached (${DAILY_LIMIT} analyses per 24 hours). Please try again later.`,
        },
        { status: 429 }
      );
    }

    const { data: resume, error: resumeError } = await supabase
      .from("resumes")
      .select("id, file_name, extracted_text")
      .eq("id", resumeId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (resumeError || !resume) {
      return NextResponse.json(
        {
          error:
            "Selected resume was not found. Please re-upload or select another resume.",
        },
        { status: 404 }
      );
    }

    // Check for cached role benchmark in public.analyses
    const cachedQuery = supabase
      .from("analyses")
      .select("job_description")
      .ilike("job_title", jobTitle)
      .order("created_at", { ascending: false })
      .limit(1);

    const { data: cachedRows } = companyName
      ? await cachedQuery.ilike("company_name", companyName)
      : await cachedQuery.is("company_name", null);

    const cachedJd = cachedRows?.[0]?.job_description?.trim() || null;

    const prompt = `You are an honest, deterministic ATS specialist and career coach.
Perform ALL steps below in a single JSON response:

${
  cachedJd
    ? `Use this existing ROLE BENCHMARK:\n"""\n${cachedJd}\n"""`
    : `1. Generate a realistic, industry-standard job_description (2-3 short paragraphs) for "${jobTitle}"${companyName ? ` factoring in the typical domain/standards of "${companyName}"` : ""}.`
}
2. Extract a canonical requirements rubric: must_have_skills, nice_to_have_skills, core_responsibilities, role_keywords (concise 1-4 word items).
3. Compare the candidate's resume against that rubric to produce:
   - matched_skills (skills clearly present in the resume)
   - missing_skills (skills from the rubric NOT present in the resume)
   - alignment_score (0-100 integer: how well experience/projects align with core responsibilities)
   - clarity_score (0-100 integer: ATS readability, action verbs, structure)
4. Provide 3 to 5 impactful rewrite_suggestions ({ original, improved, reason }) grounded strictly in the candidate's real resume. NEVER invent experience, tools, or fake metrics (use "[add metric]" if missing).
5. Write a concise 2-3 sentence summary_feedback.

CANDIDATE RESUME:
"""
${resume.extracted_text}
"""`;

    const { data: output } =
      await generateWithFallback<SingleCallAnalysisOutput>({
        chain: "default",
        contents: prompt,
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
              matched_skills: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              missing_skills: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              alignment_score: { type: Type.INTEGER },
              clarity_score: { type: Type.INTEGER },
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
              "must_have_skills",
              "role_keywords",
              "matched_skills",
              "missing_skills",
              "alignment_score",
              "clarity_score",
              "rewrite_suggestions",
              "summary_feedback",
            ],
          },
        },
      });

    // Compute final weighted match_score deterministically in TypeScript
    const lowerResume = resume.extracted_text.toLowerCase();
    const mustHave = Array.isArray(output.must_have_skills)
      ? output.must_have_skills
      : [];
    const roleKw = Array.isArray(output.role_keywords)
      ? output.role_keywords
      : [];
    const allKw = Array.from(new Set([...mustHave, ...roleKw])).filter(Boolean);

    const mustHaveMatched = mustHave.filter((s) =>
      lowerResume.includes(s.toLowerCase().trim())
    ).length;
    const mustHaveRatio =
      mustHave.length > 0 ? mustHaveMatched / mustHave.length : 1;

    const totalMatched = allKw.filter((s) =>
      lowerResume.includes(s.toLowerCase().trim())
    ).length;
    const totalRatio = allKw.length > 0 ? totalMatched / allKw.length : 1;

    const keywordScore = Math.round(
      (mustHaveRatio * 0.7 + totalRatio * 0.3) * 100
    );
    const alignmentScore = Math.max(
      0,
      Math.min(100, Math.round(output.alignment_score ?? 70))
    );
    const clarityScore = Math.max(
      0,
      Math.min(100, Math.round(output.clarity_score ?? 75))
    );

    const clampedScore = Math.max(
      0,
      Math.min(
        100,
        Math.round(keywordScore * 0.5 + alignmentScore * 0.3 + clarityScore * 0.2)
      )
    );

    const finalJd =
      cachedJd ||
      (typeof output.job_description === "string" &&
      output.job_description.trim().length > 0
        ? output.job_description.trim()
        : `Standard role benchmark for ${jobTitle}${companyName ? ` at ${companyName}` : ""}.`);

    const safeMatched = Array.isArray(output.matched_skills)
      ? output.matched_skills.filter((s): s is string => typeof s === "string")
      : [];
    const safeMissing = Array.isArray(output.missing_skills)
      ? output.missing_skills.filter((s): s is string => typeof s === "string")
      : [];
    const safeRewrites: RewriteItem[] = Array.isArray(output.rewrite_suggestions)
      ? output.rewrite_suggestions
          .filter(
            (item): item is RewriteItem =>
              typeof item === "object" &&
              item !== null &&
              typeof item.original === "string" &&
              typeof item.improved === "string" &&
              typeof item.reason === "string"
          )
          .slice(0, 6)
      : [];
    const safeSummary =
      typeof output.summary_feedback === "string" &&
      output.summary_feedback.trim().length > 0
        ? output.summary_feedback.trim()
        : `Your resume scored ${clampedScore}% against the benchmark for ${jobTitle}.`;

    const { data: savedAnalysis, error: insertError } = await supabase
      .from("analyses")
      .insert({
        user_id: user.id,
        resume_id: resume.id,
        job_title: jobTitle,
        company_name: companyName || null,
        job_description: finalJd,
        match_score: clampedScore,
        missing_skills: safeMissing,
        matched_skills: safeMatched,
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
          error: `Failed to save analysis: ${insertError?.message || "Database error."}`,
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { id: savedAnalysis.id, analysis: savedAnalysis },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof GeminiBusyError) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    console.error("[/api/analyze] Error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "An unexpected error occurred while analyzing your resume.",
      },
      { status: 500 }
    );
  }
}
