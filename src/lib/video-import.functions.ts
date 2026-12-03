import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Signed-in members only; requests are restricted to Cloudfam, not arbitrary URLs.
export const getCloudfamThumbnail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ embedId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/) }).parse(input))
  .handler(async ({ data, context }) => {
    const { enforceRateLimit } = await import("./rate-limit.server");
    await enforceRateLimit("cloudfam-details", `user:${context.userId}`, 120, 60);
    const { fetchCloudfamDetails } = await import("./cloudfam-thumbnail.server");
    return fetchCloudfamDetails(data.embedId);
  });