import { describe, expect, it } from 'vitest';
import { collectCloudfamEvidence } from '@/lib/cloudfam-evidence.server';
const info = { stream_url: 'https://cloudfam.io/stream.php?v=a', embed_url: 'https://cloudfam.io/player.php?v=a' };
describe('CloudFam media evidence (simulated provider)', () => {
  it('reports redirected stream links as unavailable instead of filename analysis', async () => {
    const r = await collectCloudfamEvidence(info, (async () => new Response(null, { status: 302, headers: { location: 'https://cloudfam.io/x' } })) as typeof fetch);
    expect(r.method).toBe('unavailable'); expect(r.media).toBeNull(); expect([r.duration, r.quality]).toEqual([null, null]);
  });
  it('never contacts untrusted media hosts', async () => {
    let called = 0;
    const r = await collectCloudfamEvidence({ stream_url: 'https://127.0.0.1/v.mp4' }, (async () => { called++; return new Response(); }) as typeof fetch);
    expect(called).toBe(0); expect(r.method).toBe('unavailable');
  });
  it('labels complete returned video as video evidence and keeps unmeasurable values unknown', async () => {
    const r = await collectCloudfamEvidence({ stream_url: info.stream_url }, (async () => new Response(new Uint8Array([0, 0, 0, 8, 102, 114, 101, 101]), { status: 200, headers: { 'content-type': 'video/mp4' } })) as typeof fetch);
    expect(r.method).toBe('video'); expect(r.duration).toBeNull(); expect(r.quality).toBeNull();
  });
  it('rejects oversized video rather than analysing partial media', async () => {
    const r = await collectCloudfamEvidence({ stream_url: info.stream_url }, (async () => new Response('x', { status: 200, headers: { 'content-type': 'video/mp4', 'content-length': '12000001' } })) as typeof fetch);
    expect(r.method).toBe('unavailable');
  });
});
