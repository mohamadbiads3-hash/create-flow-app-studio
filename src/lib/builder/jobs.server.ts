import type { Tables, Json } from '@/integrations/supabase/types';
import { createAgentPlan, runAgent } from './agent.server';
import { mayImplement, shouldCaptureSnapshot } from './job-rules';

export async function processBuilderJob(jobId?: string) {
  const { supabaseAdmin: sb } = await import('@/integrations/supabase/client.server');
  const { data: jobs, error } = await sb.rpc('claim_builder_job', { _job_id: jobId });
  if (error) throw error;
  const job = jobs?.[0] as Tables<'builder_jobs'> | undefined;
  if (!job) return;
  const ctrl = new AbortController();
  const active = async () => {
    const { data } = await sb.from('builder_jobs').select('status,lease_token').eq('id', job.id).single();
    if (!data || !['planning', 'running'].includes(data.status) || data.lease_token !== job.lease_token) {
      ctrl.abort(); throw Object.assign(new Error('Stopped'), { status: 499 });
    }
  };
  const update = async (values: Partial<Tables<'builder_jobs'>>) => {
    const { error: writeError } = await sb.from('builder_jobs').update({ ...values, updated_at: new Date().toISOString() }).eq('id', job.id).eq('lease_token', job.lease_token ?? '');
    if (writeError) throw writeError;
  };
  let progress = Array.isArray(job.progress) ? job.progress : [];
  let partial = job.partial_text;
  let lastTextSave = 0;
  const emit = async (event: Record<string, unknown>) => {
    if (event.type === 'text') partial += String(event.delta ?? '');
    else progress = [...progress, event as Json].slice(-80);
    if (event.type !== 'text' || Date.now() - lastTextSave >= 1500) {
      lastTextSave = Date.now();
      await update({ partial_text: partial, progress, lease_until: new Date(Date.now() + 300000).toISOString() });
    }
  };
  const cancellation = setInterval(() => { active().then(() => update({ lease_until: new Date(Date.now() + 300000).toISOString() })).catch(() => ctrl.abort()); }, 2500);
  try {
    if (job.approved_at === null) {
      const plan = await createAgentPlan(sb, job.project_id, job.prompt, ctrl.signal);
      await active();
      await update({ plan, status: 'awaiting_approval', lease_until: null, lease_token: null });
      return;
    }
    if (!mayImplement(job)) throw new Error('Plan approval is required');
    const { data: project } = await sb.from('projects').select('user_id').eq('id', job.project_id).single();
    if (project?.user_id !== job.user_id) throw new Error('Project ownership changed');
    if (shouldCaptureSnapshot(job.snapshot as object, progress.length, job.attempts)) {
      const { data } = await sb.from('project_files').select('file_path,content').eq('project_id', job.project_id);
      await update({ snapshot: Object.fromEntries((data ?? []).map(f => [f.file_path, f.content])) });
    }
    const result = await runAgent({ sb, userId: job.user_id, projectId: job.project_id, prompt: job.prompt, approvedPlan: job.plan, maxSteps: 40, continuation: job.attempts > 2, runtimeErrors: Array.isArray(job.runtime_errors) ? job.runtime_errors.map(String) : [], emit, signal: ctrl.signal, assertActive: active });
    await active();
    await update({ status: result.complete ? 'completed' : job.attempts >= 12 ? 'failed' : 'queued', error: !result.complete && job.attempts >= 12 ? 'The work limit was reached. Your files are saved; review them before continuing.' : null, partial_text: partial, progress, lease_token: null, lease_until: null });
  } catch (error) {
    const err = error as Error & { status?: number; statusCode?: number };
    const code = err.status ?? err.statusCode ?? 500;
    if (code === 499 || ctrl.signal.aborted) return;
    if (code === 402 || code === 403) {
      await sb.from('builder_queue_state').upsert({ id: true, paused: true, reason: err.message, code });
      await sb.from('builder_jobs').update({ status: 'paused', error: err.message }).in('status', ['queued', 'planning', 'running']);
    }
    await update({ status: code === 402 || code === 403 ? 'paused' : 'failed', error: err.message, partial_text: partial, progress, lease_until: null, lease_token: null });
  } finally { clearInterval(cancellation); await sb.rpc('builder_drain_queue'); }
}

export function backgroundWork(request: Request, work: Promise<unknown>) {
  const waitUntil = (request as Request & { waitUntil?: (p: Promise<unknown>) => void }).waitUntil;
  if (waitUntil) waitUntil(work);
  // The local development server has no Worker execution context; the promise still runs.
  else void work.catch(error => console.error('[builder-job]', error));
}