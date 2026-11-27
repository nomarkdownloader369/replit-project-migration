import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { runCloudfamSync } from '@/lib/cloudfam-sync.server';
import { CloudfamApiError } from '@/lib/cloudfam-api.server';
const api = vi.hoisted(() => vi.fn());
vi.mock('@/lib/cloudfam-api.server', async importOriginal => ({ ...await importOriginal<object>(), cloudfamGet: api }));
vi.mock('@/lib/cloudfam-thumbnail.server', () => ({ fetchCloudfamThumbnail: vi.fn().mockResolvedValue(null) }));
type Row = Record<string, unknown>;
function fixtureDb() {
  const tables: Record<string, Row[]> = { videos: [], cloudfam_sync_runs: [], cloudfam_import_failures: [], cloudfam_folders: [], cloudfam_sync_state: [{ id: 1, enabled: true, interval_hours: 6, resume_page: 1, resume_offset: 0 }] };
  let locked = false;
  const db = {
    rpc: async (name: string) => { if (name === 'cloudfam_try_lock') { if (locked) return { data: null, error: null }; locked = true; return { data: 'lock', error: null }; } locked = false; return { data: null, error: null }; },
    from: (table: string) => {
      const rows = tables[table] ?? []; tables[table] = rows;
      let op = 'select', values: Row[] = [], single = false, filters: ((r: Row) => boolean)[] = [], count = false;
      const query = {
        select: (_cols?: string, opts?: { count?: string }) => { count = !!opts?.count; return query; },
        eq: (k: string, v: unknown) => { filters.push(r => r[k] === v); return query; },
        is: (k: string, v: unknown) => { filters.push(r => (r[k] ?? null) === v); return query; },
        or: (s: string) => { const terms = s.split(',').map(t => t.split('.eq.')); filters.push(r => terms.some(([k, v]) => k && r[k] === v)); return query; },
        limit: (_n: number) => query,
        single: () => { single = true; return query; }, maybeSingle: () => { single = true; return query; },
        insert: (v: Row) => { op = 'insert'; values = [v]; return query; },
        upsert: (v: Row | Row[]) => { op = 'upsert'; values = Array.isArray(v) ? v : [v]; return query; },
        update: (v: Row) => { op = 'update'; values = [v]; return query; },
        then: (resolve: (value: unknown) => unknown) => {
          let result = rows.filter(r => filters.every(f => f(r)));
          if (op === 'insert') { result = values.map(v => ({ id: `run-${rows.length}`, ...v })); rows.push(...result); }
          if (op === 'update') { result.forEach(r => Object.assign(r, values[0])); }
          if (op === 'upsert') for (const v of values) { const prior = rows.find(r => r['file_code'] === v['file_code']); if (prior) Object.assign(prior, v); else rows.push(v); }
          return Promise.resolve({ data: single ? result[0] ?? null : result, error: null, count: count ? result.length : null }).then(resolve);
        },
      };
      return query;
    },
  };
  return { db: db as unknown as SupabaseClient<Database>, tables };
}
function row(code: string) { return { id: Number(code.slice(1)), original_filename: `${code}.mp4`, short_url_id: code, status: 'active' }; }
beforeEach(() => { api.mockReset(); });
function provider(pages = 2) {
  api.mockImplementation(async (path: string) => {
    if (path === 'folders') return { success: true, data: { folders: [] } };
    if (path.startsWith('video/info')) { const code = new URLSearchParams(path.split('?')[1]).get('file_code'); return { success: true, data: { filecode: code, filename: `${code}.mp4`, stream_url: `https://cloudfam.io/stream.php?v=${code}` } }; }
    const page = Number(new URLSearchParams(path.split('?')[1]).get('page'));
    return { success: true, data: [row(`v${page}`)], pagination: { page, total_pages: pages, total: pages } };
  });
}
describe('Synchronization runner with simulated provider and storage', () => {
  it('retrieves all pages and creates pending review rows', async () => {
    provider(); const { db, tables } = fixtureDb();
    expect((await runCloudfamSync(db, 'manual')).status).toBe('success');
    expect(tables['videos']?.map(r => r['provider_file_code'])).toEqual(['v1', 'v2']);
    expect(tables['videos']?.map(r => r['status'])).toEqual(['pending', 'pending']);
  });
  it('repeated synchronization never duplicates or overwrites admin edits', async () => {
    provider(); const { db, tables } = fixtureDb(); await runCloudfamSync(db, 'manual');
    const first = tables['videos']?.[0]; if (!first) throw new Error('Missing fixture'); first['title'] = 'Admin title'; first['status'] = 'archived';
    await runCloudfamSync(db, 'manual'); expect(tables['videos']?.length).toBe(2); expect(first['title']).toBe('Admin title'); expect(first['status']).toBe('archived');
  });
  it('scheduled calls honor disabled settings and intervals', async () => {
    provider(); const { db, tables } = fixtureDb(); await runCloudfamSync(db, 'manual');
    expect((await runCloudfamSync(db, 'scheduled')).status).toBe('not_due');
    const state = tables['cloudfam_sync_state']?.[0]; if (!state) throw new Error('Missing fixture'); state['enabled'] = false;
    expect((await runCloudfamSync(db, 'scheduled')).status).toBe('not_due');
  });
  it('rate limits stop the run and save a shared cooldown', async () => {
    const { db, tables } = fixtureDb(); api.mockRejectedValue(new CloudfamApiError('Rate limited', true, 300, true));
    expect((await runCloudfamSync(db, 'manual')).status).toBe('failed');
    expect(tables['cloudfam_sync_runs']?.[0]?.['rate_limited']).toBe(true);
    expect((await runCloudfamSync(db, 'manual')).status).toBe('cooldown');
  });
  it('recovers the interrupted page on a later run', async () => {
    const { db, tables } = fixtureDb(); const state = tables['cloudfam_sync_state']?.[0]; if (!state) throw new Error('Missing fixture'); state['resume_page'] = 2;
    provider(); await runCloudfamSync(db, 'manual'); expect(tables['videos']?.map(r => r['provider_file_code'])).toEqual(['v2']); expect(state['resume_page']).toBe(1);
  });
  it('blocks overlapping runs with an atomic lock', async () => {
    provider(); const { db } = fixtureDb();
    const first = runCloudfamSync(db, 'manual');
    expect((await runCloudfamSync(db, 'scheduled')).status).toBe('busy');
    expect((await first).status).toBe('success');
  });
  it('records recoverable import failures and retries them without publishing', async () => {
    provider(1); const { db, tables } = fixtureDb();
    const normal = api.getMockImplementation();
    api.mockImplementation(async (path: string) => {
      if (path.startsWith('video/info')) throw new CloudfamApiError('Temporary provider failure', true);
      return normal?.(path);
    });
    expect((await runCloudfamSync(db, 'manual')).imported).toBe(0);
    const failure = tables['cloudfam_import_failures']?.[0];
    if (!failure) throw new Error('Missing failure record');
    expect(failure['attempts']).toBe(1);
    failure['next_retry_at'] = '2000-01-01T00:00:00Z';
    provider(1);
    expect((await runCloudfamSync(db, 'manual')).imported).toBe(1);
    expect(tables['videos']?.[0]?.['status']).toBe('pending');
    expect(failure['resolved_at']).toBeTruthy();
  });
});
