import { supabaseAdmin } from '@/integrations/supabase/client.server';

// Source of this site, bundled at build time into the server only.
const SOURCE = import.meta.glob(['/src/**/*.{ts,tsx,css,md}', '!/src/routeTree.gen.ts', '!/src/generated/**'], { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;

export async function assertAdmin(userId: string) {
  const { data, error } = await supabaseAdmin.rpc('has_role', { _user_id: userId, _role: 'admin' });
  if (error || data !== true) throw new Error('Admin access only');
}

export function listSource() {
  return Object.keys(SOURCE).map((p) => p.replace(/^\//, '')).sort();
}

export async function readSource(path: string) {
  const load = SOURCE['/' + path];
  if (!load) throw new Error('File not found');
  return load();
}

export async function searchSource(q: string) {
  const needle = q.toLowerCase();
  const hits: { path: string; line: number; text: string }[] = [];
  for (const [p, load] of Object.entries(SOURCE)) {
    const lines = (await load()).split('\n');
    lines.forEach((text, i) => { if (hits.length < 200 && text.toLowerCase().includes(needle)) hits.push({ path: p.slice(1), line: i + 1, text: text.trim().slice(0, 200) }); });
  }
  return hits;
}

export async function overview() {
  const count = async (table: 'projects' | 'project_files' | 'builder_jobs' | 'deployments' | 'chat_messages') => (await supabaseAdmin.from(table).select('id', { count: 'exact', head: true })).count ?? 0;
  const [projects, files, jobs, deployments, messages] = await Promise.all([count('projects'), count('project_files'), count('builder_jobs'), count('deployments'), count('chat_messages')]);
  const { data: users } = await supabaseAdmin.auth.admin.listUsers({ perPage: 200 });
  const emails = new Map((users?.users ?? []).map((u) => [u.id, u.email ?? '']));
  const { data: recent } = await supabaseAdmin.from('projects').select('id,name,platform,status,user_id,updated_at').order('updated_at', { ascending: false }).limit(50);
  const { data: jobRows } = await supabaseAdmin.from('builder_jobs').select('id,project_id,status,error,model_provider,model_id,updated_at').order('updated_at', { ascending: false }).limit(30);
  const { data: logs } = await supabaseAdmin.from('agent_logs').select('id,project_id,tool,ok,output,created_at').eq('ok', false).order('created_at', { ascending: false }).limit(30);
  return {
    stats: { users: users?.users.length ?? 0, projects, files, jobs, deployments, messages },
    users: (users?.users ?? []).map((u) => ({ id: u.id, email: u.email ?? '', created_at: u.created_at, last_sign_in_at: u.last_sign_in_at ?? null })),
    projects: (recent ?? []).map((p) => ({ ...p, owner: emails.get(p.user_id) ?? '' })),
    jobs: jobRows ?? [],
    errors: (logs ?? []).map((l) => ({ ...l, output: JSON.stringify(l.output ?? '').slice(0, 300) })),
  };
}
