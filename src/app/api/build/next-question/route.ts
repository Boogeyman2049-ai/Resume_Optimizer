import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const answerSchema = z.object({
  question: z.string(),
  selectedOption: z.string(),
  category: z.string(),
});

const requestSchema = z.object({
  answers: z.array(answerSchema).max(25),
});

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

    // Hard stop at 20 questions
    if (answers.length >= 20) {
      return NextResponse.json({ isComplete: true }, { status: 200 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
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
                `Q${i + 1} [${a.category}]: ${a.question}\nAnswer: ${a.selectedOption}`
            )
            .join("\n\n");

    const prompt = `You are designing an adaptive 15-to-20 question career & psychometric MCQ assessment to build a candidate's resume from scratch and recommend their top 3 best-fit job roles.

CURRENT QUESTION NUMBER: ${nextNumber} (total should finish cleanly between 15 and 20 questions).

CATEGORY PLAN:
- Q1–Q3: "Core Profile & Level" (education, experience stage, preferred domain such as Software, Data/AI, Design, Marketing, Finance, Operations, etc.)
- Q4–Q11: "Skills & Domain" (adapt deeply to the domain they picked; ask about concrete tools, technical/soft skills, and strengths)
- Q12–Q16: "Psychometric & Work Style" (problem-solving style, ambiguity tolerance, solo vs. collaborative energy, detail vs. big-picture, leadership inclination, pace preference)
- Q17–Q20: "Projects, Achievements & Goals" (types of work completed, tools used, career direction).

RULES:
- If nextNumber >= 16 and you have enough information across all 4 categories (especially skills + psychometric + projects), you may set isComplete: true.
- Otherwise set isComplete: false and return exactly 4 crisp, distinct MCQ options.
- Keep each question short, friendly, and clear (1 sentence).
- Never repeat a question that has already been asked.

CONVERSATION SO FAR:
${historyText}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        temperature: 0.4,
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
    });

    const result = JSON.parse(response.text || "{}") as {
      isComplete?: boolean;
      category?: string;
      question?: string;
      options?: string[];
      allowOther?: boolean;
    };

    if (result.isComplete && answers.length >= 15) {
      return NextResponse.json({ isComplete: true }, { status: 200 });
    }

    return NextResponse.json(
      {
        isComplete: false,
        questionNumber: nextNumber,
        category: result.category || "Profile",
        question: result.question || "Which work environment brings out your best?",
        options:
          Array.isArray(result.options) && result.options.length >= 4
            ? result.options.slice(0, 4)
            : [
                "Fast-paced startup with broad ownership",
                "Structured team with clear processes",
                "Independent deep-focus projects",
                "Collaborative cross-functional teams",
              ],
        allowOther: Boolean(result.allowOther ?? true),
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Next question API error:", err);
    return NextResponse.json(
      { error: "Could not load the next question. Please try again." },
      { status: 500 }
    );
  }
}
