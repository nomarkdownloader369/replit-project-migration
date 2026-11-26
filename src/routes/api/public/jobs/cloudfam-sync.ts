import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';
export const Route = createFileRoute('/api/public/jobs/cloudfam-sync')({
  server: { handlers: { POST: async ({ request }) => {
    const failure = await authenticateCronRequest(request);
    if (failure) return failure;
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { runCloudfamSync } = await import('@/lib/cloudfam-sync.server');
    const { deferToRequest } = await import('@/lib/background.server');
    const work = runCloudfamSync(supabaseAdmin, 'scheduled');
    if (deferToRequest(work)) return Response.json({ accepted: true }, { status: 202 });
    return Response.json(await work);
  } } },
});
