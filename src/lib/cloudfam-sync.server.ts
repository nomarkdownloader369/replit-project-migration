import { cloudfamGet, CloudfamApiError } from './cloudfam-api.server';
import { parseCloudfamFilePage, type CloudfamFile } from './cloudfam-contract';
import { isVideoFile, pendingCloudfamVideo, retryDelaySeconds } from './cloudfam-sync-contract';
import { fetchCloudfamThumbnail } from './cloudfam-thumbnail.server';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
const foldersSchema = z.object({ success: z.literal(true), data: z.object({ folders: z.array(z.object({ id: z.number().int().nonnegative(), name: z.string().max(200), parent_id: z.number().int().nullable(), total_files: z.number().int().nonnegative() })) }) });
function checked<T>(r: { data: T; error: unknown }): T { if (r.error) throw new Error('Synchronization storage could not be saved.'); return r.data; }
export async function runCloudfamSync(db: SupabaseClient<Database>, trigger: 'manual' | 'scheduled') {
  const token = checked(await db.rpc('cloudfam_try_lock', { p_ttl_seconds: 180 }));
  if (!token) return { status: 'busy', imported: 0 };
  let runId: string | null = null;
  const counts = { pages_processed: 0, files_seen: 0, new_videos: 0, already_imported: 0, skipped_non_video: 0, failed: 0, retried: 0 };
  let offset = 0;
  let page = 1, complete = false, rateLimited = false, failureMessage: string | null = null;
  const started = Date.now();
  try {
    const state = checked(await db.from('cloudfam_sync_state').select('*').eq('id', 1).single());
    if (!state) throw new Error('Missing synchronization state.');
    if (state.next_allowed_at && Date.parse(state.next_allowed_at) > Date.now()) return { status: 'cooldown', imported: 0 };
    if (trigger === 'scheduled' && (!state.enabled || (state.resume_page === 1 && state.resume_offset === 0 && state.last_run_at && Date.now() - Date.parse(state.last_run_at) < state.interval_hours * 3600000))) return { status: 'not_due', imported: 0 };
    page = state.resume_page;
    offset = state.resume_offset;
    const run = checked(await db.from('cloudfam_sync_runs').insert({ trigger, start_page: page }).select('id').single());
    if (!run) throw new Error('Missing synchronization history.');
    runId = run.id;
    checked(await db.from('cloudfam_sync_state').update({ last_run_at: new Date().toISOString() }).eq('id', 1));
    // Every run replays its unfinished page. Stable IDs make replay safe after process interruption.
    async function importFile(file: CloudfamFile) {
      if (!isVideoFile(file.filename)) { counts.skipped_non_video++; return; }
      const prior = checked(await db.from('cloudfam_import_failures').select('*').eq('file_code', file.fileCode).maybeSingle());
      if (prior && !prior.resolved_at && (!prior.next_retry_at || Date.parse(prior.next_retry_at) > Date.now())) return;
      if (prior && !prior.resolved_at) counts.retried++;
      try {
        const embed = `https://cloudfam.io/embed/${file.fileCode}`;
        const existing = checked(await db.from('videos').select('id').or(`id.eq.cf-${file.fileCode},embed_url.eq.${embed},provider_file_code.eq.${file.fileCode}`).limit(1));
        if (existing?.length) {
          counts.already_imported++;
          const priorVideo = existing[0];
          if (priorVideo) checked(await db.rpc('queue_imported_metadata', { p_video_id: priorVideo.id }));
        }
        else {
          const info = z.object({ success: z.literal(true), data: z.object({ filecode: z.literal(file.fileCode), stream_url: z.string().url(), filename: z.string() }) }).parse(await cloudfamGet(`video/info?file_code=${encodeURIComponent(file.fileCode)}`));
          const stream = new URL(info.data.stream_url);
          if (stream.protocol !== 'https:' || stream.hostname !== 'cloudfam.io') throw new Error('CloudFam returned invalid playback information.');
          const thumbnail = await fetchCloudfamThumbnail(file.fileCode);
          const saved = await db.from('videos').insert({ ...pendingCloudfamVideo(file, thumbnail ?? ''), provider_stream_url: stream.href });
          if (saved.error && saved.error.code !== '23505') throw new Error('Video could not be saved.');
          if (saved.error) counts.already_imported++; else counts.new_videos++;
        }
        if (prior) checked(await db.from('cloudfam_import_failures').update({ resolved_at: new Date().toISOString(), next_retry_at: null }).eq('file_code', file.fileCode));
      } catch (e) {
        counts.failed++;
        const attempts = (prior?.attempts ?? 0) + 1;
        const api = e instanceof CloudfamApiError ? e : null;
        const next = api && !api.retryable ? null : new Date(Date.now() + retryDelaySeconds(attempts, api?.retryAfterSeconds) * 1000).toISOString();
        checked(await db.from('cloudfam_import_failures').upsert({ file_code: file.fileCode, filename: file.filename, attempts, last_error: api?.message ?? 'Video metadata or import failed.', next_retry_at: next, resolved_at: null, updated_at: new Date().toISOString() }));
        if (api?.rateLimited) throw api;
      }
    }
    // Budgeted batches resume on the next callback, without an open browser tab.
    while (Date.now() - started < 15000) {
      const result = parseCloudfamFilePage(await cloudfamGet(`files?limit=20&page=${page}&status=active&sort_by=uploaded_at`), page);
      if (result.page !== page) throw new Error('CloudFam returned the wrong page.');
      checked(await db.from('cloudfam_sync_state').update({ total_files_seen: result.total }).eq('id', 1));
      counts.files_seen += result.files.length;
      let finishedPage = true;
      for (const file of result.files.slice(offset)) {
        if (Date.now() - started >= 15000) { finishedPage = false; break; }
        await importFile(file);
        offset++;
        checked(await db.from('cloudfam_sync_state').update({ resume_offset: offset }).eq('id', 1));
      }
      if (!finishedPage) break;
      counts.pages_processed++;
      complete = page >= result.totalPages;
      page = complete ? 1 : page + 1;
      offset = 0;
      checked(await db.from('cloudfam_sync_state').update({ resume_page: page, resume_offset: 0 }).eq('id', 1));
      if (complete) break;
    }
    if (complete) {
      const folders = foldersSchema.parse(await cloudfamGet('folders'));
      if (folders.data.folders.length) checked(await db.from('cloudfam_folders').upsert(folders.data.folders.map(f => ({ folder_id: f.id, name: f.name, parent_id: f.parent_id, total_files: f.total_files, synced_at: new Date().toISOString() }))));
      const unresolved = await db.from('cloudfam_import_failures').select('file_code', { count: 'exact', head: true }).is('resolved_at', null);
      checked(unresolved);
      if (!unresolved.count) checked(await db.from('cloudfam_sync_state').update({ last_success_at: new Date().toISOString() }).eq('id', 1));
      else failureMessage = 'Discovery completed with unresolved import failures.';
    }
  } catch (e) {
    rateLimited = e instanceof CloudfamApiError && e.rateLimited;
    if (rateLimited && e instanceof CloudfamApiError) checked(await db.from('cloudfam_sync_state').update({ next_allowed_at: new Date(Date.now() + e.retryAfterSeconds * 1000).toISOString() }).eq('id', 1));
    failureMessage = e instanceof CloudfamApiError ? e.message : 'Synchronization failed; the unfinished page will be replayed.';
  } finally {
    try { if (runId) checked(await db.from('cloudfam_sync_runs').update({ ...counts, status: failureMessage ? 'failed' : complete ? 'success' : 'partial', cycle_complete: complete, rate_limited: rateLimited, error: failureMessage, finished_at: new Date().toISOString() }).eq('id', runId));
    } finally { checked(await db.rpc('cloudfam_release_lock', { p_token: token })); }
  }
  return { status: failureMessage ? 'failed' : complete ? 'success' : 'partial', imported: counts.new_videos };
}
