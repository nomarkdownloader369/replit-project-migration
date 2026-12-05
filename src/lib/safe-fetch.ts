/** Trusted media hosts for server-side fetches. HTTPS on the default port only, no credentials. */
export function isTrustedCloudfamUrl(u: URL): boolean {
  const h = u.hostname.toLowerCase();
  return u.protocol === "https:" && !u.username && !u.password && !u.port && (h === "cloudfam.io" || h.endsWith(".cloudfam.io"));
}

export function parseTrustedCloudfamUrl(raw: string | null | undefined): URL | null {
  if (!raw || raw.length > 2048) return null;
  try { const u = new URL(raw); return isTrustedCloudfamUrl(u) ? u : null; } catch { return null; }
}

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
export function isAllowedImageType(header: string | null): string | null {
  const t = ((header ?? "").split(";")[0] ?? "").trim().toLowerCase();
  return IMAGE_TYPES.includes(t) ? t : null;
}

export class ResponseTooLarge extends Error {}

/** Reads a body while streaming, aborting as soon as it exceeds maxBytes. */
export async function readLimited(response: Response, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (declared > maxBytes) { await response.body?.cancel().catch(() => {}); throw new ResponseTooLarge(); }
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = []; let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) throw new ResponseTooLarge();
      chunks.push(value);
    }
  } catch (e) { await reader.cancel().catch(() => {}); throw e; }
  const out = new Uint8Array(total); let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.byteLength; }
  return out;
}

export const MAX_IMAGE_BYTES = 5_000_000;

export class MediaAccessError extends Error {}

/** Complete, bounded provider responses only. Never forward the API credential to media hosts. */
export async function fetchTrustedBytes(raw: string, maxBytes: number, types: readonly string[], fetcher: typeof fetch = fetch) {
  const target = parseTrustedCloudfamUrl(raw);
  if (!target) throw new MediaAccessError('Media destination is not an approved HTTPS CloudFam host.');
  let response: Response;
  try { response = await fetcher(target.href, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15_000) }); }
  catch { throw new MediaAccessError('CloudFam media request timed out or could not connect.'); }
  const mime = ((response.headers.get('content-type') ?? '').split(';')[0] ?? '').trim().toLowerCase();
  if (response.status !== 200 || !types.includes(mime)) {
    await response.body?.cancel().catch(() => {});
    throw new MediaAccessError(response.status >= 300 && response.status < 400 ? 'CloudFam media URL redirects; redirects are not followed.' : `CloudFam did not return supported media (HTTP ${response.status}).`);
  }
  try {
    const bytes = await readLimited(response, maxBytes);
    if (!bytes.byteLength) throw new MediaAccessError('CloudFam returned an empty media response.');
    return { bytes, mime };
  } catch (error) {
    if (error instanceof ResponseTooLarge) throw new MediaAccessError(`Media exceeds the safe ${maxBytes}-byte processing limit.`);
    if (error instanceof MediaAccessError) throw error;
    throw new MediaAccessError('CloudFam media transfer was interrupted.');
  }
}

/** Fetches one trusted image: no redirects followed, total timeout, streamed size cap, image type check. */
export async function fetchTrustedImage(raw: string | null, fetcher: typeof fetch = fetch): Promise<{ type: string; body: Uint8Array<ArrayBuffer> } | null> {
  const target = parseTrustedCloudfamUrl(raw);
  if (!target) return null;
  try {
    const r = await fetcher(target.href, { redirect: "manual", signal: AbortSignal.timeout(8_000), headers: { Accept: "image/*" } });
    const type = isAllowedImageType(r.headers.get("content-type"));
    if (r.status !== 200 || !type) { await r.body?.cancel().catch(() => {}); return null; }
    return { type, body: await readLimited(r, MAX_IMAGE_BYTES) };
  } catch { return null; }
}
