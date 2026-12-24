CREATE TABLE public.builder_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE, user_id uuid NOT NULL,
 prompt text NOT NULL, plan text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'planning', approved_at timestamptz,
 progress jsonb NOT NULL DEFAULT '[]', partial_text text NOT NULL DEFAULT '', error text, attempts integer NOT NULL DEFAULT 0,
 lease_token uuid, lease_until timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 runtime_errors jsonb NOT NULL DEFAULT '[]', snapshot jsonb NOT NULL DEFAULT '{}',
 CONSTRAINT builder_job_status CHECK (status IN ('planning','awaiting_approval','queued','running','completed','failed','paused','cancelled'))
);
GRANT SELECT ON public.builder_jobs TO authenticated;
GRANT ALL ON public.builder_jobs TO service_role;
ALTER TABLE public.builder_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads build jobs" ON public.builder_jobs FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.owns_project(project_id));
CREATE UNIQUE INDEX builder_one_active_job ON public.builder_jobs(project_id) WHERE status IN ('planning','awaiting_approval','queued','running');
CREATE TABLE public.builder_queue_state (id boolean PRIMARY KEY DEFAULT true, paused boolean NOT NULL DEFAULT false, reason text, code integer, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.builder_queue_state TO service_role;
ALTER TABLE public.builder_queue_state ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.builder_job_action(_project_id uuid, _action text, _job_id uuid DEFAULT NULL, _prompt text DEFAULT '', _runtime_errors jsonb DEFAULT '[]') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE jid uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.owns_project(_project_id) THEN RAISE EXCEPTION 'Project access denied'; END IF;
 IF _action='plan' THEN
  IF length(trim(_prompt))=0 OR length(_prompt)>8000 THEN RAISE EXCEPTION 'Invalid request'; END IF;
  INSERT INTO public.builder_jobs(project_id,user_id,prompt,runtime_errors) VALUES(_project_id,auth.uid(),trim(_prompt),_runtime_errors) RETURNING id INTO jid;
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
CREATE OR REPLACE FUNCTION public.claim_builder_job(_job_id uuid DEFAULT NULL) RETURNS SETOF public.builder_jobs LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.builder_queue_state WHERE paused) THEN RETURN; END IF;
 RETURN QUERY WITH candidate AS (
 SELECT id FROM public.builder_jobs WHERE (_job_id IS NULL OR id=_job_id) AND (status IN ('planning','queued') OR (status='running' AND lease_until<now())) AND (lease_until IS NULL OR lease_until<now()) AND attempts<12 ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1
 ) UPDATE public.builder_jobs j SET lease_token=gen_random_uuid(),lease_until=now()+interval '5 minutes',status=CASE WHEN approved_at IS NULL THEN 'planning' ELSE 'running' END,attempts=attempts+1,updated_at=now() FROM candidate c WHERE j.id=c.id RETURNING j.*;
END $$;
REVOKE ALL ON FUNCTION public.claim_builder_job(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_builder_job(uuid) TO service_role;