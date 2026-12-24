import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, Code2, FolderKanban, Loader2, MessageSquare, Rocket, Search, ShieldCheck, Users, Wrench } from 'lucide-react';
import { AppHeader } from '@/components/builder/AppHeader';
import { FileExplorer } from '@/components/builder/FileExplorer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { adminOverview, adminSourceList, adminSourceRead, adminSourceSearch, checkAdmin } from '@/lib/admin/admin.functions';
import { useI18n } from '@/lib/i18n';

export const Route = createFileRoute('/_authenticated/admin')({
  head: () => ({ meta: [{ title: 'Admin dashboard · AI App Builder' }, { name: 'robots', content: 'noindex' }] }),
  component: AdminPage,
});

const when = (d: string | null) => (d ? new Date(d).toLocaleString() : '—');

function AdminPage() {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const check = useServerFn(checkAdmin);
  const access = useQuery({ queryKey: ['admin', 'access'], queryFn: () => check() });
  if (access.isLoading) return <div className="grid min-h-dvh place-items-center"><Loader2 className="size-6 animate-spin text-primary" /></div>;
  if (!access.data?.admin) return <div className="min-h-dvh"><AppHeader signedIn /><div className="mx-auto max-w-md p-10 text-center"><ShieldCheck className="mx-auto size-10 text-muted-foreground" /><h1 className="mt-4 font-display text-xl font-semibold">{ar ? 'هذه الصفحة للمدير فقط' : 'Admins only'}</h1><Button asChild className="mt-6"><Link to="/builder">{ar ? 'العودة' : 'Back'}</Link></Button></div></div>;
  return <Dashboard ar={ar} />;
}

function Dashboard({ ar }: { ar: boolean }) {
  const load = useServerFn(adminOverview);
  const q = useQuery({ queryKey: ['admin', 'overview'], queryFn: () => load(), refetchInterval: 30_000 });
  const d = q.data;
  const stats = d ? [
    { icon: Users, label: ar ? 'المستخدمون' : 'Users', v: d.stats.users },
    { icon: FolderKanban, label: ar ? 'المشاريع' : 'Projects', v: d.stats.projects },
    { icon: Code2, label: ar ? 'الملفات' : 'Files', v: d.stats.files },
    { icon: Activity, label: ar ? 'مهام البناء' : 'Build jobs', v: d.stats.jobs },
    { icon: Rocket, label: ar ? 'المنشورات' : 'Deployments', v: d.stats.deployments },
    { icon: MessageSquare, label: ar ? 'الرسائل' : 'Messages', v: d.stats.messages },
  ] : [];
  return <div className="min-h-dvh">
    <AppHeader signedIn />
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-brand text-primary-foreground shadow-glow"><ShieldCheck className="size-5" /></span><div className="min-w-0"><h1 className="font-display text-2xl font-semibold">{ar ? 'لوحة التحكم الإدارية' : 'Admin dashboard'}</h1><p className="text-sm text-muted-foreground">{ar ? 'تظهر لحسابك فقط' : 'Visible to your account only'}</p></div></div>
      {q.isLoading && <Loader2 className="size-5 animate-spin" />}
      {q.error && <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{(q.error as Error).message}</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">{stats.map(s => <div key={s.label} className="rounded-xl border border-border bg-card p-4"><s.icon className="size-4 text-primary" /><p className="mt-2 font-display text-2xl font-semibold">{s.v}</p><p className="text-xs text-muted-foreground">{s.label}</p></div>)}</div>
      <Tabs defaultValue="code">
        <TabsList className="flex h-auto flex-wrap">
          <TabsTrigger value="code">{ar ? 'ملفات وأكواد التطبيق' : 'App files & code'}</TabsTrigger>
          <TabsTrigger value="develop">{ar ? 'التطوير والمعاينة' : 'Develop & preview'}</TabsTrigger>
          <TabsTrigger value="projects">{ar ? 'المشاريع' : 'Projects'}</TabsTrigger>
          <TabsTrigger value="users">{ar ? 'المستخدمون' : 'Users'}</TabsTrigger>
          <TabsTrigger value="health">{ar ? 'الأخطاء والمهام' : 'Errors & jobs'}</TabsTrigger>
        </TabsList>
        <TabsContent value="code"><SourceBrowser ar={ar} /></TabsContent>
        <TabsContent value="develop"><Develop ar={ar} projects={d?.projects ?? []} /></TabsContent>
        <TabsContent value="projects"><Table head={[ar ? 'الاسم' : 'Name', ar ? 'المالك' : 'Owner', ar ? 'النوع' : 'Type', ar ? 'الحالة' : 'Status', ar ? 'آخر تحديث' : 'Updated']} rows={(d?.projects ?? []).map(p => [p.name, p.owner, p.platform, p.status, when(p.updated_at)])} /></TabsContent>
        <TabsContent value="users"><Table head={['Email', ar ? 'تاريخ التسجيل' : 'Joined', ar ? 'آخر دخول' : 'Last sign-in']} rows={(d?.users ?? []).map(u => [u.email, when(u.created_at), when(u.last_sign_in_at)])} /></TabsContent>
        <TabsContent value="health" className="space-y-4">
          <h3 className="flex items-center gap-2 font-medium"><Activity className="size-4" />{ar ? 'آخر مهام البناء' : 'Recent build jobs'}</h3>
          <Table head={[ar ? 'الحالة' : 'Status', ar ? 'النموذج' : 'Model', ar ? 'الخطأ' : 'Error', ar ? 'الوقت' : 'Time']} rows={(d?.jobs ?? []).map(j => [j.status, `${j.model_provider ?? ''} ${j.model_id ?? ''}`, j.error ?? '—', when(j.updated_at)])} />
          <h3 className="flex items-center gap-2 font-medium"><AlertTriangle className="size-4 text-destructive" />{ar ? 'أدوات فشلت' : 'Failed agent tools'}</h3>
          <Table head={[ar ? 'الأداة' : 'Tool', ar ? 'النتيجة' : 'Output', ar ? 'الوقت' : 'Time']} rows={(d?.errors ?? []).map(e => [e.tool, e.output, when(e.created_at)])} />
        </TabsContent>
      </Tabs>
    </main>
  </div>;
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  if (!rows.length) return <p className="rounded-xl border border-border p-6 text-center text-sm text-muted-foreground">—</p>;
  return <div className="overflow-x-auto rounded-xl border border-border"><table className="w-full text-sm"><thead className="bg-muted/50 text-start text-xs text-muted-foreground"><tr>{head.map(h => <th key={h} className="px-3 py-2 text-start font-medium">{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} className="border-t border-border">{r.map((c, j) => <td key={j} className="max-w-xs truncate px-3 py-2" title={c}>{c}</td>)}</tr>)}</tbody></table></div>;
}

function SourceBrowser({ ar }: { ar: boolean }) {
  const list = useServerFn(adminSourceList);
  const read = useServerFn(adminSourceRead);
  const search = useServerFn(adminSourceSearch);
  const files = useQuery({ queryKey: ['admin', 'source'], queryFn: () => list() });
  const [selected, setSelected] = useState<string | null>(null);
  const [term, setTerm] = useState('');
  const [submitted, setSubmitted] = useState('');
  const file = useQuery({ queryKey: ['admin', 'source', selected], queryFn: () => read({ data: { path: selected! } }), enabled: !!selected });
  const hits = useQuery({ queryKey: ['admin', 'search', submitted], queryFn: () => search({ data: { q: submitted } }), enabled: submitted.length >= 2 });
  const lines = useMemo(() => (file.data?.content ?? '').split('\n'), [file.data]);
  return <div className="space-y-3">
    <form className="flex gap-2" onSubmit={e => { e.preventDefault(); setSubmitted(term.trim()); }}><Input value={term} onChange={e => setTerm(e.target.value)} placeholder={ar ? 'ابحث داخل أكواد التطبيق…' : 'Search the app code…'} /><Button type="submit" variant="secondary"><Search className="size-4" /></Button></form>
    {submitted && <div className="max-h-48 overflow-y-auto rounded-xl border border-border p-2 text-xs">{hits.isLoading ? <Loader2 className="size-4 animate-spin" /> : (hits.data ?? []).map((h, i) => <button key={i} className="block w-full truncate rounded px-2 py-1 text-start hover:bg-muted" onClick={() => setSelected(h.path)}><span className="text-primary">{h.path}:{h.line}</span> <span dir="ltr" className="font-mono text-muted-foreground">{h.text}</span></button>)}</div>}
    <div className="grid gap-3 md:grid-cols-[260px_minmax(0,1fr)]">
      <div className="max-h-[65dvh] overflow-y-auto rounded-xl border border-border bg-card">{files.isLoading ? <Loader2 className="m-4 size-4 animate-spin" /> : <FileExplorer paths={files.data ?? []} selected={selected} onSelect={setSelected} />}</div>
      <div className="min-h-64 overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-3 py-2 text-xs"><span dir="ltr" className="truncate font-mono">{selected ?? (ar ? 'اختر ملفًا' : 'Pick a file')}</span><span className="shrink-0 text-muted-foreground">{ar ? 'للقراءة فقط' : 'Read-only'}</span></div>
        {file.isLoading ? <Loader2 className="m-4 size-4 animate-spin" /> : selected && <pre dir="ltr" className="max-h-[60dvh] overflow-auto p-3 font-mono text-xs leading-5">{lines.map((l, i) => <div key={i} className="flex"><span className="w-10 shrink-0 select-none pe-3 text-end text-muted-foreground/60">{i + 1}</span><span className="whitespace-pre">{l}</span></div>)}</pre>}
      </div>
    </div>
    <p className="text-xs text-muted-foreground">{ar ? `${files.data?.length ?? 0} ملف من كود هذا الموقع. تعديل الموقع نفسه يتم عبر المحادثة مع Lovable.` : `${files.data?.length ?? 0} files of this site's code. Changing the site itself is done by chatting with Lovable.`}</p>
  </div>;
}

function Develop({ ar, projects }: { ar: boolean; projects: { id: string; name: string; platform: string; status: string }[] }) {
  return <div className="space-y-3">
    <div className="rounded-xl border border-border bg-card p-4"><div className="flex items-center gap-2"><Wrench className="size-4 text-primary" /><h3 className="font-medium">{ar ? 'افتح أي مشروع لتطويره' : 'Open a project to develop it'}</h3></div><p className="mt-1 text-sm text-muted-foreground">{ar ? 'كل مشروع يفتح المحرر الكامل: المحادثة مع الذكاء الاصطناعي، الملفات، المعاينة المباشرة، الاختبار التلقائي والإصدارات والنشر.' : 'Each opens the full editor: AI chat, files, live preview, auto-test, versions and publishing.'}</p><Button asChild size="sm" className="mt-3"><Link to="/builder">{ar ? 'مشروع جديد' : 'New project'}</Link></Button></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{projects.map(p => <Link key={p.id} to="/builder/$projectId" params={{ projectId: p.id }} className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary"><p className="truncate font-medium">{p.name}</p><div className="mt-2 flex gap-2"><Badge variant="secondary">{p.platform}</Badge><Badge variant="outline">{p.status}</Badge></div></Link>)}</div>
  </div>;
}
