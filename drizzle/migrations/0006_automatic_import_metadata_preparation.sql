ALTER TABLE public.video_metadata_jobs ADD COLUMN IF NOT EXISTS queue_source text NOT NULL DEFAULT 'administrator' CHECK (queue_source IN ('administrator','cloudfam-import'));
CREATE OR REPLACE FUNCTION public.queue_imported_metadata(p_video_id text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE responsible uuid; inserted_count integer;
BEGIN
SELECT user_id INTO responsible FROM public.user_roles WHERE role='admin' ORDER BY user_id LIMIT 1;
IF responsible IS NULL THEN RAISE EXCEPTION 'Metadata preparation requires an administrator'; END IF;
INSERT INTO public.video_metadata_jobs(video_id,requested_by,queue_source)
SELECT id,responsible,'cloudfam-import' FROM public.videos WHERE id=p_video_id AND status='pending' AND provider='cloudfam' AND provider_file_code IS NOT NULL
ON CONFLICT(video_id) DO NOTHING;
GET DIAGNOSTICS inserted_count = ROW_COUNT;
RETURN inserted_count > 0;
END; $$;
REVOKE ALL ON FUNCTION public.queue_imported_metadata(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.queue_imported_metadata(text) TO service_role;
CREATE OR REPLACE FUNCTION public.enqueue_cloudfam_import_metadata() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NEW.provider='cloudfam' AND NEW.status='pending' AND NEW.provider_file_code IS NOT NULL THEN PERFORM public.queue_imported_metadata(NEW.id); END IF; RETURN NEW; END; $$;
REVOKE ALL ON FUNCTION public.enqueue_cloudfam_import_metadata() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cloudfam_import_metadata_preparation AFTER INSERT ON public.videos FOR EACH ROW EXECUTE FUNCTION public.enqueue_cloudfam_import_metadata();