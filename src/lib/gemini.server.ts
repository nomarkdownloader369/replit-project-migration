import { GoogleGenAI, type Content } from "@google/genai";

export const GEMINI_MODEL = "gemini-3.5-flash-lite";

export class GeminiRequestError extends Error {
  constructor(public status: number, public unknownOutcome: boolean) {
    super('Gemini could not complete this request. Check configuration, quota, and provider status.');
  }
}

function createClient() {
  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey) throw new Error("Gemini API key is not configured.");
  return new GoogleGenAI({ apiKey });
}

export async function generateGeminiText(input: {
  contents: Content[];
  systemInstruction: string;
  responseSchema?: unknown;
  maxOutputTokens: number;
}) {
  const client = createClient();
  try {
    const response = await client.models.generateContent({
      model: GEMINI_MODEL,
      contents: input.contents,
      config: {
        systemInstruction: input.systemInstruction,
        maxOutputTokens: input.maxOutputTokens,
        temperature: 0.35,
        ...(input.responseSchema
          ? { responseMimeType: "application/json", responseJsonSchema: input.responseSchema }
          : {}),
      },
    });
    const text = response.text?.trim();
    if (!text) throw new Error("Gemini returned an empty response.");
    return text;
  } catch (error) {
    // Provider errors can contain request details. Keep them out of the browser and logs.
    const status = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number' ? error.status : 0;
    throw new GeminiRequestError(status, status === 0 || status >= 500);
  }
}
