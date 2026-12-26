import { GoogleGenAI, Type } from "@google/genai";

export interface JdRubric {
  must_have_skills: string[];
  nice_to_have_skills: string[];
  core_responsibilities: string[];
  role_keywords: string[];
}

export interface RubricScoreResult {
  score: number;
  keyword_score: number; // 0-100 (weight 50%)
  alignment_score: number; // 0-100 (weight 30%)
  clarity_score: number; // 0-100 (weight 20%)
  matched_skills: string[];
  missing_skills: string[];
  unmet_requirements: string[];
}

export function safeParseJson<T>(raw: string | undefined | null): T {
  if (!raw || typeof raw !== "string") {
    throw new Error("Gemini returned an empty response.");
  }

  // Strip leading/trailing markdown code fences (```json ... ``` or ``` ... ```)
  let cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  // Extract outermost JSON object if extra prose surrounds it
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  return JSON.parse(cleaned) as T;
}

export function isRateLimitError(err: unknown): boolean {
  const msg =
    err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted")
  );
}

export async function generateJsonWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI["models"]["generateContent"]>[0]
): Promise<string> {
  try {
    const res = await ai.models.generateContent(params);
    if (!res.text) {
      throw new Error("Gemini returned an empty text response.");
    }
    return res.text;
  } catch (err) {
    if (isRateLimitError(err)) {
      // Wait briefly and retry once on transient rate limit
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const retryRes = await ai.models.generateContent(params);
      if (!retryRes.text) {
        throw new Error("Gemini returned an empty text response on retry.");
      }
      return retryRes.text;
    }
    throw err;
  }
}

export async function extractJdRubric(
  ai: GoogleGenAI,
  jobTitle: string,
  jobDescription: string
): Promise<JdRubric> {
  const prompt = `Extract a canonical, deduplicated requirements rubric from the job description below.
Keep items concise (1-4 words for skills/keywords, short phrases for responsibilities).
Do not include generic filler like "good communication" unless explicitly emphasized.

JOB TITLE: ${jobTitle}
JOB DESCRIPTION:
"""
${jobDescription}
"""`;

  const rawText = await generateJsonWithRetry(ai, {
    model: "gemini-3.6-flash",
    contents: prompt,
    config: {
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: {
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
  });

  const parsed = safeParseJson<Partial<JdRubric>>(rawText);
  return {
    must_have_skills: Array.isArray(parsed.must_have_skills)
      ? parsed.must_have_skills
      : [],
    nice_to_have_skills: Array.isArray(parsed.nice_to_have_skills)
      ? parsed.nice_to_have_skills
      : [],
    core_responsibilities: Array.isArray(parsed.core_responsibilities)
      ? parsed.core_responsibilities
      : [],
    role_keywords: Array.isArray(parsed.role_keywords)
      ? parsed.role_keywords
      : [],
  };
}

function normalizeToken(value: string): string {
  return value.toLowerCase().trim();
}

export async function scoreResumeAgainstRubric(
  ai: GoogleGenAI,
  resumeText: string,
  jobTitle: string,
  rubric: JdRubric
): Promise<RubricScoreResult> {
  const lowerResume = resumeText.toLowerCase();

  const allSkills = Array.from(
    new Set([
      ...rubric.must_have_skills,
      ...rubric.nice_to_have_skills,
      ...rubric.role_keywords,
    ])
  );

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const skill of allSkills) {
    const token = normalizeToken(skill);
    if (!token) continue;
    if (lowerResume.includes(token)) {
      matchedSkills.push(skill);
    } else {
      missingSkills.push(skill);
    }
  }

  const mustHaveMatched = rubric.must_have_skills.filter((s) =>
    lowerResume.includes(normalizeToken(s))
  ).length;
  const mustHaveRatio =
    rubric.must_have_skills.length > 0
      ? mustHaveMatched / rubric.must_have_skills.length
      : 1;

  const totalRatio =
    allSkills.length > 0 ? matchedSkills.length / allSkills.length : 1;

  const keywordScore = Math.round(
    (mustHaveRatio * 0.7 + totalRatio * 0.3) * 100
  );

  const evalPrompt = `Evaluate this resume STRICTLY against the locked rubric below.
Return integer scores 0-100:
- alignment_score: how well the candidate's real experience, projects, and summary align with the core responsibilities for "${jobTitle}".
- clarity_score: ATS formatting cleanliness, strong action verbs, readability, and clear structure (do NOT penalize [add metric] placeholders heavily since honesty is rewarded).
- unmet_requirements: concise list of rubric items the resume genuinely does not demonstrate yet.

LOCKED RUBRIC:
Must-have skills: ${rubric.must_have_skills.join(", ") || "None"}
Core responsibilities: ${rubric.core_responsibilities.join("; ") || "None"}

RESUME TEXT:
"""
${resumeText}
"""`;

  const rawText = await generateJsonWithRetry(ai, {
    model: "gemini-3.6-flash",
    contents: evalPrompt,
    config: {
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          alignment_score: { type: Type.INTEGER },
          clarity_score: { type: Type.INTEGER },
          unmet_requirements: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ["alignment_score", "clarity_score", "unmet_requirements"],
      },
    },
  });

  const sub = safeParseJson<{
    alignment_score?: number;
    clarity_score?: number;
    unmet_requirements?: string[];
  }>(rawText);

  const alignmentScore = Math.max(
    0,
    Math.min(100, Math.round(sub.alignment_score ?? 70))
  );
  const clarityScore = Math.max(
    0,
    Math.min(100, Math.round(sub.clarity_score ?? 75))
  );

  const finalScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(keywordScore * 0.5 + alignmentScore * 0.3 + clarityScore * 0.2)
    )
  );

  return {
    score: finalScore,
    keyword_score: keywordScore,
    alignment_score: alignmentScore,
    clarity_score: clarityScore,
    matched_skills: matchedSkills,
    missing_skills: missingSkills,
    unmet_requirements: Array.isArray(sub.unmet_requirements)
      ? sub.unmet_requirements
      : [],
  };
}
