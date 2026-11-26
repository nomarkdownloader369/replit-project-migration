import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const requireVideoAdmin = createMiddleware({ type: "function" }).middleware([requireSupabaseAuth]).server(async ({ context, next }) => {
  const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error || data !== true) throw new Error("Administrator access required.");
  return next();
});

export const updateVideoReviewStatus = createServerFn({ method: "POST" })
  .middleware([requireVideoAdmin])
  .inputValidator((input: unknown) => z.object({
    id: z.string().trim().min(1).max(200),
    status: z.enum(["pending", "published", "rejected", "archived"]),
    confirmed: z.literal(true),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: video, error: lookupError } = await context.supabase.from("videos")
      .select("id,title,title_ar,category,embed_url,status")
      .eq("id", data.id)
      .single();
    if (lookupError || !video) throw new Error("Video is no longer available.");
    if (video.status === data.status) return { changed: false, status: video.status };

    if (data.status === "published") {
      let validEmbed = false;
      try {
        const url = new URL(video.embed_url);
        validEmbed = url.protocol === "https:" && !url.username && !url.password && !url.port;
      } catch { /* An invalid embed cannot be published. */ }
      const validCategories = ["action", "drama", "thriller", "horror", "documentary", "music", "sports", "classic"];
      if (!video.title.trim() || !video.title_ar.trim() || !validCategories.includes(video.category) || !validEmbed) {
        throw new Error("Complete both titles, choose a category, and check the video source before publishing.");
      }
    }

    const { data: saved, error } = await context.supabase.from("videos").update({ status: data.status }).eq("id", video.id).select("id,status").single();
    if (error || !saved) throw new Error("Video status could not be saved.");
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("assistant_activity").insert({
        user_id: context.userId,
        action: data.status === "published" ? "video_published" : "video_unpublished",
      });
    } catch {
      // The status change is confirmed by Supabase; the admin activity feed is best-effort.
    }
    return { changed: true, status: saved.status };
  });
