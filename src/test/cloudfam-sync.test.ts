import { describe, it, expect, vi, afterEach } from 'vitest';
import { pendingCloudfamVideo, isVideoFile, retryDelaySeconds } from '@/lib/cloudfam-sync-contract';
import { cloudfamGet, CloudfamApiError } from '@/lib/cloudfam-api.server';
const file = { id: 42, filename: 'sample.mp4', fileCode: 'fixture42', fileSizeBytes: 1000, downloadCount: 0, uploadedAt: '2026-11-25' };
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe('CloudFam import rules (simulated)', () => {
  it('imports only recognized video files', () => { expect(isVideoFile('sample.mp4')).toBe(true); expect(isVideoFile('archive.zip')).toBe(false); });
  it('every discovered video is pending, never published', () => { expect(pendingCloudfamVideo(file).status).toBe('pending'); });
  it('repeated discoveries have the same stable provider ID', () => { expect(pendingCloudfamVideo(file).id).toBe('cf-fixture42'); expect(pendingCloudfamVideo(file).provider_file_code).toBe('fixture42'); expect(pendingCloudfamVideo(file).id).toBe(pendingCloudfamVideo(file).id); });
  it('respects provider cooldown and bounds exponential retries', () => { expect(retryDelaySeconds(1, 600)).toBe(600); expect(retryDelaySeconds(2)).toBe(240); expect(retryDelaySeconds(99)).toBeLessThanOrEqual(86400); });
  it('handles authentication errors without reflecting provider bodies', async () => {
    vi.stubEnv('CLOUDFAM_API_KEY', 'fixture-key'); vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('private body', { status: 403 })));
    await expect(cloudfamGet('files')).rejects.toThrow('CloudFam rejected the key or account permissions.');
  });
  it('captures rate limits with Retry-After', async () => {
    vi.stubEnv('CLOUDFAM_API_KEY', 'fixture-key'); vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 429, headers: { 'Retry-After': '300' } })));
    try { await cloudfamGet('files'); expect.fail('Expected rate limit'); } catch (e) { expect(e).toBeInstanceOf(CloudfamApiError); if (e instanceof CloudfamApiError) { expect(e.rateLimited).toBe(true); expect(e.retryAfterSeconds).toBe(300); } }
  });
  it('handles invalid JSON and network failures safely', async () => {
    vi.stubEnv('CLOUDFAM_API_KEY', 'fixture-key'); const fetcher = vi.fn().mockResolvedValueOnce(new Response('{', { headers: { 'content-type': 'application/json' } })).mockRejectedValueOnce(new Error('network')); vi.stubGlobal('fetch', fetcher);
    await expect(cloudfamGet('files')).rejects.toThrow('invalid JSON'); await expect(cloudfamGet('files')).rejects.toThrow('could not be reached');
  });
});
