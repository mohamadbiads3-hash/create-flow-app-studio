import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';

export const describeDesignImage = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ projectId: z.string().uuid(), image: z.string().max(4_000_000).regex(/^data:image\/(png|jpeg|webp);base64,/) }))
  .handler(async ({ data, context }) => {
    const { data: project, error } = await context.supabase.from('projects').select('id').eq('id', data.projectId).single();
    if (error || !project) throw new Error('Project access denied');
    const { describeImage } = await import('./vision.server');
    return { spec: await describeImage(data.image) };
  });
