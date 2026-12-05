import { fetchTrustedBytes, fetchTrustedImage, MediaAccessError } from './safe-fetch';
import { extractCloudfamThumbnail, extractCloudfamVideoSources } from './cloudfam-thumbnail.server';
import { probeMp4, formatDuration } from './mp4-metadata';
import { qualityFromHeight } from './video-quality';

export const MAX_ANALYSIS_VIDEO_BYTES = 12_000_000;
export const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
export async function collectCloudfamEvidence(info: { stream_url: string; embed_url?: string | undefined }, fetcher: typeof fetch = fetch) {
  const limitations: string[] = [];
  const candidates = [info.stream_url];
  let thumbnail: string | null = null;
  if (info.embed_url) {
    try {
      const page = await fetchTrustedBytes(info.embed_url, 3_000_000, ['text/html'], fetcher);
      const html = new TextDecoder().decode(page.bytes);
      candidates.push(...extractCloudfamVideoSources(html).slice(0, 3));
      thumbnail = extractCloudfamThumbnail(html);
      if (candidates.length === 1 && !thumbnail) limitations.push('Documented player exposes no approved video source or preview image.');
    } catch (error) { limitations.push(error instanceof MediaAccessError ? error.message : 'Player evidence unavailable.'); }
  }
  for (const source of [...new Set(candidates)].slice(0, 4)) {
    try {
      const media = await fetchTrustedBytes(source, MAX_ANALYSIS_VIDEO_BYTES, VIDEO_TYPES, fetcher);
      const measured = media.mime === 'video/mp4' ? await probeMp4(async (start, end) => {
        if (end >= media.bytes.byteLength) return null;
        return media.bytes.slice(start, end + 1).buffer;
      }).catch(() => null) : null;
      return { method: 'video' as const, media, duration: formatDuration(measured?.durationSeconds), quality: qualityFromHeight(measured?.width && measured.height ? Math.min(measured.width, measured.height) : null), limitations };
    } catch (error) { limitations.push(error instanceof MediaAccessError ? error.message : 'Video evidence unavailable.'); }
  }
  const image = thumbnail ? await fetchTrustedImage(thumbnail, fetcher) : null;
  return { method: image ? 'provider-thumbnail' as const : 'unavailable' as const, media: image ? { bytes: image.body, mime: image.type } : null, duration: null, quality: null, limitations };
}