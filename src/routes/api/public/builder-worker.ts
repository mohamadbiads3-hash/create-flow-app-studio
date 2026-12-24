import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';

export const Route = createFileRoute('/api/public/builder-worker')({ server: { handlers: { POST: async ({ request }) => {
  const failure = await authenticateCronRequest(request);
  if (failure) return failure;
  const { processBuilderJob, backgroundWork } = await import('@/lib/builder/jobs.server');
  backgroundWork(request, processBuilderJob());
  return Response.json({ accepted: true }, { status: 202 });
} } } });