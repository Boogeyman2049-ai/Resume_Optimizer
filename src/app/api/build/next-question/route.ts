import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isRateLimitError, safeParseJson } from "@/lib/scoring";

const SERVER_TIMEOUT_MS = 13_000;

const answerSchema = z.object({
  question: z.string(),
  selectedOption: z.string(),
  category: z.string(),
});

const requestSchema = z.object({
  answers: z.array(answerSchema).max(20),
});

interface FallbackQuestion {
  category: string;
  question: string;
  options: string[];
}

const FALLBACK_BANK: FallbackQuestion[] = [
  {
    category: "Core Profile & Level",
    question: "Which field interests you most right now?",
    options: [
      "Software & engineering",
      "Data, AI & analytics",
      "Design & product",
      "Marketing, business & ops",
    ],
  },
  {
    category: "Core Profile & Level",
    question: "What best describes your experience level?",
    options: [
      "Student / fresher",
      "1–2 years experience",
      "3–5 years experience",
      "Career switcher",
    ],
  },
  {
    category: "Skills & Domain",
    question: "Which task feels most natural to you?",
    options: [
      "Building UI layouts",
      "Designing APIs & databases",
      "Analyzing data & trends",
      "Planning sprints & features",
    ],
  },
  {
    category: "Psychometric & Work Style",
    question: "When stuck on a bug, what do you try first?",
    options: [
      "Read docs & logs",
      "Break it into smaller parts",
      "Ask a teammate",
      "Search similar code",
    ],
  },
  {
    category: "Psychometric & Work Style",
    question: "Which team setup brings out your best work?",
    options: [
      "Solo deep-focus tasks",
      "Small agile squads",
      "Cross-functional teams",
      "Leading & mentoring others",
    ],
  },
  {
    category: "Projects & Goals",
    question: "What kind of project are you proudest of?",
    options: [
      "Web or mobile app",
      "Automation or script",
      "Data report or dashboard",
      "Group or client deliverable",
    ],
  },
];

function getFallbackQuestion(index: number): FallbackQuestion {
  return FALLBACK_BANK[index % FALLBACK_BANK.length];
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error("TIMEOUT")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to use Build from Scratch." },
        { status: 401 }
      );
    }

    const body: unknown = await request.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid answers payload." },
        { status: 400 }
      );
    }

    const { answers } = parsed.data;
    const nextNumber = answers.length + 1;

    // Finish cleanly at 18 questions
    if (answers.length >= 18) {
      return NextResponse.json({ isComplete: true }, { status: 200 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.error("[/api/build/next-question] Missing GEMINI_API_KEY");
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured on the server." },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const historyText =
      answers.length === 0
        ? "No answers yet. Start with Q1."
        : answers
            .map(
              (a, i) =>
                `Q${i + 1} [${a.category}]: ${a.question} -> ${a.selectedOption}`
            )
            .join("\n");

    const prompt = `You are building an adaptive 15-to-18 question MCQ career & psychometric assessment.

CURRENT QUESTION: ${nextNumber} (finish cleanly between 15 and 18 questions).

CATEGORIES:
- Q1–Q3: "Core Profile & Level" (education, experience stage, domain)
- Q4–Q10: "Skills & Domain" (adapt to their domain; ask about concrete tools & skills)
- Q11–Q14: "Psychometric & Work Style" (problem-solving, collaboration, ambiguity, pace)
- Q15–Q18: "Projects & Goals" (projects completed, strengths, target direction)

STRICT LENGTH RULES (NON-NEGOTIABLE):
- question: MAX 10 to 14 words. One direct sentence. Zero fluff or preamble.
- options: EXACTLY 4 mutually exclusive choices. Each choice MAX 2 to 6 words.
- Example GOOD question: "When stuck on a bug, what do you try first?"
  Options: ["Read docs & logs", "Break it into smaller parts", "Ask a teammate", "Search similar code"]
- Never repeat a prior question.
- If nextNumber >= 16 and you have covered all 4 categories, set isComplete: true.

PRIOR ANSWERS:
${historyText}`;

    const requestParams = {
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        temperature: 0.3,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isComplete: { type: Type.BOOLEAN },
            category: { type: Type.STRING },
            question: { type: Type.STRING },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            allowOther: { type: Type.BOOLEAN },
          },
          required: ["isComplete"],
        },
      },
    };

    let lastError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await withTimeout(
          ai.models.generateContent(requestParams),
          SERVER_TIMEOUT_MS
        );
        const result = safeParseJson<{
          isComplete?: boolean;
          category?: string;
          question?: string;
          options?: string[];
          allowOther?: boolean;
        }>(res.text);

        if (result.isComplete && answers.length >= 15) {
          return NextResponse.json({ isComplete: true }, { status: 200 });
        }

        const qText =
          typeof result.question === "string" ? result.question.trim() : "";
        const validOpts = Array.isArray(result.options)
          ? result.options
              .filter((o): o is string => typeof o === "string" && o.trim().length > 0)
              .slice(0, 4)
          : [];

        if (!qText || validOpts.length !== 4) {
          throw new Error("Invalid question format returned by Gemini.");
        }

        return NextResponse.json(
          {
            isComplete: false,
            questionNumber: nextNumber,
            category: result.category || "Profile",
            question: qText,
            options: validOpts,
            allowOther: Boolean(result.allowOther ?? true),
          },
          { status: 200 }
        );
      } catch (err) {
        lastError = err;
        console.error(
          `[/api/build/next-question] Attempt ${attempt + 1} failed:`,
          err
        );
      }
    }

    // Both Gemini attempts failed: return deterministic fallback question so user isn't stuck
    if (isRateLimitError(lastError)) {
      console.warn(
        "[/api/build/next-question] Rate limited twice — serving fallback question."
      );
    }

    const fb = getFallbackQuestion(answers.length);
    return NextResponse.json(
      {
        isComplete: false,
        questionNumber: nextNumber,
        category: fb.category,
        question: fb.question,
        options: fb.options,
        allowOther: true,
        isFallback: true,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[/api/build/next-question] Fatal error:", err);
    if (err instanceof Error && err.message === "TIMEOUT") {
      return NextResponse.json(
        { error: "Request timed out. Please retry the question." },
        { status: 504 }
      );
    }
    return NextResponse.json(
      { error: "Could not load the next question. Please retry." },
      { status: 500 }
    );
  }
}
