import { getRequestHeader } from "@tanstack/react-start/server";

export class RateLimitError extends Error { constructor() { super("Too many requests. Please wait a moment and try again."); } }

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Hashed client address; raw addresses are never stored. */
export async function clientSubject() {
  const ip = getRequestHeader("cf-connecting-ip") ?? getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ?? getRequestHeader("x-real-ip") ?? "unknown";
  return `ip:${(await digest(`pxd-rl:${ip}`)).slice(0, 48)}`;
}

/** Durable fixed-window limit backed by the database; fails closed. */
export async function enforceRateLimit(bucket: string, subject: string, limit: number, windowSeconds: number) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("consume_rate_limit", { p_bucket: bucket, p_subject: subject, p_limit: limit, p_window_seconds: windowSeconds });
  if (error) throw new Error("Request could not be processed. Please try again.");
  if (data !== true) throw new RateLimitError();
}
