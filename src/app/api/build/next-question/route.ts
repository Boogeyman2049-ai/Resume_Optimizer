import { NextResponse } from "next/server";
import { Type } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { GeminiBusyError, generateWithFallback } from "@/lib/gemini";

const answerSchema = z.object({
  question: z.string(),
  selectedOption: z.string(),
  category: z.string(),
});

const requestSchema = z.object({
  answers: z.array(answerSchema).max(20),
});

interface BatchQuestion {
  category: string;
  question: string;
  options: string[];
  allowOther: boolean;
}

const FALLBACK_BATCHES: BatchQuestion[][] = [
  [
    {
      category: "Core Profile & Level",
      question: "Which field interests you most right now?",
      options: [
        "Software & engineering",
        "Data, AI & analytics",
        "Design & product",
        "Marketing, business & ops",
      ],
      allowOther: true,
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
      allowOther: false,
    },
    {
      category: "Core Profile & Level",
      question: "What is your highest education level?",
      options: [
        "High school / diploma",
        "Bachelor's degree",
        "Master's degree",
        "Self-taught / bootcamp",
      ],
      allowOther: true,
    },
    {
      category: "Core Profile & Level",
      question: "Which role type sounds most exciting?",
      options: [
        "Hands-on builder",
        "Analyst / researcher",
        "Coordinator / planner",
        "Customer-facing specialist",
      ],
      allowOther: true,
    },
  ],
  [
    {
      category: "Skills & Domain",
      question: "Which task feels most natural to you?",
      options: [
        "Building UI layouts",
        "Designing APIs & databases",
        "Analyzing data & trends",
        "Planning sprints & features",
      ],
      allowOther: true,
    },
    {
      category: "Skills & Domain",
      question: "Which tool group do you use most?",
      options: [
        "Git, VS Code & web tech",
        "Python, SQL & spreadsheets",
        "Figma, Canva & design tools",
        "Docs, slides & trackers",
      ],
      allowOther: true,
    },
    {
      category: "Skills & Domain",
      question: "What is your strongest technical habit?",
      options: [
        "Writing clean, reusable work",
        "Debugging systematically",
        "Testing edge cases early",
        "Learning new tools quickly",
      ],
      allowOther: true,
    },
    {
      category: "Skills & Domain",
      question: "Which soft skill do peers notice most?",
      options: [
        "Clear written updates",
        "Calm problem-solving",
        "Reliable follow-through",
        "Helping teammates unblock",
      ],
      allowOther: true,
    },
  ],
  [
    {
      category: "Psychometric & Work Style",
      question: "When stuck on a bug, what do you try first?",
      options: [
        "Read docs & logs",
        "Break it into smaller parts",
        "Ask a teammate",
        "Search similar code",
      ],
      allowOther: false,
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
      allowOther: false,
    },
    {
      category: "Psychometric & Work Style",
      question: "How do you handle unclear requirements?",
      options: [
        "Draft options & ask early",
        "Start a quick prototype",
        "Research similar examples",
        "Wait for clear specs",
      ],
      allowOther: false,
    },
    {
      category: "Psychometric & Work Style",
      question: "What pace energizes you most?",
      options: [
        "Fast iterative shipping",
        "Steady planned milestones",
        "Deep research sprints",
        "Variety every week",
      ],
      allowOther: false,
    },
  ],
  [
    {
      category: "Projects & Goals",
      question: "What kind of project are you proudest of?",
      options: [
        "Web or mobile app",
        "Automation or script",
        "Data report or dashboard",
        "Group or client deliverable",
      ],
      allowOther: true,
    },
    {
      category: "Projects & Goals",
      question: "What impact did your best project have?",
      options: [
        "Saved time or effort",
        "Improved quality or accuracy",
        "Helped users or peers",
        "Earned top grade or praise",
      ],
      allowOther: true,
    },
    {
      category: "Projects & Goals",
      question: "Which company size do you prefer?",
      options: [
        "Early-stage startup",
        "Growing mid-size company",
        "Large enterprise",
        "Remote / freelance",
      ],
      allowOther: false,
    },
    {
      category: "Projects & Goals",
      question: "What is your top 1-year career goal?",
      options: [
        "Land my first role",
        "Deepen core expertise",
        "Switch into a new field",
        "Take on more ownership",
      ],
      allowOther: true,
    },
  ],
];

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
    const answeredCount = answers.length;

    if (answeredCount >= 16) {
      return NextResponse.json({ isComplete: true, questions: [] }, { status: 200 });
    }

    const batchIndex = Math.floor(answeredCount / 4);
    const batchGoal =
      batchIndex === 0
        ? "Batch 1: Core profile, education, experience level, and domain"
        : batchIndex === 1
          ? "Batch 2: Domain-specific technical/soft skills and concrete tools"
          : batchIndex === 2
            ? "Batch 3: Psychometric work style, problem-solving, collaboration, and pace"
            : "Batch 4: Projects, achievements, and career goals";

    const historyText =
      answeredCount === 0
        ? "No answers yet."
        : answers
            .map(
              (a, i) =>
                `Q${i + 1} [${a.category}]: ${a.question} -> ${a.selectedOption}`
            )
            .join("\n");

    const prompt = `Generate a batch of EXACTLY 4 short MCQ questions for an adaptive career & psychometric resume builder.

CURRENT BATCH: ${batchGoal}

STRICT LENGTH RULES:
- question: MAX 10 to 14 words. One direct sentence. Zero fluff.
- options: EXACTLY 4 mutually exclusive choices. Each choice MAX 2 to 6 words.
- Example: "When stuck on a bug, what do you try first?" -> ["Read docs & logs", "Break it into smaller parts", "Ask a teammate", "Search similar code"]
- Adapt strongly to prior answers. Never repeat prior questions.

PRIOR ANSWERS:
${historyText}`;

    try {
      const { data } = await generateWithFallback<{
        questions?: Array<{
          category?: string;
          question?: string;
          options?: string[];
          allowOther?: boolean;
        }>;
      }>({
        chain: "fast",
        contents: prompt,
        config: {
          temperature: 0.3,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    question: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    allowOther: { type: Type.BOOLEAN },
                  },
                  required: ["category", "question", "options"],
                },
              },
            },
            required: ["questions"],
          },
        },
      });

      const validQuestions: BatchQuestion[] = Array.isArray(data.questions)
        ? data.questions
            .filter(
              (q) =>
                typeof q.question === "string" &&
                q.question.trim().length > 0 &&
                Array.isArray(q.options) &&
                q.options.length >= 4
            )
            .slice(0, 5)
            .map((q) => ({
              category: q.category?.trim() || "Profile",
              question: q.question!.trim(),
              options: q.options!.slice(0, 4).map((o) => String(o).trim()),
              allowOther: Boolean(q.allowOther ?? true),
            }))
        : [];

      if (validQuestions.length >= 3) {
        return NextResponse.json(
          { isComplete: false, questions: validQuestions },
          { status: 200 }
        );
      }
    } catch (err) {
      if (err instanceof GeminiBusyError) {
        console.warn("[/api/build/next-question] All fast models busy — using fallback batch");
      } else {
        console.warn("[/api/build/next-question] Falling back:", err);
      }
    }

    const fallback = FALLBACK_BATCHES[batchIndex] ?? FALLBACK_BATCHES[3];
    return NextResponse.json(
      { isComplete: false, questions: fallback, isFallback: true },
      { status: 200 }
    );
  } catch (err) {
    console.error("[/api/build/next-question] Fatal error:", err);
    return NextResponse.json(
      { error: "AI is temporarily busy — please wait a few seconds and tap Retry." },
      { status: 429 }
    );
  }
}
