import { GoogleGenAI, type GenerateContentConfig } from "@google/genai";

export const DEFAULT_MODEL_CHAIN = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
] as const;

export const FAST_MODEL_CHAIN = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
] as const;

const COOLDOWN_MS = 60_000;
const modelCooldowns = new Map<string, number>();

export class GeminiBusyError extends Error {
  constructor(
    message = "AI is temporarily busy — please wait a few seconds and tap Retry."
  ) {
    super(message);
    this.name = "GeminiBusyError";
  }
}

export function stripAndParseJson<T>(raw: string | undefined | null): T {
  if (!raw || typeof raw !== "string") {
    throw new Error("Gemini returned an empty response.");
  }

  let cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  return JSON.parse(cleaned) as T;
}

function getErrorStatus(err: unknown): number | null {
  if (err && typeof err === "object") {
    if ("status" in err && typeof (err as { status: unknown }).status === "number") {
      return (err as { status: number }).status;
    }
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("429") || msg.toLowerCase().includes("quota") || msg.toLowerCase().includes("resource_exhausted")) {
    return 429;
  }
  if (msg.includes("503") || msg.toLowerCase().includes("unavailable") || msg.toLowerCase().includes("high demand")) {
    return 503;
  }
  return null;
}

function isCoolingDown(model: string): boolean {
  const until = modelCooldowns.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldowns.delete(model);
    return false;
  }
  return true;
}

function setCooldown(model: string): void {
  modelCooldowns.set(model, Date.now() + COOLDOWN_MS);
}

async function callModelWithTimeout(
  ai: GoogleGenAI,
  model: string,
  contents: string,
  config: GenerateContentConfig | undefined,
  timeoutMs: number
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await ai.models.generateContent({
      model,
      contents,
      config: {
        ...config,
        abortSignal: controller.signal,
      },
    });
    if (!res.text) {
      throw new Error("Empty response");
    }
    return res.text;
  } finally {
    clearTimeout(timer);
  }
}

export interface GenerateWithFallbackOptions {
  contents: string;
  config?: GenerateContentConfig;
  chain?: "default" | "fast";
  timeoutMs?: number;
}

export async function generateWithFallback<T = unknown>(
  options: GenerateWithFallbackOptions
): Promise<{ data: T; rawText: string; model: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const chainType = options.chain ?? "default";
  const models =
    chainType === "fast" ? FAST_MODEL_CHAIN : DEFAULT_MODEL_CHAIN;
  const timeoutMs = options.timeoutMs ?? (chainType === "fast" ? 12_000 : 25_000);

  let triedAny = false;

  for (const model of models) {
    if (isCoolingDown(model)) {
      console.warn(`[gemini] skipping ${model} (cooldown)`);
      continue;
    }

    triedAny = true;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const rawText = await callModelWithTimeout(
          ai,
          model,
          options.contents,
          options.config,
          timeoutMs
        );
        const data = stripAndParseJson<T>(rawText);
        return { data, rawText, model };
      } catch (err) {
        const status = getErrorStatus(err);
        console.warn(
          `[gemini] model=${model} status=${status ?? "error"} attempt=${attempt + 1}`
        );

        if (status === 429) {
          setCooldown(model);
          break; // switch immediately to next model
        }

        if (status === 503 && attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 2000));
          continue; // retry this model once
        }

        if (status === 503) {
          setCooldown(model);
        }
        break; // move to next model
      }
    }
  }

  if (!triedAny) {
    console.warn(`[gemini] all models in "${chainType}" chain are cooling down`);
  }
  throw new GeminiBusyError();
}
