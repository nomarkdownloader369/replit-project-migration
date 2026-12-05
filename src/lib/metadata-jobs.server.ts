import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { analyzeVideoMetadata, MediaUnavailableError } from './metadata-analysis.server';
import { GeminiRequestError } from './gemini.server';
import { CloudfamApiError } from './cloudfam-api.server';
function checked<T>(r: { data: T; error: unknown }): T { if (r.error) throw new Error('Metadata job storage failed.'); return r.data; }
export async function processMetadataBatch(db: SupabaseClient<Database>, analyze = analyzeVideoMetadata) {
  const token = checked(await db.rpc('metadata_try_lock')); if (!token) return { status: 'paused_or_busy', completed: 0 };
  let completed = 0;
  try {
    // Lost requests have unknown billing outcomes. Never automatically replay them.
    const stale = checked(await db.from('video_metadata_jobs').update({ status:'unknown', error:'Processing was interrupted. Inspect provider usage before an explicit retry.', updated_at:new Date().toISOString() }).eq('status','processing').lt('started_at',new Date(Date.now()-30*60000).toISOString()).select('id'));
    if (stale?.length) { checked(await db.from('video_metadata_state').update({paused:true,pause_reason:'Interrupted AI request: inspect usage before resuming.'}).eq('id',1)); return {status:'unknown',completed}; }
    const started = Date.now();
    for (let i = 0; i < 3 && Date.now()-started < 20000; i++) {
      const state = checked(await db.from('video_metadata_state').select('*').eq('id',1).single());
      if (!state || state.paused || (state.next_allowed_at && Date.parse(state.next_allowed_at)>Date.now())) break;
      const jobs = checked(await db.from('video_metadata_jobs').select('*').eq('status','queued').or(`retry_at.is.null,retry_at.lte.${new Date().toISOString()}`).order('created_at').limit(1));
      const job = jobs?.[0]; if (!job) break;
      const claimed = checked(await db.from('video_metadata_jobs').update({status:'processing', attempts:job.attempts+1, started_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',job.id).eq('status','queued').select('id'));
      if (!claimed?.length) continue;
      let responseReceived = false;
      try {
        const video = checked(await db.from('videos').select('id,status,title,provider_file_code,provider_size_bytes').eq('id',job.video_id).single());
        if (!video || video.status !== 'pending') throw new Error('Only pending videos can be processed.');
        const draft = await analyze(video, job.tags_enabled);
        responseReceived = true;
        const saved = checked(await db.from('video_metadata_jobs').update({status:draft.safety==='blocked'?'blocked':'completed', result:draft,error:draft.safety==='blocked'?'Safety review required; draft cannot be applied.':null,completed_at:new Date().toISOString(),updated_at:new Date().toISOString(),retry_at:null}).eq('id',job.id).eq('status','processing').select('id,result').single());
        const { draftSchema } = await import('./metadata-contract');
        if (!saved || !draftSchema.safeParse(saved.result).success) throw new Error('Draft persistence could not be verified.');
        completed++;
        if (draft.safety==='blocked') { checked(await db.from('video_metadata_state').update({paused:true,pause_reason:'Content safety refusal. New work requires administrator review.'}).eq('id',1)); break; }
      } catch (error) {
        const ai = error instanceof GeminiRequestError ? error : null;
        const cf = error instanceof CloudfamApiError ? error : null;
        const rate = ai?.status === 429 || cf?.rateLimited;
        const denied = ai && [400,401,402,403].includes(ai.status);
        const unknown = responseReceived || ai?.unknownOutcome === true;
        const retry = rate || cf?.retryable;
        const delay = cf?.retryAfterSeconds ?? 3600;
        const message = rate ? 'Provider rate limit; processing deferred.' : denied ? 'Gemini configuration, credit, permission or safety denial. Administrator action required.' : unknown ? 'AI outcome or draft persistence is unknown. Inspect provider usage before retrying.' : error instanceof MediaUnavailableError ? error.message : 'Metadata generation failed before a verified draft was saved. Verify the provider reference and evidence.';
        checked(await db.from('video_metadata_jobs').update({status:unknown?'unknown':denied?'blocked':retry && job.attempts<2?'queued':'failed',error:message,retry_at:retry?new Date(Date.now()+delay*1000).toISOString():null,updated_at:new Date().toISOString()}).eq('id',job.id));
        if (rate || denied || unknown) { checked(await db.from('video_metadata_state').update({paused:Boolean(denied||unknown),pause_reason:message,next_allowed_at:rate?new Date(Date.now()+delay*1000).toISOString():null}).eq('id',1)); break; }
      }
    }
    return { status: 'processed', completed };
  } finally { checked(await db.rpc('metadata_release_lock',{p_token:token})); }
}
