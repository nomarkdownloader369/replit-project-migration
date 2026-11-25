import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseCloudfamFilePage, type CloudfamFilePage } from "./cloudfam-contract";

const requireCloudfamAdmin = createMiddleware({ type: "function" }).middleware([requireSupabaseAuth]).server(async ({ context, next }) => {
  const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error || data !== true) throw new Error("Administrator access required.");
  return next();
});

const BASE = "https://cloudfam.io/api/v3/";
const codeSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const pageInput = z.object({ page: z.number().int().min(1).max(10000).default(1), query: z.string().trim().max(100).default("") });

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

async function cloudfamGet<T>(path: string): Promise<T> {
  const key = process.env["CLOUDFAM_API_KEY"];
  if (!key) throw new Error("CloudFam API key is not configured on the server. Add CLOUDFAM_API_KEY in Cloud secrets.");
  const url = new URL(path, BASE);
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { "X-API-Key": key, Accept: "application/json" },
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error("CloudFam could not be reached. Check the connection and try again.");
  }
  if (response.status >= 300 && response.status < 400) throw new Error("CloudFam redirected the request unexpectedly.");
  if (!response.ok) {
    if (response.status === 429) throw new Error("CloudFam rate limit reached. Wait a minute and try again.");
    if (response.status === 401 || response.status === 403) throw new Error("CloudFam rejected the API key. Check the key and account permissions.");
    throw new Error(`CloudFam returned HTTP ${response.status}. Try again later.`);
  }
  if (!response.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    throw new Error("CloudFam returned an unexpected response format.");
  }
  let body: unknown;
  try { body = await response.json(); } catch { throw new Error("CloudFam returned invalid JSON."); }
  return body as T;
}

async function recordActivity(userId: string, action: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("assistant_activity").insert({ user_id: userId, action });
  } catch {
    // Provider work is not undone if an optional audit insert is unavailable.
  }
}

export const checkCloudfamConnection = createServerFn({ method: "POST" })
  .middleware([requireCloudfamAdmin])
  .handler(async ({ context }) => {
    try {
      const body = await cloudfamGet<unknown>("files?limit=1&page=1&status=active");
      const page = parseCloudfamFilePage(body, 1);
      await recordActivity(context.userId, "cloudfam_connection_checked");
      return { connected: true, fileCount: page.total, checkedAt: new Date().toISOString() };
    } catch (error) {
      await recordActivity(context.userId, "cloudfam_connection_failed");
      throw error instanceof Error ? error : new Error("CloudFam connection failed.");
    }
  });

export const getCloudfamFiles = createServerFn({ method: "POST" })
  .middleware([requireCloudfamAdmin])
  .inputValidator((input: unknown) => pageInput.parse(input))
  .handler(async ({ data, context }): Promise<CloudfamFilePage> => {
    const params = new URLSearchParams({ limit: "20", page: String(data.page), status: "active" });
    if (data.query) params.set("q", data.query);
    const body = await cloudfamGet<unknown>(`files?${params.toString()}`);
    const result = parseCloudfamFilePage(body, data.page);
    await recordActivity(context.userId, "cloudfam_files_listed");
    return result;
  });

export const queueCloudfamFile = createServerFn({ method: "POST" })
  .middleware([requireCloudfamAdmin])
  .inputValidator((input: unknown) => z.object({ fileCode: codeSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const params = new URLSearchParams({ file_code: data.fileCode });
    const body = object(await cloudfamGet<unknown>(`file/info?${params.toString()}`));
    const result = Array.isArray(body?.["result"]) ? body["result"] : [];
    const file = object(result[0]);
    if (file?.["filecode"] !== data.fileCode || file["is_alive"] !== true || typeof file["name"] !== "string") {
      throw new Error("CloudFam did not confirm that this file is active.");
    }
    const title = file["name"].replace(/[\u0000-\u001f\u007f]/g, "").split(/[\\/]/).pop()?.trim().slice(0, 200);
    if (!title) throw new Error("CloudFam returned an invalid filename.");
    if (!/\.(?:mp4|m4v|webm|mov|mkv|avi|flv|wmv)$/i.test(title)) throw new Error("Only CloudFam files with a recognized video extension can be queued.");

    const embedUrl = `https://cloudfam.io/embed/${data.fileCode}`;
    const videoId = `cf-${data.fileCode}`;
    const { data: existing, error: lookupError } = await context.supabase.from("videos").select("id").eq("id", videoId).maybeSingle();
    if (lookupError) throw new Error("Could not check the PureXDark review queue.");
    const { data: duplicateEmbed, error: duplicateError } = await context.supabase.from("videos").select("id").eq("embed_url", embedUrl).maybeSingle();
    if (duplicateError) throw new Error("Could not check for a duplicate video.");
    if (existing || duplicateEmbed) return { queued: false, alreadyQueued: true, id: existing?.id ?? duplicateEmbed?.id };

    const { data: saved, error } = await context.supabase.from("videos").insert({
      id: videoId,
      title,
      title_ar: "",
      description: "",
      category: "classic",
      thumbnail: "",
      embed_url: embedUrl,
      duration: "",
      status: "pending",
    }).select("id,title,status").single();
    if (error || !saved) {
      if (error?.code === "23505") return { queued: false, alreadyQueued: true, id: videoId };
      throw new Error("The CloudFam file could not be added to the PureXDark review queue.");
    }
    await recordActivity(context.userId, "cloudfam_file_queued");
    return { queued: true, alreadyQueued: false, id: saved.id, title: saved.title, status: saved.status };
  });
