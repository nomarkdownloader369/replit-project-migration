import { createFileRoute } from "@tanstack/react-router";
import { fetchTrustedImage, parseTrustedCloudfamUrl } from "@/lib/safe-fetch";

const deny = (msg: string, status: number) => new Response(msg, { status, headers: { "cache-control": "no-store", "x-robots-tag": "noindex" } });

// Same-origin image relay used only so the browser can read thumbnail pixels for collage detection.
export const Route = createFileRoute("/api/public/thumb-pixels")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const header = request.headers.get("authorization");
        const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
        if (!token) return deny("Authentication required", 401);
        const { createClient } = await import("@supabase/supabase-js");
        const auth = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, { auth: { persistSession: false, autoRefreshToken: false } });
        const { data: claims } = await auth.auth.getClaims(token);
        const userId = claims?.claims.sub;
        if (!userId) return deny("Authentication required", 401);
        const raw = new URL(request.url).searchParams.get("url");
        if (!parseTrustedCloudfamUrl(raw)) return deny("Bad url", 400);
        const { enforceRateLimit } = await import("@/lib/rate-limit.server");
        try { await enforceRateLimit("thumb-relay", `user:${userId}`, 240, 60); } catch { return deny("Too many requests", 429); }
        const image = await fetchTrustedImage(raw);
        if (!image) return deny("Unavailable", 502);
        return new Response(image.body, { headers: { "content-type": image.type, "content-length": String(image.body.byteLength), "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'", "x-robots-tag": "noindex, noimageindex" } });
      },
    },
  },
});
