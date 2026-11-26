import type { CloudfamFile } from './cloudfam-contract';
export const isVideoFile = (name: string) => /\.(mp4|m4v|webm|mov|mkv|avi|flv|wmv)$/i.test(name);
export function pendingCloudfamVideo(file: CloudfamFile, thumbnail = '') {
  return { id: `cf-${file.fileCode}`, provider: 'cloudfam', provider_file_code: file.fileCode, provider_file_id: file.id,
    provider_size_bytes: file.fileSizeBytes, provider_uploaded_at: file.uploadedAt, imported_at: new Date().toISOString(),
    title: file.filename, title_ar: '', description: '', category: 'classic', thumbnail,
    embed_url: `https://cloudfam.io/embed/${file.fileCode}`, duration: '', status: 'pending' as const };
}
export const retryDelaySeconds = (attempts: number, providerDelay = 0) => Math.max(providerDelay, Math.min(86400, 60 * 2 ** Math.min(attempts, 10)));
