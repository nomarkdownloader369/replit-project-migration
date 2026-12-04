import { createServerFn } from '@tanstack/react-start';
import { requireCloudfamAdmin } from './cloudfam.functions';
import { z } from 'zod';
export const getSyncDashboard = createServerFn({ method: 'POST' }).middleware([requireCloudfamAdmin]).handler(async ({ context }) => {
  const db = context.supabase;
  const [state, runs, failures, folders, imported, pending] = await Promise.all([
    db.from('cloudfam_sync_state').select('*').eq('id', 1).maybeSingle(),
    db.from('cloudfam_sync_runs').select('*').order('started_at', { ascending: false }).limit(30),
    db.from('cloudfam_import_failures').select('*', { count: 'exact' }).is('resolved_at', null).order('updated_at', { ascending: false }).limit(100),
    db.from('cloudfam_folders').select('*').order('name').limit(1000),
    db.from('videos').select('id', { count: 'exact', head: true }).eq('provider', 'cloudfam'),
    db.from('videos').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
  ]);
  if ([state, runs, failures, folders, imported, pending].some(r => r.error)) throw new Error('Sync dashboard could not be loaded.');
  return { state: state.data, runs: runs.data ?? [], failures: failures.data ?? [], failureCount: failures.count ?? 0, folders: folders.data ?? [], imported: imported.count ?? 0, pending: pending.count ?? 0 };
});
export const syncNow = createServerFn({ method: 'POST' }).middleware([requireCloudfamAdmin]).handler(async ({ context }) => {
  const { enforceRateLimit } = await import('./rate-limit.server'); await enforceRateLimit('manual-sync', `user:${context.userId}`, 6, 600);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { runCloudfamSync } = await import('./cloudfam-sync.server');
  return runCloudfamSync(supabaseAdmin, 'manual');
});
export const saveSyncSettings = createServerFn({ method: 'POST' }).middleware([requireCloudfamAdmin])
  .inputValidator((input: unknown) => z.object({ enabled: z.boolean(), intervalHours: z.number().int().min(1).max(168) }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error } = await supabaseAdmin.from('cloudfam_sync_state').upsert({ id: 1, enabled: data.enabled, interval_hours: data.intervalHours }, { onConflict: 'id' });
    if (error) throw new Error('Settings could not be saved.');
    return { saved: true };
  });
