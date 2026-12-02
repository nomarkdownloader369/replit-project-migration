/** One scheduler at a time: database ownership decides whether Lovable or Cloudflare dispatches. */
export async function runScheduledJobs(caller: 'lovable' | 'cloudflare') {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin.from('cloudfam_sync_state').select('scheduler_owner').eq('id', 1).single();
  if (error || !data) throw new Error('Scheduler ownership could not be read.');
  if (data.scheduler_owner !== caller) return { status: 'inactive_scheduler', owner: data.scheduler_owner };
  const { runCloudfamSync } = await import('./cloudfam-sync.server');
  const { processMetadataBatch } = await import('./metadata-jobs.server');
  const sync = await runCloudfamSync(supabaseAdmin, 'scheduled');
  const metadata = await processMetadataBatch(supabaseAdmin);
  return { ...sync, metadata };
}
