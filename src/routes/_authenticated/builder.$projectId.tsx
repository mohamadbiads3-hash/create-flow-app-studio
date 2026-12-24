import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from '@tanstack/react-start';
import { jobAction, revisePlan } from '@/lib/builder/jobs.functions';
import { describeDesignImage } from '@/lib/builder/vision.functions';
import { ProjectInspector } from '@/components/builder/ProjectInspector';
import type { Tables } from '@/integrations/supabase/types';
import { BuildJobPanel } from '@/components/builder/BuildJobPanel';
import { ArrowLeft, Download, History, Loader2, Monitor, Play, Redo2, RefreshCw, Rocket, Save, Smartphone, Square, Tablet, Undo2, MousePointerClick, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { LangToggle } from "@/components/builder/AppHeader";
import { ChatPanel, type ChatMsg } from "@/components/builder/ChatPanel";
import { FileExplorer } from "@/components/builder/FileExplorer";
import { PreviewFrame, type Device } from "@/components/builder/PreviewFrame";
import { AndroidBuildPanel } from "@/components/builder/AndroidBuildPanel";
import { exportZip, loadFiles, publishProject, restoreVersion, saveFile, saveVersion, wakeBuilderJob, type FileMap } from "@/lib/builder/client";
import { cn } from "@/lib/utils";
import { compileWebProject } from "@/lib/builder/preview-runtime";
import { normalizeProjectPath } from "@/lib/builder/paths";
import { ModelCenter } from '@/components/builder/ModelCenter';
import { DEFAULT_MODEL_SETTINGS, loadModelSettings, saveModelSettings } from '@/lib/builder/model-settings';
import { runLocalBuilderJob } from '@/lib/builder/local-agent';
import { Copy, ExternalLink, FileDown, FilePlus, Pencil, Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/builder/$projectId")({
  head: () => ({
    meta: [
      { title: "Editor — AI App Builder" },
      { name: "description", content: "Build your app with the AI coding agent." },
      { property: "og:title", content: "Editor — AI App Builder" },
      { property: "og:description", content: "Build your app with the AI coding agent." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Editor,
});

type Project = { id: string; name: string; platform: string; status: string };
type Version = { version_number: number; description: string; created_at: string };

function Editor() {
  const { projectId } = Route.useParams();
  const { t, lang } = useI18n();
  const [project, setProject] = useState<Project | null>(null);
  const [files, setFiles] = useState<FileMap>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [busy, setBusy] = useState(false);
  const [running, setRunning] = useState(true);
  const [runKey, setRunKey] = useState(1);
  const [device, setDevice] = useState<Device>("desktop");
  const [versions, setVersions] = useState<Version[]>([]);
  const [current, setCurrent] = useState<number | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  const [slug, setSlug] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const runtimeErrors = useRef<string[]>([]);
  const startedRef = useRef(false);
  const onRuntimeErrors = useCallback((e: string[]) => { runtimeErrors.current = e; }, []);
  const [fileFilter, setFileFilter] = useState("");
  const actOnJob = useServerFn(jobAction);
  const [job, setJob] = useState<Tables<'builder_jobs'> | null>(null);
  const revise = useServerFn(revisePlan);
  const describeImage = useServerFn(describeDesignImage);
  const [selectMode, setSelectMode] = useState(false);
  const [selection, setSelection] = useState<string | null>(null);
  const [testKey, setTestKey] = useState(0);
  const [testing, setTesting] = useState(false);
  const onSelect = useCallback((info: string) => { setSelection(info); setSelectMode(false); }, []);
  const toDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => { const scale = Math.min(1, 1600 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.85)); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Unsupported image')); };
    img.src = url;
  });
  const [inspect, setInspect] = useState(false);
  const [jobs, setJobs] = useState<Tables<'builder_jobs'>[]>([]);
  const dirtyRef = useRef(false);
  const lastDraft = useRef('');
  const requestBusy = useRef(false);
  const [modelSettings, setModelSettings] = useState(DEFAULT_MODEL_SETTINGS);
  const ollamaUrlRef = useRef(DEFAULT_MODEL_SETTINGS.ollama_url);
  const localRunner = useRef<string | null>(null);
  const localAbort = useRef<AbortController | null>(null);
  useEffect(() => { ollamaUrlRef.current = modelSettings.ollama_url; }, [modelSettings.ollama_url]);

  const refreshFiles = useCallback(async () => {
    const f = await loadFiles(projectId);
    setFiles(f);
    setSelected(previous => previous && previous in f ? previous : f['src/App.tsx'] !== undefined ? 'src/App.tsx' : Object.keys(f)[0] ?? null);
    return f;
  }, [projectId]);
  const refreshVersions = useCallback(async () => {
    const { data } = await supabase.from("project_versions").select("version_number, description, created_at").eq("project_id", projectId).order("version_number", { ascending: false });
    setVersions(data ?? []);
    setCurrent(data?.[0]?.version_number ?? null);
  }, [projectId]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void loadModelSettings().then(setModelSettings).catch(error => toast.error((error as Error).message));
    (async () => {
      const { data: p, error } = await supabase.from("projects").select("id, name, platform, status").eq("id", projectId).single();
      if (error) return toast.error(error.message);
      setProject(p);
      const f = await refreshFiles();
      setSelected(f["src/App.tsx"] !== undefined ? "src/App.tsx" : Object.keys(f)[0] ?? null);
      await refreshVersions();
      const { data: msgs } = await supabase.from("chat_messages").select("id, role, content").eq("project_id", projectId).order("created_at");
      setMessages((msgs ?? []).map((m) => ({ id: m.id, role: m.role as "user" | "assistant", content: m.content })));
      const { data: dep } = await supabase.from("deployments").select("slug").eq("project_id", projectId).maybeSingle();
      setSlug(dep?.slug ?? null);
    })();
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!dirtyRef.current) { const content = selected ? files[selected] ?? '' : ''; setDraft(content); lastDraft.current = content; }
  }, [selected, files]);
  const selectFile = (path: string) => {
    if (dirtyRef.current && !window.confirm(lang === 'ar' ? 'تجاهل التعديلات غير المحفوظة؟' : 'Discard unsaved changes?')) return;
    dirtyRef.current = false; setSelected(path); setDraft(files[path] ?? ''); lastDraft.current = files[path] ?? '';
  };
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirtyRef.current) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const sendRef = useRef<(p: string) => Promise<void>>(async () => undefined);
  const send = async (prompt: string) => {
    if (requestBusy.current || busy || job?.status === 'awaiting_approval') return;
    requestBusy.current = true;
    setBusy(true);
    try {
      if (modelSettings.provider === 'ollama' && !modelSettings.model_id.trim()) throw new Error(lang === 'ar' ? 'اختر نموذج Ollama أولًا' : 'Choose an Ollama model first');
      await saveModelSettings(modelSettings);
      const result = await actOnJob({ data: { action: 'plan', projectId, prompt, runtimeErrors: runtimeErrors.current } });
      if (modelSettings.provider === 'cloud') await wakeBuilderJob(result.id);
    } catch (err) { toast.error((err as Error).message); setBusy(false); }
    finally { requestBusy.current = false; }
  };

  sendRef.current = send;
  const onImage = async (file: File, text: string) => {
    try {
      const image = await toDataUrl(file);
      const { spec } = await describeImage({ data: { projectId, image } });
      await send(`${text || 'Build this screen as a working, responsive app that matches the uploaded design.'}\n\nDESIGN REFERENCE (read from the uploaded image):\n${spec}`.slice(0, 7900));
    } catch (e) { toast.error((e as Error).message); }
  };
  const onTestDone = useCallback((r: { clicked: number; filled: number; errors: string[] }) => {
    setTesting(false);
    if (r.errors.length) {
      toast.error(`${r.clicked} actions tested — ${r.errors.length} error(s) found`, { action: { label: 'Fix with AI', onClick: () => void sendRef.current(`Auto-test clicked ${r.clicked} controls and found these errors. Fix them:\n${r.errors.join('\n')}`) } });
    } else toast.success(`Auto-test passed: ${r.clicked} buttons clicked, ${r.filled} fields filled, no errors`);
  }, []);

  const jobCommand = async (action: 'approve' | 'cancel' | 'retry') => {
    if (!job) return;
    try {
      const result = await actOnJob({ data: { action, projectId, jobId: job.id } });
      if (action !== 'cancel' && job.model_provider === 'cloud') await wakeBuilderJob(result.id);
    } catch (err) { toast.error((err as Error).message); }
  };

  useEffect(() => {
    let disposed = false;
    let lastUpdate = '';
    const poll = async () => {
      const { data, error } = await supabase.from('builder_jobs').select('*').eq('project_id', projectId).order('created_at', { ascending: false }).limit(10);
      if (disposed || error) return;
      const next = data?.[0] ?? null;
      setJob(next);
      setJobs(data ?? []);
      setBusy(Boolean(next && ['planning', 'queued', 'running'].includes(next.status)));
      const localReady = next?.model_provider === 'ollama' && (['planning', 'queued'].includes(next.status) || (next.status === 'running' && (!next.lease_until || new Date(next.lease_until).getTime() <= Date.now())));
      if (next && localReady && localRunner.current !== next.id) {
        const controller = new AbortController();
        localRunner.current = next.id;
        localAbort.current = controller;
        void runLocalBuilderJob(next, ollamaUrlRef.current, controller.signal)
          .catch(error => { if (!controller.signal.aborted) toast.error((error as Error).message); })
          .finally(() => { if (localRunner.current === next.id) { localRunner.current = null; localAbort.current = null; } });
      }
      if (next?.status === 'cancelled' && localRunner.current === next.id) localAbort.current?.abort();
      if (next && next.updated_at !== lastUpdate) {
        lastUpdate = next.updated_at;
        const { data: history } = await supabase.from('chat_messages').select('id,role,content').eq('project_id', projectId).order('created_at');
        if (!disposed) {
          const saved: ChatMsg[] = (history ?? []).map(m => ({ ...m, role: m.role as 'user' | 'assistant' }));
          if (next.partial_text && ['running','queued','failed'].includes(next.status)) saved.push({ id: `partial-${next.id}`, role: 'assistant', content: next.partial_text, pending: next.status === 'running' });
          setMessages(saved);
        }
        await refreshFiles();
        if (next.status === 'completed') { await refreshVersions(); setRunKey(k => k + 1); }
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), 4000);
    return () => { disposed = true; clearInterval(timer); localAbort.current?.abort(); };
  }, [projectId, refreshFiles, refreshVersions]);

  const onSave = async () => {
    if (!selected || busy) return;
    try {
      await saveFile(projectId, selected, draft);
      dirtyRef.current = false;
      await saveVersion(projectId, `Manual edit: ${selected}`);
      await refreshFiles(); await refreshVersions();
      setRunKey((k) => k + 1);
      toast.success("Saved");
    } catch (e) { toast.error((e as Error).message); }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); onSave(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const fileOps = {
    create: async () => {
      const path = window.prompt("New file path", "src/components/New.tsx")?.trim();
      if (!path) return;
      try { await saveFile(projectId, normalizeProjectPath(path), ""); await refreshFiles(); setSelected(normalizeProjectPath(path)); } catch (e) { toast.error((e as Error).message); }
    },
    rename: async () => {
      if (!selected) return;
      const to = window.prompt("Rename to", selected)?.trim();
      if (!to || to === selected) return;
      try {
        const np = normalizeProjectPath(to);
        await saveFile(projectId, np, files[selected] ?? "");
        await supabase.from("project_files").delete().eq("project_id", projectId).eq("file_path", selected);
        await refreshFiles(); setSelected(np);
      } catch (e) { toast.error((e as Error).message); }
    },
    remove: async () => {
      if (!selected || !window.confirm(`Delete ${selected}?`)) return;
      await supabase.from("project_files").delete().eq("project_id", projectId).eq("file_path", selected);
      setSelected(null); await refreshFiles();
    },
    copy: async () => { await navigator.clipboard.writeText(draft); toast.success("Copied"); },
    download: () => {
      if (!selected) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([draft], { type: "text/plain" }));
      a.download = selected.split("/").pop() ?? "file.txt"; a.click();
    },
  };

  const unpublish = async () => {
    await supabase.from("deployments").delete().eq("project_id", projectId);
    setSlug(null); toast.success("Unpublished");
  };
  const clearChat = async () => {
    if (!window.confirm("Clear chat history?")) return;
    await supabase.from("chat_messages").delete().eq("project_id", projectId);
    setMessages([]);
  };
  const openFull = () => {
    const out = compileWebProject(files);
    if (!out.ok) return toast.error("Fix build errors first");
    const w = window.open("", "_blank");
    if (w) { w.document.write(`<iframe sandbox="allow-scripts allow-forms allow-modals allow-popups" style="border:0;position:fixed;inset:0;width:100%;height:100%" srcdoc="${out.html.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"></iframe>`); w.document.close(); }
  };

  const goto = async (v: number) => {
    try {
      await restoreVersion(projectId, v);
      await refreshFiles();
      setCurrent(v);
      setRunKey((k) => k + 1);
      toast.success(`Restored v${v}`);
    } catch (e) { toast.error((e as Error).message); }
  };
  const nums = versions.map((v) => v.version_number).sort((a, b) => a - b);
  const idx = current == null ? -1 : nums.indexOf(current);
  const canUndo = idx > 0;
  const canRedo = idx >= 0 && idx < nums.length - 1;

  const onPublish = async () => {
    if (!project) return;
    setPublishing(true);
    try { const s = await publishProject(projectId, project.name); setSlug(s); toast.success("Published", { description: `${window.location.origin}/p/${s}` }); }
    catch (e) { toast.error((e as Error).message); }
    finally { setPublishing(false); }
  };

  const isWeb = project?.platform !== "android";
  const paths = Object.keys(files);

  const previewArea = isWeb ? (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
        {([["mobile", Smartphone], ["tablet", Tablet], ["desktop", Monitor]] as const).map(([d, Icon]) => (
          <Button key={d} size="icon" variant={device === d ? "secondary" : "ghost"} className="size-7" onClick={() => setDevice(d)} aria-label={d}><Icon className="size-3.5" /></Button>
        ))}
        <span className={cn("ms-auto text-xs", running ? "text-success" : "text-muted-foreground")}>{running ? t("running") : t("stopped")}</span>
        <Button size="icon" variant="ghost" className="size-7" onClick={openFull} aria-label="Open in new tab"><ExternalLink className="size-3.5" /></Button>
        {slug && <>
          <a href={`/p/${slug}`} target="_blank" rel="noreferrer" className="ms-1 truncate text-xs text-primary hover:underline">/p/{slug}</a>
          <Button size="icon" variant="ghost" className="size-7" aria-label="Copy link" onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/p/${slug}`); toast.success("Link copied"); }}><Copy className="size-3.5" /></Button>
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={unpublish}>Unpublish</Button>
        </>}
      </div>
      <div className="min-h-0 flex-1">
        <PreviewFrame files={files} runKey={runKey} running={running} device={device}
          onRuntimeErrors={onRuntimeErrors}
          onFix={(errs) => send(`Fix these errors in the preview:\n${errs.join("\n")}`)}
          selectMode={selectMode} onSelect={onSelect} testKey={testKey} onTestDone={onTestDone} />
      </div>
    </div>
  ) : <div className="h-full overflow-auto"><AndroidBuildPanel projectId={projectId} /></div>;

  const filesArea = (
    <div className="flex h-full min-h-0 flex-col md:flex-row lg:flex-col">
      <div className="max-h-56 overflow-auto border-b border-border md:max-h-none md:w-56 md:border-b-0 md:border-e lg:max-h-60 lg:w-auto lg:border-e-0 lg:border-b">
        <div className="flex items-center gap-1 border-b border-border p-1.5">
          <input value={fileFilter} onChange={(e) => setFileFilter(e.target.value)} placeholder="Filter files…" className="h-7 min-w-0 flex-1 rounded-md bg-muted px-2 text-xs outline-none" />
          <Button size="icon" variant="ghost" className="size-7" onClick={fileOps.create} aria-label="New file"><FilePlus className="size-3.5" /></Button>
        </div>
        <FileExplorer paths={paths.filter((p) => p.toLowerCase().includes(fileFilter.toLowerCase()))} selected={selected} onSelect={selectFile} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-1 border-b border-border px-2 py-1">
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">{selected ?? "—"}{selected && draft !== files[selected] && " •"}</span>
          {selected && <>
            <Button size="icon" variant="ghost" className="size-6" onClick={fileOps.copy} aria-label="Copy"><Copy className="size-3" /></Button>
            <Button size="icon" variant="ghost" className="size-6" onClick={fileOps.download} aria-label="Download file"><FileDown className="size-3" /></Button>
            <Button size="icon" variant="ghost" className="size-6" onClick={fileOps.rename} aria-label="Rename file"><Pencil className="size-3" /></Button>
            <Button size="icon" variant="ghost" className="size-6" onClick={fileOps.remove} aria-label="Delete file"><Trash2 className="size-3" /></Button>
          </>}
        </div>
        <textarea dir="ltr" spellCheck={false} readOnly={busy} value={draft} onChange={(e) => { dirtyRef.current = e.target.value !== files[selected ?? '']; setDraft(e.target.value); lastDraft.current = e.target.value; }} className="min-h-0 flex-1 resize-none bg-background p-3 font-mono text-xs leading-relaxed outline-none" />
        <div className="border-t border-border px-3 py-1 font-mono text-[10px] text-muted-foreground">{draft.split("\n").length} lines · {draft.length} chars · {paths.length} files · Ctrl+S</div>
      </div>
    </div>
  );

  const chatArea = <div className="flex h-full min-h-0 flex-col">{job && <div className="max-h-[45%] shrink-0 overflow-auto"><BuildJobPanel job={job} onAction={jobCommand} onRevise={async plan => { try { await revise({ data: { jobId: job.id, plan } });setJob({ ...job, plan }); } catch (e) { toast.error((e as Error).message);throw e; } }} /></div>}<div className="min-h-0 flex-1"><ChatPanel messages={messages} busy={busy || job?.status === 'awaiting_approval'} onSend={send} onStop={() => jobCommand('cancel')} onClear={clearChat} platform={project?.platform ?? "web"} selection={selection} onClearSelection={() => setSelection(null)} onImage={project?.platform === 'web' ? onImage : undefined} /></div></div>;

  return (
    <div className="flex h-[100dvh] flex-col">
      <header className="flex items-center gap-1 overflow-x-auto border-b border-border bg-surface px-2 py-1.5">
        <Button variant="ghost" size="sm" asChild><Link to="/builder"><ArrowLeft className="size-4 rtl:rotate-180" /><span className="hidden sm:inline">{t("back")}</span></Link></Button>
        <span className="max-w-40 truncate px-1 text-sm font-medium">{project?.name ?? "…"}</span>
        <div className="mx-1 h-5 w-px bg-border" />
        {isWeb && (running
          ? <TB icon={Square} label={t("stop")} onClick={() => setRunning(false)} />
          : <TB icon={Play} label={t("run")} onClick={() => { setRunning(true); setRunKey((k) => k + 1); }} />)}
        {isWeb && <TB icon={MousePointerClick} label={selectMode ? 'Cancel select' : 'Select element'} onClick={() => setSelectMode(v => !v)} />}
        {isWeb && <TB icon={testing ? Loader2 : FlaskConical} label="Auto test" onClick={() => { if (testing) return; setTesting(true); setRunning(true); setTestKey(k => k + 1); }} />}
        {isWeb && <TB icon={RefreshCw} label={t("refresh")} onClick={() => refreshFiles().then(() => setRunKey((k) => k + 1))} />}
        <TB icon={Save} label={t("save")} onClick={onSave} disabled={busy || !selected || draft === files[selected ?? ""]} />
        <TB icon={FilePlus} label={lang === 'ar' ? 'فحص المشروع' : 'Inspect project'} onClick={() => setInspect(true)} />
        <TB icon={Undo2} label={t("undo")} onClick={() => goto(nums[idx - 1])} disabled={!canUndo || busy} />
        <TB icon={Redo2} label={t("redo")} onClick={() => goto(nums[idx + 1])} disabled={!canRedo || busy} />
        <TB icon={History} label={t("versions")} onClick={() => setShowVersions(true)} />
        <TB icon={Download} label={t("export")} onClick={() => project && exportZip(project.name, files)} />
        {isWeb && <Button size="sm" className="ms-auto shrink-0" onClick={onPublish} disabled={publishing || busy}>{publishing ? <Loader2 className="size-4 animate-spin" /> : <Rocket className="size-4" />}{t("publish")}</Button>}
        <ModelCenter projectId={projectId} settings={modelSettings} onChange={setModelSettings} disabled={busy || job?.status === 'awaiting_approval'} />
        <LangToggle />
      </header>

      <div className="hidden min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(300px,340px)_minmax(0,1fr)_minmax(220px,280px)]">
        <div className="min-h-0 border-e border-border bg-surface">{chatArea}</div>
        <div className="min-h-0">{previewArea}</div>
        <div className="min-h-0 border-s border-border bg-surface">{filesArea}</div>
      </div>

      <Tabs defaultValue="chat" className="flex min-h-0 flex-1 flex-col gap-0 lg:hidden">
        <TabsList className="mx-2 mt-2 grid grid-cols-3">
          <TabsTrigger value="chat">{t("chat")}</TabsTrigger>
          <TabsTrigger value="preview">{isWeb ? t("preview") : "APK"}</TabsTrigger>
          <TabsTrigger value="files">{t("files")}</TabsTrigger>
        </TabsList>
        <TabsContent value="chat" forceMount className="min-h-0 flex-1 data-[state=inactive]:hidden">{chatArea}</TabsContent>
        <TabsContent value="preview" forceMount className="min-h-0 flex-1 data-[state=inactive]:hidden">{previewArea}</TabsContent>
        <TabsContent value="files" className="min-h-0 flex-1">{filesArea}</TabsContent>
      </Tabs>

      <Dialog open={inspect} onOpenChange={setInspect}><DialogContent className="max-w-3xl"><DialogHeader><DialogTitle>{lang === 'ar' ? 'مراجعة المشروع' : 'Project review'}</DialogTitle></DialogHeader><ProjectInspector files={files} job={job} platform={project?.platform ?? 'web'} onSelect={path => { selectFile(path);setInspect(false); }} onFix={prompt => { setInspect(false);send(prompt); }} /><details className="mt-3"><summary className="cursor-pointer text-sm">{lang === 'ar' ? 'سجل الطلبات' : 'Request history'}</summary><div className="max-h-48 overflow-auto">{jobs.map(j => <div key={j.id} className="border-b border-border py-2 text-xs"><span className="font-medium">{j.status}</span> · {new Date(j.created_at).toLocaleString()}<p className="mt-1">{j.prompt}</p>{j.error && <p className="text-destructive">{j.error}</p>}</div>)}</div></details></DialogContent></Dialog>
      <Dialog open={showVersions} onOpenChange={setShowVersions}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("versions")}</DialogTitle></DialogHeader>
          <div className="max-h-96 space-y-2 overflow-auto">
            {versions.map((v) => (
              <div key={v.version_number} className={cn("flex items-center gap-3 rounded-lg border border-border p-3", v.version_number === current && "border-primary")}>
                <span className="font-mono text-sm text-primary">v{v.version_number}</span>
                <div className="min-w-0 flex-1"><p className="truncate text-sm">{v.description}</p><p className="text-xs text-muted-foreground">{new Date(v.created_at).toLocaleString()}</p></div>
                <Button size="sm" variant="secondary" onClick={() => { goto(v.version_number); setShowVersions(false); }}>{t("restore")}</Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TB({ icon: Icon, label, onClick, disabled }: { icon: typeof Play; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <Button variant="ghost" size="sm" onClick={onClick} disabled={disabled} title={label} className="shrink-0 px-2">
      <Icon className="size-4" /><span className="hidden xl:inline">{label}</span>
    </Button>
  );
}
