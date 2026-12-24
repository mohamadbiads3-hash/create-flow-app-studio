import { useEffect, useState } from 'react';
import { BookOpenCheck, Check, Cloud, Cpu, HardDrive, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { useI18n } from '@/lib/i18n';
import { CLOUD_MODEL, saveModelSettings, type BuilderModelSettings } from '@/lib/builder/model-settings';
import { discoverOllamaModels, LOCAL_LIMITS, normalizeOllamaUrl, type OllamaModel } from '@/lib/builder/ollama';
import { cn } from '@/lib/utils';

function formatBytes(bytes: number) {
  if (!bytes) return '—';
  return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
}

export function ModelCenter({ projectId, settings, onChange, disabled }: { projectId: string; settings: BuilderModelSettings; onChange: (settings: BuilderModelSettings) => void; disabled?: boolean }) {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const [open, setOpen] = useState(false);
  const [endpoint, setEndpoint] = useState(settings.ollama_url);
  const [models, setModels] = useState<OllamaModel[]>([]);
  const [lessons, setLessons] = useState<Tables<'builder_lessons'>[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const refresh = async () => {
    setLoading(true); setError('');
    try {
      const normalized = normalizeOllamaUrl(endpoint);
      setEndpoint(normalized);
      setModels(await discoverOllamaModels(normalized));
    } catch (cause) {
      setModels([]);
      setError((cause as Error).message);
    } finally { setLoading(false); }
  };
  const loadLessons = async () => {
    const { data } = await supabase.from('builder_lessons').select('*').eq('project_id', projectId).order('updated_at', { ascending: false }).limit(20);
    setLessons(data ?? []);
  };
  useEffect(() => {
    if (!open) return;
    setEndpoint(settings.ollama_url);
    void refresh();
    void loadLessons();
    // Discovery runs only when the user opens the model center.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const choose = async (next: BuilderModelSettings) => {
    setSaving(true); setError('');
    try {
      await saveModelSettings(next);
      onChange(next);
    } catch (cause) { setError((cause as Error).message); }
    finally { setSaving(false); }
  };
  const removeLesson = async (id: string) => {
    const { error: failure } = await supabase.from('builder_lessons').delete().eq('id', id);
    if (failure) setError(failure.message); else setLessons(current => current.filter(item => item.id !== id));
  };

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button variant="outline" size="sm" className="shrink-0" disabled={disabled} title={ar ? 'مركز النماذج' : 'Model center'}><Cpu className="size-4" /><span className="hidden max-w-32 truncate xl:inline">{settings.provider === 'ollama' ? settings.model_id : 'Gemini'}</span></Button></DialogTrigger>
    <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
      <DialogHeader><DialogTitle>{ar ? 'مركز النماذج' : 'Model center'}</DialogTitle><DialogDescription>{ar ? 'اختر نموذجًا سحابيًا أو نموذجًا يعمل على جهازك. لا يتم تبديل النموذج تلقائيًا عند الفشل.' : 'Choose a cloud model or one running on your device. Failed models never switch automatically.'}</DialogDescription></DialogHeader>
      <button type="button" disabled={saving} onClick={() => void choose({ provider: 'cloud', model_id: CLOUD_MODEL, ollama_url: settings.ollama_url })} className={cn('flex w-full items-center gap-3 rounded-xl border p-4 text-start transition-colors hover:bg-muted', settings.provider === 'cloud' ? 'border-primary bg-primary/5' : 'border-border')}>
        <Cloud className="size-5 text-primary" /><span className="min-w-0 flex-1"><span className="block font-medium">Gemini 3.8 Flash</span><span className="block text-xs text-muted-foreground">{ar ? 'سحابي · يكمل المهام المحفوظة بعد مغادرة الصفحة' : 'Cloud · saved jobs continue after you leave'}</span></span>{settings.provider === 'cloud' && <Check className="size-5 text-primary" />}
      </button>
      <section className="space-y-3 rounded-xl border border-border p-4">
        <div className="flex items-center gap-2"><HardDrive className="size-5 text-accent" /><div className="min-w-0 flex-1"><h3 className="font-medium">Ollama</h3><p className="text-xs text-muted-foreground">{ar ? 'محلي على هذا الجهاز · يتوقف بأمان عند إغلاق الصفحة ويمكن استئنافه' : 'Local on this device · pauses safely when closed and can resume'}</p></div></div>
        <div className="flex gap-2"><input dir="ltr" aria-label="Ollama URL" value={endpoint} onChange={event => setEndpoint(event.target.value)} className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 font-mono text-xs outline-none focus:ring-2 focus:ring-ring" /><Button size="sm" variant="secondary" disabled={loading} onClick={() => void refresh()}>{loading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}{ar ? 'اكتشاف' : 'Discover'}</Button></div>
        <p className="text-xs leading-5 text-muted-foreground">{ar ? 'شغّل Ollama واسمح لهذا الموقع بالاتصال إذا طلب إذنًا. الاكتشاف خلال 5 ثوانٍ، والتوليد حتى دقيقتين، و12 خطوة كحد أقصى.' : `Start Ollama and allow this site to connect if asked. Discovery: 5s; generation: 120s; maximum ${LOCAL_LIMITS.maxSteps} steps.`}</p>
        <details className="rounded-lg bg-muted/60 p-3 text-xs leading-5"><summary className="cursor-pointer font-medium">{ar ? 'خطوات التشغيل والجسر' : 'Setup steps & bridge'}</summary><ol className="mt-2 list-decimal space-y-1 ps-4 text-muted-foreground"><li>{ar ? 'على الكمبيوتر شغّل Ollama مع السماح لهذا الموقع:' : 'On your computer start Ollama allowing this site:'} <code dir="ltr" className="font-mono">OLLAMA_ORIGINS="*" ollama serve</code></li><li>{ar ? 'على نفس الكمبيوتر استخدم العنوان http://127.0.0.1:11434' : 'On the same computer use http://127.0.0.1:11434'}</li><li>{ar ? 'من الهاتف أو جهاز آخر: افتح جسرًا آمنًا على الكمبيوتر ثم الصق عنوان https الناتج هنا:' : 'From a phone or another device: open a secure bridge on the computer and paste its https address here:'} <code dir="ltr" className="font-mono">cloudflared tunnel --url http://localhost:11434 --http-host-header localhost</code></li></ol></details>
        {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm leading-6 text-destructive">{error}</p>}
        {!loading && !error && models.length === 0 && <p className="text-sm text-muted-foreground">{ar ? 'لم يعثر على نماذج. نزّل نموذجًا في Ollama ثم أعد الاكتشاف.' : 'No models found. Pull a model in Ollama, then discover again.'}</p>}
        <div className="max-h-56 space-y-2 overflow-y-auto">{models.map(model => <button type="button" key={model.name} disabled={saving} onClick={() => void choose({ provider: 'ollama', model_id: model.name, ollama_url: normalizeOllamaUrl(endpoint) })} className={cn('flex w-full items-center gap-3 rounded-lg border p-3 text-start hover:bg-muted', settings.provider === 'ollama' && settings.model_id === model.name ? 'border-primary bg-primary/5' : 'border-border')}><Cpu className="size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1"><span dir="ltr" className="block truncate text-sm font-medium">{model.name}</span><span className="text-xs text-muted-foreground">{model.parameterSize || 'Ollama'} · {formatBytes(model.size)}</span></span>{settings.provider === 'ollama' && settings.model_id === model.name && <Check className="size-4 text-primary" />}</button>)}</div>
      </section>
      <details className="rounded-xl border border-border p-4">
        <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium"><BookOpenCheck className="size-4 text-accent" />{ar ? `دروس المشروع من الأخطاء (${lessons.length})` : `Lessons learned from errors (${lessons.length})`}</summary>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">{ar ? 'تُحفظ الدروس فقط بعد إصلاح خطأ ونجاح الفحص، وتُضاف لطلبات هذا المشروع التالية.' : 'Lessons are saved only after an error is fixed and validation passes, then reused in this project.'}</p>
        <div className="mt-3 space-y-2">{lessons.map(lesson => <div key={lesson.id} className="rounded-lg bg-muted p-3"><div className="flex items-start gap-2"><p className="min-w-0 flex-1 break-words text-xs font-medium">{lesson.error_signature}</p><Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label={ar ? 'حذف الدرس' : 'Delete lesson'} onClick={() => void removeLesson(lesson.id)}><Trash2 className="size-3.5" /></Button></div><p className="mt-2 text-xs leading-5 text-muted-foreground">{lesson.lesson}</p></div>)}</div>
      </details>
    </DialogContent>
  </Dialog>;
}
