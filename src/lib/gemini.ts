import type { MockQuestion } from "./interview-engine";

/**
 * Gemini integration (REST, no SDK dependency).
 *
 * The model is used only where it adds something the deterministic engines
 * cannot: writing interview questions that are specific to the role and
 * company being practised for. Scoring stays deterministic (keyword matching in
 * interview-engine) so a model failure can never change a candidate's score.
 *
 * If GEMINI_API_KEY is not set, every helper returns null and the app falls
 * back to the existing question bank exactly as before.
 */

const DEFAULT_MODEL = "gemini-1.5-pro-latest";
const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

function getModelName(): string {
  return process.env.GEMINI_MODEL || DEFAULT_MODEL;
}

/** Parses a model response that should be JSON, tolerating stray prose or fences. */
export function parseModelJson<T>(raw: string): T | null {
  const text = (raw || "").trim();
  if (!text) return null;

  try {
    return JSON.parse(text) as T;
  } catch {
    // fall through to the brace-slice fallback
  }

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1)) as T;
    } catch {
      return null;
    }
  }

  return null;
}

type GeneratedQuestions = {
  questions?: Array<{ text?: string; expectedKeywords?: string[] }>;
};

type GeminiResponse = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
};

/**
 * Calls the Gemini REST API and returns the raw text of the first candidate.
 * Throws on transport or API errors so the caller can fall back.
 */
async function callGemini(prompt: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return "";

  const url = `${API_BASE}/${encodeURIComponent(getModelName())}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: "application/json",
      },
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Gemini API ${res.status}: ${detail.slice(0, 200)}`);
  }

  const data = (await res.json()) as GeminiResponse;
  return data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("") || "";
}

/**
 * Generates role-specific interview questions. Returns null when Gemini is not
 * configured, when the call fails, or when the response cannot be parsed, so
 * the caller can fall back to the static question bank.
 */
export async function generateQuestionsWithGemini(
  role: string,
  company: string,
  difficulty: string,
  count = 5
): Promise<MockQuestion[] | null> {
  if (!isGeminiConfigured()) return null;

  const prompt = [
    `You are writing mock interview questions for a candidate practising for a ${role} role at ${company}.`,
    `Difficulty: ${difficulty}.`,
    `Write exactly ${count} questions. Mix technical and behavioural.`,
    `For each question give 3-5 keywords a strong answer would contain; they are used for keyword scoring, so keep them short and lowercase.`,
    `Return JSON only, in this shape:`,
    `{"questions":[{"text":"...","expectedKeywords":["...","..."]}]}`,
  ].join("\n");

  try {
    const raw = await callGemini(prompt);
    const parsed = parseModelJson<GeneratedQuestions>(raw);
    const rows = parsed?.questions;
    if (!Array.isArray(rows) || rows.length === 0) return null;

    const questions: MockQuestion[] = rows
      .filter((row) => typeof row?.text === "string" && row.text.trim().length > 0)
      .slice(0, count)
      .map((row, index) => ({
        id: `ai_${Date.now()}_${index + 1}`,
        text: String(row.text).trim(),
        expectedKeywords: Array.isArray(row.expectedKeywords)
          ? row.expectedKeywords
              .filter((keyword) => typeof keyword === "string" && keyword.trim().length > 0)
              .map((keyword) => keyword.trim().toLowerCase())
              .slice(0, 8)
          : [],
      }));

    return questions.length > 0 ? questions : null;
  } catch (error) {
    console.error("Gemini question generation failed:", error);
    return null;
  }
}
