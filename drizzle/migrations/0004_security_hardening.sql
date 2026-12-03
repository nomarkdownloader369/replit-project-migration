CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ select exists(select 1 from public.user_roles where user_id = _user_id and role = _role)
  and (_user_id = auth.uid() or coalesce(auth.jwt()->>'role','') = 'service_role' or session_user in ('postgres','supabase_admin')) $$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.handle_new_user_role() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.claim_migrated_identity() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.support_message_saved() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.support_video_deleted() FROM public, anon, authenticated;

CREATE TABLE public.request_limits (
  bucket text NOT NULL,
  subject text NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, subject, window_start)
);
GRANT ALL ON public.request_limits TO service_role;
ALTER TABLE public.request_limits ENABLE ROW LEVEL SECURITY;
CREATE INDEX request_limits_window_idx ON public.request_limits (window_start);

CREATE OR REPLACE FUNCTION public.consume_rate_limit(p_bucket text, p_subject text, p_limit integer, p_window_seconds integer)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ DECLARE w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds); n integer;
BEGIN
  IF length(p_bucket) NOT BETWEEN 1 AND 60 OR length(p_subject) NOT BETWEEN 1 AND 128 OR p_limit < 1 OR p_window_seconds NOT BETWEEN 1 AND 86400 THEN RAISE EXCEPTION 'Invalid limit'; END IF;
  INSERT INTO public.request_limits(bucket, subject, window_start, hits) VALUES (p_bucket, p_subject, w, 1)
  ON CONFLICT (bucket, subject, window_start) DO UPDATE SET hits = request_limits.hits + 1 RETURNING hits INTO n;
  IF random() < 0.01 THEN DELETE FROM public.request_limits WHERE window_start < now() - interval '2 days'; END IF;
  RETURN n <= p_limit;
END $$;
REVOKE EXECUTE ON FUNCTION public.consume_rate_limit(text, text, integer, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, text, integer, integer) TO service_role;