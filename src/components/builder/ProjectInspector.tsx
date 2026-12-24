import { useMemo, useState } from 'react';
import { CheckCircle2, Download, FileSearch, Search, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/lib/i18n';
import { checkAndroidProject, checkWebProject } from '@/lib/builder/build-check';
import { changedPaths } from '@/lib/builder/job-rules';
import type { Tables } from '@/integrations/supabase/types';

export function ProjectInspector({ files, job, platform, onSelect, onFix }: { files: Record<string,string>; job: Tables<'builder_jobs'> | null; platform: string; onSelect: (path: string) => void; onFix: (prompt: string) => void }) {
  const { lang } = useI18n(); const ar = lang === 'ar';
  const [query, setQuery] = useState('');
  const check = useMemo(() => platform === 'android' ? checkAndroidProject(files) : checkWebProject(files), [files, platform]);
  const before = (job?.snapshot && typeof job.snapshot === 'object' && !Array.isArray(job.snapshot) ? job.snapshot : {}) as Record<string,string>;
  const changes = changedPaths(before, files);
  const hits = query.trim() ? Object.entries(files).flatMap(([path, content]) => content.split('\n').map((line, i) => ({ path, line, number: i + 1 })).filter(hit => hit.line.toLowerCase().includes(query.toLowerCase()))).slice(0, 80) : [];
  const deps = useMemo(() => { try { return JSON.parse(files['package.json'] || '{}').dependencies || {}; } catch { return {}; } }, [files]);
  const download = () => {
    const blob = new Blob([JSON.stringify({ generatedAt: new Date().toISOString(), check, changedPaths: changes, job }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'build-report.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <Tabs defaultValue="checks" className="min-w-0">
    <TabsList className="grid w-full grid-cols-4"><TabsTrigger value="checks">{ar ? 'الفحص' : 'Checks'}</TabsTrigger><TabsTrigger value="changes">{ar ? 'التغييرات' : 'Changes'}</TabsTrigger><TabsTrigger value="search">{ar ? 'البحث' : 'Search'}</TabsTrigger><TabsTrigger value="packages">{ar ? 'المكتبات' : 'Packages'}</TabsTrigger></TabsList>
    <TabsContent value="checks" className="space-y-3">
      <div className="flex items-center gap-2 font-medium">{check.ok ? <CheckCircle2 className="size-4 text-success" /> : <XCircle className="size-4 text-destructive" />}{ar ? 'فحص تركيب الملفات والاستيرادات' : 'Source syntax & import validation'}</div>
      <p className="text-xs text-muted-foreground">{check.checkedFiles} {ar ? 'ملفات مفحوصة؛ ليس اختبار تشغيل أو بناء إنتاجي.' : 'files checked; not runtime tests or a production build.'}</p>
      {check.issues.map((issue,i) => <Button key={i} variant="ghost" className="h-auto w-full justify-start whitespace-normal text-start text-destructive" onClick={() => onSelect(issue.file)}>{issue.file}: {issue.message}</Button>)}
      {!check.ok && <Button onClick={() => onFix(`Fix these source validation errors, preserving existing features:\n${check.issues.map(i => `${i.file}: ${i.message}`).join('\n')}`)}><FileSearch className="size-4" />{ar ? 'خطة إصلاح' : 'Plan repairs'}</Button>}
      <Button variant="outline" onClick={download}><Download className="size-4" />{ar ? 'تنزيل تقرير البناء' : 'Download build report'}</Button>
    </TabsContent>
    <TabsContent value="changes" className="max-h-96 space-y-2 overflow-auto">
      <p className="text-xs text-muted-foreground">{changes.length} {ar ? 'ملفات تغيرت منذ بدء الطلب' : 'files changed since this request started'}</p>
      {changes.map(path => <details key={path} className="border-b border-border py-2"><summary className="cursor-pointer break-all text-sm">{!(path in before) ? '+' : !(path in files) ? '−' : '~'} {path}</summary><div className="mt-2 grid gap-2 sm:grid-cols-2"><pre className="max-h-52 overflow-auto bg-muted p-2 text-xs" dir="ltr">{before[path] ?? '(new file)'}</pre><pre className="max-h-52 overflow-auto bg-surface p-2 text-xs" dir="ltr">{files[path] ?? '(deleted)'}</pre></div></details>)}
    </TabsContent>
    <TabsContent value="search"><div className="relative"><Search className="absolute start-3 top-3 size-4 text-muted-foreground" /><Input className="ps-9" value={query} onChange={e => setQuery(e.target.value)} placeholder={ar ? 'بحث داخل كل الملفات' : 'Search all file contents'} /></div><div className="mt-3 max-h-96 overflow-auto">{hits.map((hit,i) => <Button key={i} variant="ghost" className="h-auto w-full flex-col items-start text-start" onClick={() => onSelect(hit.path)}><span className="text-xs text-primary">{hit.path}:{hit.number}</span><span className="max-w-full truncate font-mono text-xs">{hit.line}</span></Button>)}</div></TabsContent>
    <TabsContent value="packages" className="max-h-96 space-y-2 overflow-auto">{Object.entries(deps).map(([name,version]) => <div key={name} className="flex justify-between gap-3 border-b border-border py-2 font-mono text-xs"><span className="break-all">{name}</span><span className="text-muted-foreground">{String(version)}</span></div>)}</TabsContent>
  </Tabs>;
}