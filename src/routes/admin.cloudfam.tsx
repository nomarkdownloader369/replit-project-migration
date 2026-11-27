import { createFileRoute, Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { RefreshCw, Plug, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getSyncDashboard, syncNow, saveSyncSettings } from '@/lib/cloudfam-sync.functions';
import { checkCloudfamConnection } from '@/lib/cloudfam.functions';
import { toast } from 'sonner';
export const Route = createFileRoute('/admin/cloudfam')({ head: () => ({ meta: [
  { title: 'CloudFam Synchronization — PureXDark' }, { name: 'description', content: 'Private CloudFam import and review synchronization dashboard.' },
  { property: 'og:title', content: 'CloudFam Synchronization — PureXDark' }, { property: 'og:description', content: 'Private CloudFam synchronization history and review queue.' },
  { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' },
] }), component: SyncPanel });
const time = (date: string | null | undefined) => date ? new Date(date).toLocaleString() : '—';
function SyncPanel() {
  const get = useServerFn(getSyncDashboard), sync = useServerFn(syncNow), check = useServerFn(checkCloudfamConnection), save = useServerFn(saveSyncSettings);
  const client = useQueryClient();
  const { data: d, error } = useQuery({ queryKey: ['cloudfam-sync'], queryFn: () => get(), refetchInterval: 15000 });
  const [busy, setBusy] = useState(false), [connection, setConnection] = useState<string>('Not checked'), [hours, setHours] = useState<number | null>(null), [enabled, setEnabled] = useState<boolean | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: ['cloudfam-sync'] });
  const latest = d?.runs[0];
  const interval = hours ?? d?.state?.interval_hours ?? 6;
  const active = enabled ?? d?.state?.enabled ?? true;
  const due = d?.state?.last_run_at ? Date.parse(d.state.last_run_at) + ((d.state.resume_page > 1 || d.state.resume_offset > 0) ? 0 : (d.state.interval_hours * 3600000)) : Date.now();
  const nextHour = new Date(Math.ceil(Math.max(Date.now(), due, d?.state?.next_allowed_at ? Date.parse(d.state.next_allowed_at) : 0) / 3600000) * 3600000).toISOString();
  async function act(action: 'sync' | 'check' | 'save') {
    setBusy(true);
    try {
      if (action === 'check') { const r = await check(); setConnection(`Connected · ${time(r.checkedAt)}`); }
      if (action === 'sync') { const r = await sync(); toast(r.status === 'success' ? `Sync complete: ${r.imported} imported` : `Sync ${r.status}`); window.dispatchEvent(new Event('taboobox-catalog-refresh')); }
      if (action === 'save') { await save({ data: { enabled: active, intervalHours: interval } }); toast.success('Schedule settings saved'); }
      await refresh();
    } catch (e) { const msg = e instanceof Error ? e.message : 'Action failed'; if (action === 'check') setConnection(msg); toast.error(msg); }
    finally { setBusy(false); }
  }
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-2xl font-bold">CloudFam synchronization</h2><div className="flex gap-2"><Button variant="secondary" disabled={busy} onClick={() => void act('check')}><Plug />Check connection</Button><Button disabled={busy} onClick={() => void act('sync')}><RefreshCw className={busy ? 'animate-spin' : ''} />Sync now</Button></div></div>
    {error && <p role="alert" className="text-destructive">{error.message}</p>}
    <p className="text-sm text-muted-foreground">{connection}{latest?.status === 'success' && connection === 'Not checked' ? ' · Last sync connected successfully' : ''}</p>
    <dl className="grid grid-cols-2 gap-5 border-y py-5 lg:grid-cols-4">{[
      ['Last successful cycle', time(d?.state?.last_success_at)], ['Next scheduled check (UTC)', active ? new Date(nextHour).toUTCString() : 'Disabled'],
      ['Provider files', d?.state?.total_files_seen ?? '—'], ['Imported videos', d?.imported ?? '—'], ['New in last run', latest?.new_videos ?? '—'], ['Pending review', d?.pending ?? '—'], ['Unresolved failures', d?.failureCount ?? '—'], ['Resume page', d?.state?.resume_page ?? '—'],
    ].map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-lg font-semibold">{value}</dd></div>)}</dl>
    <div className="flex flex-wrap items-end gap-4"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={active} onChange={e => setEnabled(e.target.checked)} />Scheduled imports</label><label className="text-sm">Interval (hours)<input aria-label="Synchronization interval" type="number" min={1} max={168} value={interval} onChange={e => setHours(Number(e.target.value))} className="ms-2 h-9 w-20 rounded border bg-background px-2" /></label><Button variant="secondary" disabled={busy || interval < 1 || interval > 168} onClick={() => void act('save')}><Save />Save</Button><Button asChild variant="outline"><Link to="/admin/videos">Review videos</Link></Button></div>
    <section><h3 className="mb-3 font-semibold">Synchronization history</h3><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-muted-foreground">{['Started','Source','Status','Pages','Files','New','Existing','Failed'].map(x => <th key={x} className="p-2">{x}</th>)}</tr></thead><tbody>{d?.runs.map(r => <tr key={r.id} className="border-b"><td className="p-2 whitespace-nowrap">{time(r.started_at)}</td><td>{r.trigger}</td><td title={r.error ?? ''}>{r.status}{r.rate_limited ? ' · rate limited' : ''}</td><td>{r.pages_processed}</td><td>{r.files_seen}</td><td>{r.new_videos}</td><td>{r.already_imported}</td><td>{r.failed}</td></tr>)}</tbody></table></div>{!d?.runs.length && <p className="py-3 text-muted-foreground">No synchronization runs yet.</p>}{latest?.error && <p className="mt-2 text-destructive">{latest.error}</p>}</section>
    <section><h3 className="mb-3 font-semibold">Import failures</h3>{d?.failures.map(f => <div key={f.file_code} className="border-b py-3 text-sm"><p className="break-all font-semibold">{f.filename}</p><p>{f.last_error}</p><p className="text-muted-foreground">Attempts: {f.attempts} · Retry: {f.next_retry_at ? time(f.next_retry_at) : 'Requires attention'}</p></div>)}{!d?.failures.length && <p className="text-muted-foreground">No unresolved import failures.</p>}</section>
    <section><h3 className="mb-3 font-semibold">CloudFam folders</h3>{d?.folders.map(f => <div key={f.folder_id} className="flex justify-between border-b py-2 text-sm"><span>{f.name} · #{f.folder_id}</span><span>{f.total_files} files</span></div>)}{!d?.folders.length && <p className="text-muted-foreground">No folders retrieved.</p>}</section>
  </div>;
}
