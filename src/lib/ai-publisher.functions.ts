import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { generateGeminiText, GEMINI_MODEL } from "./gemini.server";

const CATS = ["action", "drama", "thriller", "horror", "documentary", "music", "sports", "classic"];
const metadataSchema = z.object({
  titleEn: z.string().trim().min(1).max(100),
  titleAr: z.string().trim().min(1).max(100),
  descriptionEn: z.string().trim().max(500),
  descriptionAr: z.string().trim().max(500),
  category: z.enum(CATS as [string, ...string[]]),
  tags: z.array(z.string().trim().min(1).max(40)).max(10),
});

export const generateVideoMetadata = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ sourceText: z.string().trim().min(3).max(2000) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (error || !isAdmin) throw new Error("Only admins can generate metadata.");
    const { enforceRateLimit } = await import("./rate-limit.server"); await enforceRateLimit("ai-publisher", `user:${context.userId}`, 30, 600);
    const text = await generateGeminiText({
      contents: [{ role: "user", parts: [{ text: `Source notes supplied by the administrator:\n${data.sourceText}` }] }],
      systemInstruction: "Create concise bilingual metadata for a video catalog from the administrator's source notes only. Do not infer scenes, people, performers, or events that are not stated. Do not request or describe explicit sexual details. Write an accurate, neutral English title and Modern Standard Arabic title, brief factual descriptions, one allowed category, and up to 10 short tags. Return only the requested JSON object.",
      responseSchema: {
        type: "object",
        properties: {
          titleEn: { type: "string" },
          titleAr: { type: "string" },
          descriptionEn: { type: "string" },
          descriptionAr: { type: "string" },
          category: { type: "string", enum: CATS },
          tags: { type: "array", items: { type: "string" } },
        },
        required: ["titleEn", "titleAr", "descriptionEn", "descriptionAr", "category", "tags"],
      },
      maxOutputTokens: 768,
    });
    const result = metadataSchema.parse(JSON.parse(text));
    return {
      ...result,
      category: CATS.includes(result.category) ? result.category : "classic",
      tags: result.tags.slice(0, 10),
      model: GEMINI_MODEL,
    };
  });
