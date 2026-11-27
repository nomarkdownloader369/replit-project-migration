ALTER TABLE public.cloudfam_sync_state ADD COLUMN resume_offset int NOT NULL DEFAULT 0, ADD COLUMN next_allowed_at timestamptz;
ALTER TABLE public.videos ADD COLUMN provider_stream_url text;