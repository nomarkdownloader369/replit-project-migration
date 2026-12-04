import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { safeRedirect } from "@/lib/safe-redirect";
import { fetchTrustedImage, isAllowedImageType, parseTrustedCloudfamUrl, readLimited, ResponseTooLarge, MAX_IMAGE_BYTES } from "@/lib/safe-fetch";

describe("post-login redirects", () => {
  it("keeps legitimate internal destinations", () => {
    expect(safeRedirect("/favorites")).toBe("/favorites");
    expect(safeRedirect("/watch/cf-abc?t=1#x")).toBe("/watch/cf-abc?t=1#x");
    expect(safeRedirect("/admin/videos")).toBe("/admin/videos");
  });
  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "\\\\evil.com", "/\\/evil.com", "/%09/evil.com".replace("%09", "\t"), "javascript:alert(1)", " /x", "evil.com", "", null, 42])("rejects %s", (raw) => {
    expect(safeRedirect(raw)).toBe("/");
  });
});

describe("thumbnail relay destinations", () => {
  it("allows CloudFam over HTTPS", () => {
    expect(parseTrustedCloudfamUrl("https://cloudfam.io/i/a.jpg")?.hostname).toBe("cloudfam.io");
    expect(parseTrustedCloudfamUrl("https://img.cloudfam.io/a.webp")).not.toBeNull();
  });
  it.each([
    "http://cloudfam.io/a.jpg", "https://localhost/a.jpg", "https://127.0.0.1/a.jpg", "https://10.0.0.5/a.jpg",
    "https://192.168.1.1/a.jpg", "https://169.254.169.254/latest/meta-data", "https://[::1]/a.jpg",
    "https://cloudfam.io.evil.com/a.jpg", "https://evilcloudfam.io/a.jpg", "https://user:pw@cloudfam.io/a.jpg",
    "https://cloudfam.io:8443/a.jpg", "file:///etc/passwd", "ftp://cloudfam.io/a", "not a url", "https://example.com/a.jpg",
  ])("rejects %s", (raw) => { expect(parseTrustedCloudfamUrl(raw)).toBeNull(); });
});

describe("image responses", () => {
  const img = (body: BodyInit | null, init: ResponseInit) => async () => new Response(body, init);
  it("accepts only image content types", () => {
    expect(isAllowedImageType("image/jpeg; charset=x")).toBe("image/jpeg");
    expect(isAllowedImageType("image/svg+xml")).toBeNull();
    expect(isAllowedImageType("text/html")).toBeNull();
    expect(isAllowedImageType(null)).toBeNull();
  });
  it("returns a legitimate CloudFam thumbnail", async () => {
    const r = await fetchTrustedImage("https://cloudfam.io/t.jpg", img(new Uint8Array([1, 2, 3]), { status: 200, headers: { "content-type": "image/jpeg" } }) as typeof fetch);
    expect(r?.type).toBe("image/jpeg"); expect(r?.body.byteLength).toBe(3);
  });
  it("does not follow redirects to prohibited destinations", async () => {
    const r = await fetchTrustedImage("https://cloudfam.io/t.jpg", img(null, { status: 302, headers: { location: "http://169.254.169.254/" } }) as typeof fetch);
    expect(r).toBeNull();
  });
  it("rejects invalid content types", async () => {
    expect(await fetchTrustedImage("https://cloudfam.io/t.jpg", img("<html>", { status: 200, headers: { "content-type": "text/html" } }) as typeof fetch)).toBeNull();
  });
  it("never fetches untrusted hosts", async () => {
    let called = false;
    const r = await fetchTrustedImage("https://127.0.0.1/t.jpg", (async () => { called = true; return new Response(); }) as typeof fetch);
    expect(r).toBeNull(); expect(called).toBe(false);
  });
  it("rejects oversized responses declared by length", async () => {
    const r = await fetchTrustedImage("https://cloudfam.io/t.jpg", img("x", { status: 200, headers: { "content-type": "image/png", "content-length": String(MAX_IMAGE_BYTES + 1) } }) as typeof fetch);
    expect(r).toBeNull();
  });
  it("aborts while streaming once the cap is exceeded, without a length header", async () => {
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({ pull(c) { pulled++; c.enqueue(new Uint8Array(1000)); } });
    await expect(readLimited(new Response(stream), 2500)).rejects.toBeInstanceOf(ResponseTooLarge);
    expect(pulled).toBeLessThan(10);
  });
});

describe("secret exposure", () => {
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(tsx?)$/.test(f)) files.push(p); } };
  walk("src");
  it("reads provider secrets only in server-only modules", () => {
    const offenders = files.filter((f) => !/\.server\.ts$|\.functions\.ts$|[\\/]test[\\/]|[\\/]routes[\\/]api[\\/]|server\.ts$|integrations[\\/]supabase[\\/]cron-auth\.ts$/.test(f) && /process\.env\W*(CLOUDFAM_API_KEY|GEMINI_API_KEY|SUPABASE_SERVICE_ROLE_KEY|LOVABLE_CRON_SECRET)/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
  it("never puts access tokens in relay URLs", () => {
    expect(readFileSync("src/lib/collage-detect.ts", "utf8")).not.toMatch(/access_token=/);
    expect(readFileSync("src/routes/api/public/thumb-pixels.ts", "utf8")).not.toMatch(/searchParams\.get\("access_token"\)/);
  });
});
