import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';

const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('search'), projectId: z.string().uuid(), query: z.string().min(3).max(300) }),
  z.object({ action: z.literal('extract'), projectId: z.string().uuid(), url: z.string().url().max(2000) }),
]);

export const researchForLocalModel = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input)
  .handler(async ({ data, context }) => {
    const { data: project, error } = await context.supabase.from('projects').select('id').eq('id', data.projectId).single();
    if (error || !project) throw new Error('Project access denied');
    const { runResearch } = await import('./research.server');
    if (data.action === 'search') return runResearch('search', { query: data.query, limit: 3 });
    const parsed = new URL(data.url);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || /(^localhost$|^\d|:|\.local$|\.internal$)/i.test(parsed.hostname)) {
      throw new Error('Only public HTTPS websites are allowed');
    }
    return runResearch('scrape', { url: data.url, formats: ['markdown'], onlyMainContent: true });
  });
