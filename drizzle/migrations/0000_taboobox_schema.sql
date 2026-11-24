create type public.app_role as enum ('admin', 'user');
create table public.user_roles (
 id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade not null, role public.app_role not null, unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "Users read own roles" on public.user_roles for select to authenticated using (auth.uid() = user_id);
create or replace function public.has_role(_user_id uuid, _role public.app_role) returns boolean language sql stable security definer set search_path = public as $$ select exists(select 1 from public.user_roles where user_id = _user_id and role = _role) $$;
create or replace function public.handle_new_user_role() returns trigger language plpgsql security definer set search_path = public as $$ begin
 insert into public.user_roles(user_id, role) values(new.id, 'user') on conflict do nothing;
 if new.email_confirmed_at is not null and lower(new.email) = 'nomarkdownloader@gmail.com' then insert into public.user_roles(user_id, role) values(new.id, 'admin') on conflict do nothing; end if;
 return new; end; $$;
create trigger on_auth_user_created_role after insert or update of email_confirmed_at on auth.users for each row execute function public.handle_new_user_role();
create table public.videos (
 id text primary key, title text not null, title_ar text not null default '', description text not null default '', category text not null default 'classic', thumbnail text not null default '', embed_url text not null, views integer not null default 0, likes integer not null default 0, duration text not null default '0:00', status text not null default 'published' check(status in ('published','pending')), quality text, quality_source text not null default 'unknown', created_at timestamptz not null default now()
);
grant select on public.videos to anon;
grant select,insert,update,delete on public.videos to authenticated;
grant all on public.videos to service_role;
alter table public.videos enable row level security;
create policy "Public reads published" on public.videos for select to anon using(status='published');
create policy "Members read published or admin pending" on public.videos for select to authenticated using(status='published' or public.has_role(auth.uid(),'admin'));
create policy "Admins insert" on public.videos for insert to authenticated with check(public.has_role(auth.uid(),'admin'));
create policy "Admins update" on public.videos for update to authenticated using(public.has_role(auth.uid(),'admin')) with check(public.has_role(auth.uid(),'admin'));
create policy "Admins delete" on public.videos for delete to authenticated using(public.has_role(auth.uid(),'admin'));
create index videos_created_at_idx on public.videos(created_at desc);
create table public.migration_identities (original_user_id text primary key, email text not null unique, auth_user_id uuid unique, profile jsonb not null default '{}', claimed_at timestamptz);
grant all on public.migration_identities to service_role;
alter table public.migration_identities enable row level security;
create or replace function public.claim_migrated_identity() returns trigger language plpgsql security definer set search_path = public as $$ begin
 if new.email_confirmed_at is not null then update public.migration_identities set auth_user_id=new.id, claimed_at=now() where lower(email)=lower(new.email) and (auth_user_id is null or auth_user_id=new.id); end if;
 return new; end; $$;
create trigger on_verified_migration_identity after insert or update of email_confirmed_at on auth.users for each row execute function public.claim_migrated_identity();
CREATE TABLE public.assistant_threads (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, title text NOT NULL DEFAULT 'New chat', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.assistant_threads TO authenticated;
GRANT ALL ON public.assistant_threads TO service_role;
ALTER TABLE public.assistant_threads ENABLE ROW LEVEL SECURITY;
CREATE POLICY assistant_threads_owner ON public.assistant_threads FOR ALL TO authenticated USING (user_id = auth.uid() AND public.has_role(auth.uid(), 'admin')) WITH CHECK (user_id = auth.uid() AND public.has_role(auth.uid(), 'admin'));
CREATE TABLE public.assistant_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), thread_id uuid NOT NULL REFERENCES public.assistant_threads(id) ON DELETE CASCADE, role text NOT NULL CHECK (role IN ('user','assistant')), parts jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT ON public.assistant_messages TO authenticated;
GRANT ALL ON public.assistant_messages TO service_role;
ALTER TABLE public.assistant_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY assistant_messages_read ON public.assistant_messages FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin') AND EXISTS (SELECT 1 FROM public.assistant_threads t WHERE t.id = thread_id AND t.user_id = auth.uid()));
CREATE POLICY assistant_messages_insert ON public.assistant_messages FOR INSERT TO authenticated WITH CHECK (role = 'user' AND public.has_role(auth.uid(), 'admin') AND EXISTS (SELECT 1 FROM public.assistant_threads t WHERE t.id = thread_id AND t.user_id = auth.uid()));
CREATE TABLE public.assistant_activity (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, thread_id uuid REFERENCES public.assistant_threads(id) ON DELETE SET NULL, action text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.assistant_activity TO authenticated;
GRANT ALL ON public.assistant_activity TO service_role;
ALTER TABLE public.assistant_activity ENABLE ROW LEVEL SECURITY;
CREATE POLICY assistant_activity_read ON public.assistant_activity FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.has_role(auth.uid(), 'admin'));
CREATE INDEX assistant_messages_thread_time ON public.assistant_messages(thread_id, created_at);
CREATE INDEX assistant_threads_owner_time ON public.assistant_threads(user_id, updated_at DESC);
CREATE FUNCTION public.assistant_message_saved() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN UPDATE public.assistant_threads SET title = CASE WHEN title = 'New chat' THEN left(NEW.parts->0->>'text', 70) ELSE title END, updated_at = now() WHERE id = NEW.thread_id; RETURN NEW; END $$;
CREATE TRIGGER assistant_message_saved AFTER INSERT ON public.assistant_messages FOR EACH ROW EXECUTE FUNCTION public.assistant_message_saved();
CREATE FUNCTION public.assistant_clear_conversation(p_thread_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN IF NOT public.has_role(auth.uid(), 'admin') OR NOT EXISTS (SELECT 1 FROM public.assistant_threads WHERE id = p_thread_id AND user_id = auth.uid()) THEN RAISE EXCEPTION 'Forbidden'; END IF; DELETE FROM public.assistant_messages WHERE thread_id = p_thread_id; UPDATE public.assistant_threads SET title = 'New chat', updated_at = now() WHERE id = p_thread_id; INSERT INTO public.assistant_activity(user_id,thread_id,action) VALUES (auth.uid(),p_thread_id,'conversation_cleared'); END $$;
REVOKE ALL ON FUNCTION public.assistant_clear_conversation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assistant_clear_conversation(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.assistant_message_saved() FROM PUBLIC, anon, authenticated;
CREATE TABLE public.video_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), video_id text NOT NULL, video_title text NOT NULL, video_url text NOT NULL, thumbnail text NOT NULL DEFAULT '', reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 2000), sender_hash text NOT NULL, status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','reviewed','dismissed')), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(video_id,sender_hash));
GRANT SELECT, UPDATE ON public.video_reports TO authenticated;
GRANT ALL ON public.video_reports TO service_role;
ALTER TABLE public.video_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY reports_admin_read ON public.video_reports FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY reports_admin_update ON public.video_reports FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TABLE public.contact_conversations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sender_hash text NOT NULL, user_id uuid, sender_name text NOT NULL CHECK (length(trim(sender_name)) BETWEEN 1 AND 80), subject text NOT NULL CHECK (length(trim(subject)) BETWEEN 1 AND 160), kind text NOT NULL CHECK (kind IN ('question','part','series','suggestion')), video_id text, video_title text, video_url text, thumbnail text NOT NULL DEFAULT '', admin_unread integer NOT NULL DEFAULT 1, sender_unread integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.contact_conversations TO authenticated;
GRANT ALL ON public.contact_conversations TO service_role;
ALTER TABLE public.contact_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY contact_admin_read ON public.contact_conversations FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE TABLE public.contact_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid NOT NULL REFERENCES public.contact_conversations(id) ON DELETE CASCADE, role text NOT NULL CHECK (role IN ('sender','admin')), text text NOT NULL CHECK (length(trim(text)) BETWEEN 1 AND 4000), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT ON public.contact_messages TO authenticated;
GRANT ALL ON public.contact_messages TO service_role;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY messages_admin_read ON public.contact_messages FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY messages_admin_reply ON public.contact_messages FOR INSERT TO authenticated WITH CHECK (role = 'admin' AND public.has_role(auth.uid(),'admin'));
CREATE UNIQUE INDEX contact_message_duplicates ON public.contact_messages(conversation_id,role,md5(text));
CREATE UNIQUE INDEX contact_conversation_duplicates ON public.contact_conversations(sender_hash,md5(subject),kind,coalesce(video_id,''));
CREATE TABLE public.support_activity (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid, action text NOT NULL, target_id text NOT NULL, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.support_activity TO authenticated;
GRANT ALL ON public.support_activity TO service_role;
ALTER TABLE public.support_activity ENABLE ROW LEVEL SECURITY;
CREATE POLICY support_activity_admin_read ON public.support_activity FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE FUNCTION public.support_message_saved() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN
UPDATE public.contact_conversations SET updated_at=now(), admin_unread=CASE WHEN NEW.role='sender' THEN admin_unread+1 ELSE admin_unread END, sender_unread=CASE WHEN NEW.role='admin' THEN sender_unread+1 ELSE sender_unread END WHERE id=NEW.conversation_id;
IF NEW.role='admin' THEN INSERT INTO public.support_activity(actor_id,action,target_id) VALUES(auth.uid(),'admin_reply',NEW.conversation_id::text); END IF;
RETURN NEW; END $$;
CREATE TRIGGER support_message_saved AFTER INSERT ON public.contact_messages FOR EACH ROW EXECUTE FUNCTION public.support_message_saved();
CREATE FUNCTION public.support_video_deleted() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN INSERT INTO public.support_activity(actor_id,action,target_id,details) VALUES(auth.uid(),'video_deleted',OLD.id,jsonb_build_object('title',OLD.title)); RETURN OLD; END $$;
CREATE TRIGGER support_video_deleted AFTER DELETE ON public.videos FOR EACH ROW EXECUTE FUNCTION public.support_video_deleted();
CREATE FUNCTION public.support_report_action(p_id uuid,p_action text,p_confirmed boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE r public.video_reports; BEGIN
IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Forbidden'; END IF;
SELECT * INTO r FROM public.video_reports WHERE id=p_id FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Report unavailable'; END IF;
IF p_action='delete' THEN IF NOT p_confirmed THEN RAISE EXCEPTION 'Confirmation required'; END IF; DELETE FROM public.videos WHERE id=r.video_id; UPDATE public.video_reports SET status='reviewed' WHERE id=p_id;
ELSIF p_action IN ('reviewed','dismissed') THEN UPDATE public.video_reports SET status=p_action WHERE id=p_id; ELSE RAISE EXCEPTION 'Invalid action'; END IF;
INSERT INTO public.support_activity(actor_id,action,target_id,details) VALUES(auth.uid(),'report_'||p_action,p_id::text,jsonb_build_object('video_id',r.video_id));
END $$;
REVOKE ALL ON FUNCTION public.support_report_action(uuid,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.support_report_action(uuid,text,boolean) TO authenticated;
CREATE FUNCTION public.support_admin_read(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Forbidden'; END IF; UPDATE public.contact_conversations SET admin_unread=0 WHERE id=p_id; END $$;
REVOKE ALL ON FUNCTION public.support_admin_read(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.support_admin_read(uuid) TO authenticated;
CREATE FUNCTION public.support_create_contact(p_hash text,p_name text,p_subject text,p_kind text,p_text text,p_user uuid DEFAULT NULL,p_video_id text DEFAULT NULL,p_video_title text DEFAULT NULL,p_video_url text DEFAULT NULL,p_thumbnail text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE cid uuid; BEGIN IF p_hash !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid reference'; END IF; INSERT INTO public.contact_conversations(sender_hash,user_id,sender_name,subject,kind,video_id,video_title,video_url,thumbnail,admin_unread) VALUES(p_hash,p_user,p_name,p_subject,p_kind,p_video_id,p_video_title,p_video_url,p_thumbnail,0) RETURNING id INTO cid; INSERT INTO public.contact_messages(conversation_id,role,text) VALUES(cid,'sender',p_text); RETURN cid; END $$;
REVOKE ALL ON FUNCTION public.support_create_contact(text,text,text,text,text,uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.support_create_contact(text,text,text,text,text,uuid,text,text,text,text) TO service_role;
REVOKE UPDATE ON public.video_reports FROM authenticated;
ALTER TABLE public.contact_conversations ADD COLUMN last_message text NOT NULL DEFAULT '';
CREATE OR REPLACE FUNCTION public.support_message_saved() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN
UPDATE public.contact_conversations SET last_message=NEW.text,updated_at=now(), admin_unread=CASE WHEN NEW.role='sender' THEN admin_unread+1 ELSE admin_unread END, sender_unread=CASE WHEN NEW.role='admin' THEN sender_unread+1 ELSE sender_unread END WHERE id=NEW.conversation_id;
IF NEW.role='admin' THEN INSERT INTO public.support_activity(actor_id,action,target_id) VALUES(auth.uid(),'admin_reply',NEW.conversation_id::text); END IF;
RETURN NEW; END $$;
REVOKE ALL ON public.video_reports,public.contact_conversations,public.contact_messages,public.support_activity FROM anon;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.videos FROM anon;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.contact_conversations,public.support_activity FROM authenticated;
REVOKE UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.contact_messages FROM authenticated;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.video_reports FROM authenticated;
CREATE TABLE public.assistant_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, thread_id uuid REFERENCES public.assistant_threads(id) ON DELETE SET NULL,
 title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 500), command text NOT NULL CHECK (length(trim(command)) BETWEEN 1 AND 20000),
 kind text NOT NULL CHECK (kind IN ('plan','catalog_audit')), status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','completed','failed')),
 execution_mode text NOT NULL DEFAULT 'planned' CHECK (execution_mode IN ('planned','real','simulated')), logs jsonb NOT NULL DEFAULT '[]', error text,
 created_at timestamptz NOT NULL DEFAULT now(), started_at timestamptz, finished_at timestamptz,
 CHECK (execution_mode <> 'planned' OR status = 'pending')
);
GRANT SELECT ON public.assistant_tasks TO authenticated;
GRANT ALL ON public.assistant_tasks TO service_role;
ALTER TABLE public.assistant_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY assistant_tasks_owner ON public.assistant_tasks FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.has_role(auth.uid(), 'admin'));
CREATE INDEX assistant_tasks_owner_time ON public.assistant_tasks(user_id,created_at DESC);
CREATE TABLE public.assistant_automations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
 command text NOT NULL CHECK (length(trim(command)) BETWEEN 1 AND 20000), scheduled_at timestamptz NOT NULL,
 recurrence text NOT NULL DEFAULT 'once' CHECK (recurrence IN ('once','daily','weekly')), enabled boolean NOT NULL DEFAULT false CHECK (enabled = false),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.assistant_automations TO authenticated;
GRANT ALL ON public.assistant_automations TO service_role;
ALTER TABLE public.assistant_automations ENABLE ROW LEVEL SECURITY;
CREATE POLICY assistant_automations_owner ON public.assistant_automations FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.has_role(auth.uid(), 'admin'));
CREATE FUNCTION public.assistant_manage_thread(p_id uuid,p_action text,p_title text DEFAULT '',p_confirmed boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF p_confirmed IS DISTINCT FROM true OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Confirmation and administrator access required'; END IF;
 PERFORM 1 FROM public.assistant_threads WHERE id=p_id AND user_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Conversation unavailable'; END IF;
 IF p_action='rename' THEN
  IF length(trim(p_title)) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Invalid title'; END IF;
  UPDATE public.assistant_threads SET title=trim(p_title),updated_at=now() WHERE id=p_id;
  INSERT INTO public.assistant_activity(user_id,thread_id,action) VALUES(auth.uid(),p_id,'conversation_renamed');
 ELSIF p_action='delete' THEN
  INSERT INTO public.assistant_activity(user_id,thread_id,action) VALUES(auth.uid(),p_id,'conversation_deleted');
  DELETE FROM public.assistant_threads WHERE id=p_id AND user_id=auth.uid();
 ELSE RAISE EXCEPTION 'Invalid action'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.assistant_manage_thread(uuid,text,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.assistant_manage_thread(uuid,text,text,boolean) TO authenticated;
CREATE FUNCTION public.assistant_create_task(p_id uuid,p_command text,p_kind text,p_confirmed boolean,p_thread_id uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE total_count bigint; published_count bigint; pending_count bigint; task_owner uuid;
BEGIN
 IF p_confirmed IS DISTINCT FROM true OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Confirmation and administrator access required'; END IF;
 IF length(trim(p_command)) NOT BETWEEN 1 AND 20000 OR p_kind NOT IN ('plan','catalog_audit') THEN RAISE EXCEPTION 'Invalid task'; END IF;
 IF p_thread_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.assistant_threads WHERE id=p_thread_id AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Conversation unavailable'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 SELECT user_id INTO task_owner FROM public.assistant_tasks WHERE id=p_id;
 IF FOUND THEN IF task_owner <> auth.uid() THEN RAISE EXCEPTION 'Forbidden'; END IF; RETURN p_id; END IF;
 INSERT INTO public.assistant_tasks(id,user_id,thread_id,title,command,kind,execution_mode,status,started_at,logs)
 VALUES(p_id,auth.uid(),p_thread_id,left(trim(p_command),500),trim(p_command),p_kind,CASE WHEN p_kind='plan' THEN 'planned' ELSE 'real' END,CASE WHEN p_kind='plan' THEN 'pending' ELSE 'running' END,CASE WHEN p_kind='catalog_audit' THEN now() ELSE NULL END,
 jsonb_build_array(jsonb_build_object('at',now(),'event',CASE WHEN p_kind='plan' THEN 'Plan saved. No executor; not queued for automatic execution.' ELSE 'Administrator confirmed read-only catalog audit.' END)));
 IF p_kind='catalog_audit' THEN
  BEGIN
   SELECT count(*),count(*) FILTER(WHERE status='published'),count(*) FILTER(WHERE status='pending') INTO total_count,published_count,pending_count FROM public.videos;
   UPDATE public.assistant_tasks SET status='completed',finished_at=now(),logs=logs || jsonb_build_array(jsonb_build_object('at',now(),'event','Catalog read completed','total',total_count,'published',published_count,'pending',pending_count)) WHERE id=p_id;
  EXCEPTION WHEN OTHERS THEN
   UPDATE public.assistant_tasks SET status='failed',finished_at=now(),error='Catalog audit failed',logs=logs || jsonb_build_array(jsonb_build_object('at',now(),'event','Catalog audit failed')) WHERE id=p_id;
  END;
 END IF;
 INSERT INTO public.assistant_activity(user_id,thread_id,action) VALUES(auth.uid(),p_thread_id,CASE WHEN p_kind='plan' THEN 'task_plan_saved' ELSE 'catalog_audit_executed' END);
 RETURN p_id;
END $$;
REVOKE ALL ON FUNCTION public.assistant_create_task(uuid,text,text,boolean,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.assistant_create_task(uuid,text,text,boolean,uuid) TO authenticated;
CREATE FUNCTION public.assistant_save_automation(p_id uuid,p_name text,p_command text,p_scheduled_at timestamptz,p_recurrence text,p_enabled boolean,p_confirmed boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF p_confirmed IS DISTINCT FROM true OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Confirmation and administrator access required'; END IF;
 IF p_enabled IS DISTINCT FROM false THEN RAISE EXCEPTION 'Scheduler not connected. Activation refused.'; END IF;
 IF length(trim(p_name)) NOT BETWEEN 1 AND 120 OR length(trim(p_command)) NOT BETWEEN 1 AND 20000 OR p_scheduled_at IS NULL OR p_recurrence NOT IN ('once','daily','weekly') THEN RAISE EXCEPTION 'Invalid schedule'; END IF;
 INSERT INTO public.assistant_automations(id,user_id,name,command,scheduled_at,recurrence,enabled) VALUES(p_id,auth.uid(),trim(p_name),trim(p_command),p_scheduled_at,p_recurrence,false)
 ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,command=EXCLUDED.command,scheduled_at=EXCLUDED.scheduled_at,recurrence=EXCLUDED.recurrence,enabled=false,updated_at=now() WHERE assistant_automations.user_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Forbidden'; END IF;
 INSERT INTO public.assistant_activity(user_id,action) VALUES(auth.uid(),'automation_draft_saved');
 RETURN p_id;
END $$;
REVOKE ALL ON FUNCTION public.assistant_save_automation(uuid,text,text,timestamptz,text,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.assistant_save_automation(uuid,text,text,timestamptz,text,boolean,boolean) TO authenticated;
CREATE FUNCTION public.assistant_delete_automation(p_id uuid,p_confirmed boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF p_confirmed IS DISTINCT FROM true OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Confirmation and administrator access required'; END IF;
 DELETE FROM public.assistant_automations WHERE id=p_id AND user_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Schedule unavailable'; END IF;
 INSERT INTO public.assistant_activity(user_id,action) VALUES(auth.uid(),'automation_draft_deleted');
END $$;
REVOKE ALL ON FUNCTION public.assistant_delete_automation(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.assistant_delete_automation(uuid,boolean) TO authenticated;