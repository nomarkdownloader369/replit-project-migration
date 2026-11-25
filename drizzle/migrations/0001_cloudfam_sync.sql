ALTER TABLE public.videos DROP CONSTRAINT videos_status_check;
ALTER TABLE public.videos ADD CONSTRAINT videos_status_check CHECK (status IN ('published','pending','rejected','archived'));
ALTER TABLE public.videos ADD COLUMN provider text, ADD COLUMN provider_file_code text, ADD COLUMN provider_file_id bigint, ADD COLUMN provider_size_bytes bigint, ADD COLUMN provider_uploaded_at text, ADD COLUMN imported_at timestamptz;
UPDATE public.videos SET provider = 'cloudfam', provider_file_code = substring(id from 4) WHERE id LIKE 'cf-%' AND provider_file_code IS NULL;
CREATE UNIQUE INDEX videos_provider_file_unique ON public.videos(provider, provider_file_code) WHERE provider_file_code IS NOT NULL;

CREATE TABLE public.cloudfam_sync_state (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT true,
  interval_hours int NOT NULL DEFAULT 6 CHECK (interval_hours BETWEEN 1 AND 168),
  lock_token uuid, lock_expires_at timestamptz,
  resume_page int NOT NULL DEFAULT 1,
  last_run_at timestamptz, last_success_at timestamptz,
  total_files_seen int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.cloudfam_sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trigger text NOT NULL CHECK (trigger IN ('manual','scheduled')),
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','success','partial','failed')),
  started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
  start_page int NOT NULL DEFAULT 1, pages_processed int NOT NULL DEFAULT 0,
  files_seen int NOT NULL DEFAULT 0, new_videos int NOT NULL DEFAULT 0,
  already_imported int NOT NULL DEFAULT 0, skipped_non_video int NOT NULL DEFAULT 0,
  failed int NOT NULL DEFAULT 0, retried int NOT NULL DEFAULT 0,
  rate_limited boolean NOT NULL DEFAULT false, cycle_complete boolean NOT NULL DEFAULT false,
  error text
);
CREATE TABLE public.cloudfam_import_failures (
  file_code text PRIMARY KEY, filename text NOT NULL DEFAULT '',
  attempts int NOT NULL DEFAULT 1, last_error text NOT NULL DEFAULT '',
  next_retry_at timestamptz, resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.cloudfam_folders (
  folder_id bigint PRIMARY KEY, name text NOT NULL, parent_id bigint,
  total_files int, synced_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.cloudfam_sync_state, public.cloudfam_sync_runs, public.cloudfam_import_failures, public.cloudfam_folders TO authenticated;
GRANT ALL ON public.cloudfam_sync_state, public.cloudfam_sync_runs, public.cloudfam_import_failures, public.cloudfam_folders TO service_role;
ALTER TABLE public.cloudfam_sync_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cloudfam_sync_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cloudfam_import_failures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cloudfam_folders ENABLE ROW LEVEL SECURITY;
CREATE POLICY cf_state_admin_read ON public.cloudfam_sync_state FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY cf_runs_admin_read ON public.cloudfam_sync_runs FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY cf_fail_admin_read ON public.cloudfam_import_failures FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY cf_folders_admin_read ON public.cloudfam_folders FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.cloudfam_try_lock(p_ttl_seconds int) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t uuid;
BEGIN
  INSERT INTO cloudfam_sync_state(id) VALUES (1) ON CONFLICT DO NOTHING;
  UPDATE cloudfam_sync_state SET lock_token = gen_random_uuid(), lock_expires_at = now() + make_interval(secs => p_ttl_seconds), updated_at = now()
   WHERE id = 1 AND (lock_expires_at IS NULL OR lock_expires_at < now()) RETURNING lock_token INTO t;
  RETURN t;
END $$;
CREATE OR REPLACE FUNCTION public.cloudfam_release_lock(p_token uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE cloudfam_sync_state SET lock_token = NULL, lock_expires_at = NULL, updated_at = now() WHERE id = 1 AND lock_token = p_token;
$$;
REVOKE ALL ON FUNCTION public.cloudfam_try_lock(int), public.cloudfam_release_lock(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cloudfam_try_lock(int), public.cloudfam_release_lock(uuid) TO service_role;