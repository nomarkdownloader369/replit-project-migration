export class CloudfamApiError extends Error {
  constructor(message: string, public retryable = false, public retryAfterSeconds = 60, public rateLimited = false) { super(message); }
}
export async function cloudfamGet(path: string): Promise<unknown> {
  const key = process.env['CLOUDFAM_API_KEY'];
  if (!key) throw new CloudfamApiError('CloudFam key is not configured.');
  const url = new URL(path, 'https://cloudfam.io/api/v3/');
  if (url.origin !== 'https://cloudfam.io' || !url.pathname.startsWith('/api/v3/')) throw new Error('Invalid provider path.');
  let response: Response;
  try { response = await fetch(url, { headers: { 'X-API-Key': key, Accept: 'application/json' }, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(5000) }); }
  catch { throw new CloudfamApiError('CloudFam timed out or could not be reached.', true); }
  if (response.status === 429) {
    const h = response.headers.get('retry-after');
    const seconds = h && /^\d+$/.test(h) ? Number(h) : h ? Math.ceil((Date.parse(h) - Date.now()) / 1000) : 60;
    throw new CloudfamApiError('CloudFam rate limit reached.', true, Number.isFinite(seconds) ? Math.max(60, seconds) : 60, true);
  }
  if (response.status === 401 || response.status === 403) throw new CloudfamApiError('CloudFam rejected the key or account permissions.');
  if (!response.ok) throw new CloudfamApiError(`CloudFam request failed (HTTP ${response.status}).`, response.status >= 500);
  if (!response.headers.get('content-type')?.includes('application/json')) throw new CloudfamApiError('CloudFam returned an unexpected format.', true);
  try { return await response.json(); } catch { throw new CloudfamApiError('CloudFam returned invalid JSON.', true); }
}
