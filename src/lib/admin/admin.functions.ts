import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export const checkAdmin = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    return { admin: data === true };
  });

export const adminOverview = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const s = await import('./admin.server');
    await s.assertAdmin(context.userId);
    return s.overview();
  });

export const adminSourceList = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const s = await import('./admin.server');
    await s.assertAdmin(context.userId);
    return s.listSource();
  });

export const adminSourceRead = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ path: z.string().min(1).max(300) }))
  .handler(async ({ data, context }) => {
    const s = await import('./admin.server');
    await s.assertAdmin(context.userId);
    return { content: await s.readSource(data.path) };
  });

export const adminSourceSearch = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ q: z.string().min(2).max(100) }))
  .handler(async ({ data, context }) => {
    const s = await import('./admin.server');
    await s.assertAdmin(context.userId);
    return s.searchSource(data.q);
  });
