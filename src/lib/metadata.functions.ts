import { createServerFn } from '@tanstack/react-start';
import { requireCloudfamAdmin } from './cloudfam.functions';
import { queueMetadataInput, draftSchema, metadataFields, editableMetadataSchema } from './metadata-contract';
import { z } from 'zod';
import type { Database } from '@/integrations/supabase/types';
export const getMetadataDashboard = createServerFn({method:'POST'}).middleware([requireCloudfamAdmin]).handler(async ({context}) => {
  const [jobs,state,queued,processing,completed,failed] = await Promise.all([
    context.supabase.from('video_metadata_jobs').select('*').order('updated_at',{ascending:false}).limit(100),
    context.supabase.from('video_metadata_state').select('*').eq('id',1).single(),
    context.supabase.from('video_metadata_jobs').select('id',{count:'exact',head:true}).eq('status','queued'),
    context.supabase.from('video_metadata_jobs').select('id',{count:'exact',head:true}).eq('status','processing'),
    context.supabase.from('video_metadata_jobs').select('id',{count:'exact',head:true}).eq('status','completed'),
    context.supabase.from('video_metadata_jobs').select('id',{count:'exact',head:true}).in('status',['failed','blocked','unknown']),
  ]);
  if ([jobs,state,queued,processing,completed,failed].some(r=>r.error)) throw new Error('Could not load metadata jobs.');
  return {jobs:jobs.data??[],state:state.data,counts:{queued:queued.count??0,processing:processing.count??0,completed:completed.count??0,failed:failed.count??0}};
});
export const queueVideoMetadata = createServerFn({method:'POST'}).middleware([requireCloudfamAdmin]).inputValidator((input:unknown)=>queueMetadataInput.parse(input)).handler(async ({data,context})=>{
  const { enforceRateLimit } = await import('./rate-limit.server'); await enforceRateLimit('metadata-queue', `user:${context.userId}`, 20, 600);
  const {supabaseAdmin:db} = await import('@/integrations/supabase/client.server');
  let queued = 0, skipped = 0;
  for (const id of [...new Set(data.ids)]) {
    const {data:video,error} = await context.supabase.from('videos').select('id,status,provider_file_code').eq('id',id).single();
    if (error || !video || video.status!=='pending' || !video.provider_file_code) { skipped++; continue; }
    const {data:existing,error:readError}=await db.from('video_metadata_jobs').select('id,status').eq('video_id',id).maybeSingle();
    if(readError) throw new Error('Could not check existing jobs.');
    const payload={video_id:id,requested_by:context.userId,queue_source:'administrator',fields:data.fields.filter(f=>data.tagsEnabled||f!=='tags'),tags_enabled:data.tagsEnabled,status:'queued',error:null,retry_at:null,started_at:null,completed_at:null,updated_at:new Date().toISOString()};
    if(existing){
      if(!data.regenerate||existing.status==='processing'||existing.status==='queued'){skipped++;continue;}
      const saved=await db.from('video_metadata_jobs').update(payload).eq('id',existing.id).eq('status',existing.status).select('id');
      if(saved.error) throw new Error('Could not queue regeneration.'); if(saved.data?.length) queued++;else skipped++;
    } else {
      const saved=await db.from('video_metadata_jobs').insert(payload); if(saved.error?.code==='23505'){skipped++;continue;} if(saved.error) throw new Error('Could not queue metadata.'); queued++;
    }
  }
  const {processMetadataBatch}=await import('./metadata-jobs.server'); const {deferToRequest}=await import('./background.server');
  const work=processMetadataBatch(db); if(!deferToRequest(work)) await work;
  return {queued,skipped};
});
export const continueMetadataJobs=createServerFn({method:'POST'}).middleware([requireCloudfamAdmin]).inputValidator((input:unknown)=>z.object({resume:z.boolean().default(false)}).parse(input)).handler(async({data,context})=>{
  const { enforceRateLimit } = await import('./rate-limit.server'); await enforceRateLimit('metadata-continue', `user:${context.userId}`, 30, 600);
  const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');
  if(data.resume){const saved=await db.from('video_metadata_state').update({paused:false,pause_reason:null}).eq('id',1);if(saved.error)throw new Error('Could not resume processing.');}
  const {processMetadataBatch}=await import('./metadata-jobs.server');const {deferToRequest}=await import('./background.server');const work=processMetadataBatch(db);if(!deferToRequest(work))return work;return {status:'accepted',completed:0};
});
export const applyMetadataDraft=createServerFn({method:'POST'}).middleware([requireCloudfamAdmin]).inputValidator((input:unknown)=>z.object({videoId:z.string(),fields:z.array(z.enum(metadataFields)).min(1),confirmed:z.literal(true)}).parse(input)).handler(async({data,context})=>{
  const {data:job,error}=await context.supabase.from('video_metadata_jobs').select('*').eq('video_id',data.videoId).single();
  if(error||!job||job.status!=='completed')throw new Error('A completed draft is required.');
  const draft=draftSchema.parse(job.result);if(draft.safety==='blocked')throw new Error('This draft is blocked by safety review.');
  const {data:video,error:readError}=await context.supabase.from('videos').select('*').eq('id',data.videoId).single();
  if(readError||!video||video.status!=='pending')throw new Error('Only pending videos can receive a draft.');
  const fields=new Set(data.fields.filter(f=>job.fields.includes(f)));
  const patch: Database['public']['Tables']['videos']['Update']={metadata_origin:'gemini-draft'};
  if(fields.has('titleEn'))patch.title=draft.titleEn;
  if(fields.has('titleAr'))patch.title_ar=draft.titleAr;
  if(fields.has('descriptionEn'))patch.description=draft.descriptionEn;
  if(fields.has('descriptionAr'))patch.description_ar=draft.descriptionAr;
  if(fields.has('category'))patch.category=draft.category;
  if(fields.has('additionalCategories'))patch.additional_categories=draft.additionalCategories;
  if(fields.has('tags')&&job.tags_enabled)patch.tags=draft.tags;
  if(fields.has('duration')&&draft.duration)patch.duration=draft.duration;
  if(fields.has('quality')&&draft.quality){patch.quality=draft.quality;patch.quality_source='file-metadata';}
  let query=context.supabase.from('videos').update(patch).eq('id',video.id).eq('status','pending');
  // Optimistic concurrency: a concurrent manual edit wins, rather than being silently replaced.
  query=query.eq('title',video.title).eq('title_ar',video.title_ar).eq('description',video.description).eq('description_ar',video.description_ar).eq('category',video.category).eq('duration',video.duration);
  query=video.quality===null?query.is('quality',null):query.eq('quality',video.quality);
  const saved=await query.select('id,status').single();if(saved.error||!saved.data)throw new Error('The record changed or the draft could not be saved. Review again.');
  return {saved:true,status:saved.data.status};
});

export const saveEditedMetadataDraft = createServerFn({ method: 'POST' }).middleware([requireCloudfamAdmin])
  .inputValidator((input: unknown) => z.object({ videoId: z.string().min(1).max(200), edits: editableMetadataSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { enforceRateLimit } = await import('./rate-limit.server');
    await enforceRateLimit('metadata-draft-edit', `user:${context.userId}`, 30, 600);
    const job = await context.supabase.from('video_metadata_jobs').select('*').eq('video_id', data.videoId).single();
    const video = await context.supabase.from('videos').select('status').eq('id', data.videoId).single();
    if (job.error || !job.data || job.data.status !== 'completed' || video.error || video.data?.status !== 'pending') throw new Error('A completed draft for a pending video is required.');
    const original = draftSchema.parse(job.data.result);
    if (original.safety === 'blocked') throw new Error('A blocked draft cannot be edited.');
    // Measurements, evidence, model, safety state and analysis time cannot be changed by the client.
    const result = draftSchema.parse({ ...original, ...data.edits, tags: job.data.tags_enabled ? data.edits.tags : [] });
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const saved = await db.from('video_metadata_jobs').update({ result, updated_at: new Date().toISOString() }).eq('id', job.data.id).eq('status', 'completed').eq('updated_at', job.data.updated_at).select('id').single();
    if (saved.error || !saved.data) throw new Error('Draft changed; reload before saving edits.');
    return { saved: true };
  });
