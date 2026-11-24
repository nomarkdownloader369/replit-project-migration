import { GoogleGenAI, type Content } from "@google/genai";

export const GEMINI_MODEL = "gemini-3.5-flash-lite";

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
  } catch {
    // Provider errors can contain request details. Keep them out of the browser and logs.
    throw new Error("Gemini could not complete this request. Check the API key, quota, and provider status.");
  }
}
