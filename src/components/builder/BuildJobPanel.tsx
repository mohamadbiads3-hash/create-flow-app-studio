import { CheckCircle2, Cloud, ListChecks, Loader2, RotateCcw, X, Pencil, Copy, Download } from 'lucide-react';
import { useState } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import type { Tables } from '@/integrations/supabase/types';

export function BuildJobPanel({ job, onAction, onRevise }: { job: Tables<'builder_jobs'>; onAction: (action: 'approve' | 'cancel' | 'retry') => void; onRevise: (plan: string) => Promise<void> }) {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const labels: Record<string, string> = ar ? { planning: 'إعداد الخطة', awaiting_approval: 'بانتظار موافقتك', queued: 'محفوظ في قائمة التنفيذ', running: 'جارٍ تنفيذ الخطة', completed: 'اكتمل تعديل الملفات', failed: 'توقف ويحتاج مراجعة', paused: 'الخدمة متوقفة', cancelled: 'أُلغي الطلب' } : { planning: 'Preparing plan', awaiting_approval: 'Your approval required', queued: 'Queued for execution', running: 'Implementing approved plan', completed: 'Files updated', failed: 'Needs attention', paused: 'Service paused', cancelled: 'Cancelled' };
  const working = ['planning', 'queued', 'running'].includes(job.status);
  const events = Array.isArray(job.progress) ? job.progress.filter(e => e && typeof e === 'object' && !Array.isArray(e) && e.type === 'tool_result') : [];
  return <section className="border-b border-border bg-surface-2 px-4 py-4">
    <div className="flex items-center gap-2 text-sm font-medium">{working ? <Loader2 className="size-4 animate-spin text-primary" /> : job.status === 'completed' ? <CheckCircle2 className="size-4 text-success" /> : <ListChecks className="size-4 text-accent" />} {labels[job.status]}</div>
    {job.plan && <details open={job.status === 'awaiting_approval'} className="mt-3 text-sm"><summary className="cursor-pointer text-muted-foreground">{ar ? 'خطة التنفيذ' : 'Implementation plan'}</summary><p className="mt-3 whitespace-pre-wrap leading-7">{job.plan}</p><div className="mt-2 flex gap-1"><Button size="icon" variant="ghost" aria-label={ar ? 'نسخ الخطة' : 'Copy plan'} onClick={() => navigator.clipboard.writeText(job.plan)}><Copy className="size-4" /></Button><Button size="icon" variant="ghost" aria-label={ar ? 'تنزيل الخطة' : 'Download plan'} onClick={() => { const url = URL.createObjectURL(new Blob([job.plan], { type: 'text/plain' })); const a = document.createElement('a'); a.href=url;a.download='implementation-plan.txt';a.click();setTimeout(() => URL.revokeObjectURL(url),1000); }}><Download className="size-4" /></Button>{job.status === 'awaiting_approval' && <Button size="sm" variant="outline" onClick={() => { setDraft(job.plan); setEditing(true); }}><Pencil className="size-4" />{ar ? 'تعديل الخطة' : 'Edit plan'}</Button>}</div></details>}
    {editing && <div className="mt-3 space-y-2"><Textarea value={draft} onChange={e => setDraft(e.target.value)} className="min-h-40" /><Button size="sm" disabled={saving || !draft.trim()} onClick={async () => { setSaving(true);try { await onRevise(draft);setEditing(false); } finally { setSaving(false); } }}>{ar ? 'حفظ الخطة' : 'Save plan'}</Button></div>}
    {job.partial_text && working && <details className="mt-2 text-xs"><summary>{ar ? 'آخر تقدم محفوظ' : 'Latest saved progress'}</summary><p className="mt-2 whitespace-pre-wrap">{job.partial_text.slice(-3000)}</p></details>}
    {events.length > 0 && <div className="mt-2 text-xs text-muted-foreground">{ar ? 'عمليات محفوظة' : 'Saved operations'}: {events.length} · {ar ? 'دورة' : 'Pass'} {Math.max(0, job.attempts - 1)}</div>}
    {job.error && <p role="alert" className="mt-3 break-words text-sm text-destructive">{job.error}</p>}
    <div className="mt-3 flex flex-wrap gap-2">
      {job.status === 'awaiting_approval' && <Button size="sm" onClick={() => onAction('approve')}><CheckCircle2 className="size-4" />{ar ? 'أوافق، ابدأ التنفيذ' : 'Approve & build'}</Button>}
      {['failed', 'paused'].includes(job.status) && <Button size="sm" variant="secondary" onClick={() => onAction('retry')}><RotateCcw className="size-4" />{ar ? 'متابعة الملفات المحفوظة' : 'Continue saved work'}</Button>}
      {['planning', 'queued', 'running', 'awaiting_approval', 'paused'].includes(job.status) && <Button size="sm" variant="ghost" onClick={() => onAction('cancel')}><X className="size-4" />{ar ? 'إلغاء' : 'Cancel'}</Button>}
    </div>
    {['queued','running'].includes(job.status) && <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><Cloud className="size-3.5" />{job.model_provider === 'ollama' ? (ar ? `Ollama: ${job.model_id} · يتوقف بأمان عند مغادرة الصفحة ويستأنف عند فتحها.` : `Ollama: ${job.model_id} · pauses safely when you leave and resumes when reopened.`) : (ar ? 'الطلب محفوظ، ويمكنك مغادرة الصفحة.' : 'Request saved. You can leave this page.')}</p>}
  </section>;
}