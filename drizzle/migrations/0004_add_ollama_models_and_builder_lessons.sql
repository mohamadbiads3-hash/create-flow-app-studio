CREATE TABLE public.builder_model_settings (
  user_id uuid PRIMARY KEY,
  provider text NOT NULL DEFAULT 'cloud',
  model_id text NOT NULL DEFAULT 'google/gemini-3.8-flash',
  ollama_url text NOT NULL DEFAULT 'http://127.0.0.1:11434',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT builder_model_provider CHECK (provider IN ('cloud','ollama')),
  CONSTRAINT builder_model_id_valid CHECK (length(trim(model_id)) BETWEEN 1 AND 200),
  CONSTRAINT builder_ollama_url_valid CHECK (length(ollama_url) <= 500)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.builder_model_settings TO authenticated;
GRANT ALL ON public.builder_model_settings TO service_role;
ALTER TABLE public.builder_model_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage their own model settings" ON public.builder_model_settings FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.builder_lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  error_signature text NOT NULL,
  lesson text NOT NULL,
  occurrences integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT builder_lesson_error_valid CHECK (length(trim(error_signature)) BETWEEN 3 AND 2000),
  CONSTRAINT builder_lesson_text_valid CHECK (length(trim(lesson)) BETWEEN 3 AND 4000),
  CONSTRAINT builder_lesson_occurrences_valid CHECK (occurrences BETWEEN 1 AND 1000)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.builder_lessons TO authenticated;
GRANT ALL ON public.builder_lessons TO service_role;
ALTER TABLE public.builder_lessons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Project owners manage lessons" ON public.builder_lessons FOR ALL TO authenticated USING (public.owns_project(project_id)) WITH CHECK (public.owns_project(project_id));
CREATE UNIQUE INDEX builder_lessons_project_error ON public.builder_lessons(project_id, error_signature);

ALTER TABLE public.builder_jobs ADD COLUMN model_provider text NOT NULL DEFAULT 'cloud';
ALTER TABLE public.builder_jobs ADD COLUMN model_id text NOT NULL DEFAULT 'google/gemini-3.8-flash';
ALTER TABLE public.builder_jobs ADD CONSTRAINT builder_job_model_provider CHECK (model_provider IN ('cloud','ollama'));

CREATE OR REPLACE FUNCTION public.builder_job_action(_project_id uuid, _action text, _job_id uuid DEFAULT NULL, _prompt text DEFAULT '', _runtime_errors jsonb DEFAULT '[]') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE jid uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.owns_project(_project_id) THEN RAISE EXCEPTION 'Project access denied'; END IF;
 IF _action='plan' THEN
  IF length(trim(_prompt))=0 OR length(_prompt)>8000 THEN RAISE EXCEPTION 'Invalid request'; END IF;
  INSERT INTO public.builder_jobs(project_id,user_id,prompt,runtime_errors,model_provider,model_id)
  VALUES(
    _project_id,auth.uid(),trim(_prompt),_runtime_errors,
    COALESCE((SELECT provider FROM public.builder_model_settings WHERE user_id=auth.uid()),'cloud'),
    COALESCE((SELECT model_id FROM public.builder_model_settings WHERE user_id=auth.uid()),'google/gemini-3.8-flash')
  ) RETURNING id INTO jid;
 ELSIF _action='approve' THEN
  UPDATE public.builder_jobs SET status='queued',approved_at=now(),updated_at=now() WHERE id=_job_id AND project_id=_project_id AND user_id=auth.uid() AND status='awaiting_approval' AND length(trim(plan))>0 RETURNING id INTO jid;
 ELSIF _action='cancel' THEN
  UPDATE public.builder_jobs SET status='cancelled',lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=_job_id AND project_id=_project_id AND user_id=auth.uid() AND status IN ('planning','awaiting_approval','queued','running','paused') RETURNING id INTO jid;
 ELSIF _action='retry' THEN
  UPDATE public.builder_jobs SET status=CASE WHEN approved_at IS NULL THEN 'planning' ELSE 'queued' END,error=NULL,attempts=0,lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=_job_id AND project_id=_project_id AND user_id=auth.uid() AND status IN ('failed','paused') RETURNING id INTO jid;
 END IF;
 IF jid IS NULL THEN RAISE EXCEPTION 'This action is not available'; END IF;
 RETURN jid;
END $$;
REVOKE ALL ON FUNCTION public.builder_job_action(uuid,text,uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.builder_job_action(uuid,text,uuid,text,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_builder_job(_job_id uuid DEFAULT NULL) RETURNS SETOF public.builder_jobs LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.builder_queue_state WHERE paused) THEN RETURN; END IF;
 UPDATE public.builder_jobs SET status='failed',error='The work limit was reached. Files and progress are saved.',lease_token=NULL,lease_until=NULL WHERE model_provider='cloud' AND attempts>=12 AND status IN ('queued','running','planning') AND (lease_until IS NULL OR lease_until<now());
 RETURN QUERY WITH candidate AS (SELECT id FROM public.builder_jobs WHERE model_provider='cloud' AND (_job_id IS NULL OR id=_job_id) AND (status IN ('planning','queued') OR (status='running' AND lease_until<now())) AND (lease_until IS NULL OR lease_until<now()) AND attempts<12 ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1) UPDATE public.builder_jobs j SET lease_token=gen_random_uuid(),lease_until=now()+interval '5 minutes',status=CASE WHEN approved_at IS NULL THEN 'planning' ELSE 'running' END,attempts=attempts+1,updated_at=now() FROM candidate c WHERE j.id=c.id RETURNING j.*;
END $$;
REVOKE ALL ON FUNCTION public.claim_builder_job(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_builder_job(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.local_builder_job_action(
  _job_id uuid,
  _action text,
  _lease_token uuid DEFAULT NULL,
  _plan text DEFAULT NULL,
  _partial_text text DEFAULT NULL,
  _progress jsonb DEFAULT NULL,
  _error text DEFAULT NULL,
  _complete boolean DEFAULT NULL
) RETURNS SETOF public.builder_jobs LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE j public.builder_jobs;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 SELECT * INTO j FROM public.builder_jobs WHERE id=_job_id AND user_id=auth.uid() AND model_provider='ollama' AND public.owns_project(project_id);
 IF NOT FOUND THEN RAISE EXCEPTION 'Local job not found'; END IF;
 IF _action='claim' THEN
  IF NOT (j.status IN ('planning','queued') OR (j.status='running' AND j.lease_until<now())) THEN RAISE EXCEPTION 'Local job is not ready to claim'; END IF;
  IF j.attempts>=12 THEN RAISE EXCEPTION 'Work limit reached; use retry to start a fresh pass'; END IF;
  UPDATE public.builder_jobs SET status=CASE WHEN approved_at IS NULL THEN 'planning' ELSE 'running' END,attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '90 seconds',error=NULL,updated_at=now() WHERE id=_job_id;
 ELSIF _action IN ('heartbeat','progress','save_plan','complete','fail','pause') THEN
  IF j.lease_token IS NULL OR j.lease_token IS DISTINCT FROM _lease_token OR j.status NOT IN ('planning','running') THEN RAISE EXCEPTION 'Local job lease is no longer active'; END IF;
  IF _action='heartbeat' THEN
   UPDATE public.builder_jobs SET lease_until=now()+interval '90 seconds',updated_at=now() WHERE id=_job_id;
  ELSIF _action='progress' THEN
   IF _progress IS NOT NULL AND (jsonb_typeof(_progress)<>'array' OR jsonb_array_length(_progress)>80) THEN RAISE EXCEPTION 'Invalid progress'; END IF;
   IF _partial_text IS NOT NULL AND length(_partial_text)>60000 THEN RAISE EXCEPTION 'Progress text is too large'; END IF;
   UPDATE public.builder_jobs SET partial_text=COALESCE(_partial_text,partial_text),progress=COALESCE(_progress,progress),lease_until=now()+interval '90 seconds',updated_at=now() WHERE id=_job_id;
  ELSIF _action='save_plan' THEN
   IF j.status<>'planning' OR j.approved_at IS NOT NULL OR _plan IS NULL OR length(trim(_plan))=0 OR length(_plan)>16000 THEN RAISE EXCEPTION 'Invalid local plan'; END IF;
   UPDATE public.builder_jobs SET plan=trim(_plan),status='awaiting_approval',lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=_job_id;
  ELSIF _action='complete' THEN
   IF j.status<>'running' OR j.approved_at IS NULL OR _complete IS NULL THEN RAISE EXCEPTION 'Local job cannot complete'; END IF;
   UPDATE public.builder_jobs SET status=CASE WHEN _complete THEN 'completed' WHEN attempts>=12 THEN 'failed' ELSE 'queued' END,error=CASE WHEN NOT _complete AND attempts>=12 THEN 'The local work limit was reached. Files and progress are saved; use retry for a fresh pass.' ELSE NULL END,lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=_job_id;
  ELSIF _action='fail' THEN
   UPDATE public.builder_jobs SET status='failed',error=left(COALESCE(NULLIF(trim(_error),''),'Local model request failed'),4000),lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=_job_id;
  ELSE
   UPDATE public.builder_jobs SET status=CASE WHEN approved_at IS NULL THEN 'planning' ELSE 'queued' END,lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=_job_id;
  END IF;
 ELSE
  RAISE EXCEPTION 'Unknown local job action';
 END IF;
 RETURN QUERY SELECT * FROM public.builder_jobs WHERE id=_job_id;
END $$;
REVOKE ALL ON FUNCTION public.local_builder_job_action(uuid,text,uuid,text,text,jsonb,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.local_builder_job_action(uuid,text,uuid,text,text,jsonb,text,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.local_builder_job_action(uuid,text,uuid,text,text,jsonb,text,boolean) TO service_role;