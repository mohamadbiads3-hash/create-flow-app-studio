import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';

export const jobAction = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ projectId: z.string().uuid(), action: z.enum(['plan', 'approve', 'cancel', 'retry']), jobId: z.string().uuid().optional(), prompt: z.string().max(8000).optional(), runtimeErrors: z.array(z.string()).max(10).optional() }))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc('builder_job_action', { _project_id: data.projectId, _action: data.action, _job_id: data.jobId, _prompt: data.prompt ?? '', _runtime_errors: data.runtimeErrors ?? [] });
    if (result.error) throw new Error(result.error.message);
    return { id: result.data };
  });

export const revisePlan = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ jobId: z.string().uuid(), plan: z.string().min(1).max(16000) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc('revise_builder_plan', { _job_id: data.jobId, _plan: data.plan });
    if (error) throw new Error(error.message);
    return { saved: true };
  });