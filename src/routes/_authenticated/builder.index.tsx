import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Globe, Loader2, MoreVertical, Pencil, Plus, Search, Smartphone, Sparkle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AppHeader } from "@/components/builder/AppHeader";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { androidTemplate, webTemplate, WEB_TEMPLATES, type Platform, type TemplateId } from "@/lib/builder/templates";
import { cn } from "@/lib/utils";
import JSZip from "jszip";
import { Copy as CopyIcon, Upload } from "lucide-react";
import { normalizeProjectPath } from "@/lib/builder/paths";
import { useServerFn } from '@tanstack/react-start';
import { jobAction } from '@/lib/builder/jobs.functions';
import { wakeBuilderJob } from '@/lib/builder/client';

const IDEAS = {
  en: ["Electronics store with cart", "Personal portfolio", "Task manager with tags", "Restaurant menu & booking", "Quiz app for kids", "Fitness tracker dashboard"],
  ar: ["متجر أجهزة مع سلة", "موقع شخصي", "مدير مهام مع وسوم", "قائمة مطعم وحجز", "تطبيق اختبارات للأطفال", "لوحة تتبع اللياقة"],
};

export const Route = createFileRoute("/_authenticated/builder/")({
  head: () => ({
    meta: [
      { title: "Projects — AI App Builder" },
      { name: "description", content: "Your AI-built web and Android projects." },
      { property: "og:title", content: "Projects — AI App Builder" },
      { property: "og:description", content: "Your AI-built web and Android projects." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BuilderHome,
});

function deriveName(idea: string) {
  const words = idea.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).slice(0, 4).join(" ");
  return words || "Untitled app";
}

function BuilderHome() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const planRequest = useServerFn(jobAction);
  const [idea, setIdea] = useState("");
  const [platform, setPlatform] = useState<Platform>("web");
  const [template, setTemplate] = useState<TemplateId>("blank");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [pf, setPf] = useState<"all" | Platform>("all");
  const [sort, setSort] = useState<"updated" | "name" | "created">("updated");

  const projects = useQuery({
    queryKey: ["projects"],
    queryFn: async () => {
      const { data, error } = await supabase.from("projects").select("*").order("updated_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const filtered = useMemo(
    () => (projects.data ?? [])
      .filter((p) => (p.name + " " + p.description).toLowerCase().includes(q.toLowerCase()))
      .filter((p) => pf === "all" || p.platform === pf)
      .sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : sort === "created" ? b.created_at.localeCompare(a.created_at) : b.updated_at.localeCompare(a.updated_at)),
    [projects.data, q, pf, sort],
  );

  const create = async (prompt: string) => {
    setCreating(true);
    try {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error('Please sign in again');
      const name = prompt ? deriveName(prompt) : lang === "ar" ? "مشروع جديد" : "New project";
      const { data: project, error } = await supabase
        .from("projects")
        .insert({ user_id: user.user.id, name, description: prompt, platform, framework: platform === "web" ? "react-vite-ts-tailwind" : "kotlin-compose" })
        .select()
        .single();
      if (error) throw error;
      if (prompt) {
        const result = await planRequest({ data: { projectId: project.id, action: 'plan', prompt: `${prompt}\nStarting template preference: ${template}` } });
        await wakeBuilderJob(result.id);
      }
      qc.invalidateQueries({ queryKey: ["projects"] });
      navigate({ to: "/builder/$projectId", params: { projectId: project.id } });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const duplicate = async (id: string) => {
    try {
      const { data: src } = await supabase.from("projects").select("*").eq("id", id).single();
      const { data: rows } = await supabase.from("project_files").select("file_path, content").eq("project_id", id);
      if (!src) return;
      const { data: np, error } = await supabase.from("projects").insert({ user_id: src.user_id, name: `${src.name} (copy)`, description: src.description, platform: src.platform, framework: src.framework }).select().single();
      if (error) throw error;
      if (rows?.length) await supabase.from("project_files").insert(rows.map((r) => ({ ...r, project_id: np.id })));
      qc.invalidateQueries({ queryKey: ["projects"] });
      toast.success("Duplicated");
    } catch (e) { toast.error((e as Error).message); }
  };

  const importZip = async (file: File) => {
    setCreating(true);
    try {
      const zip = await JSZip.loadAsync(file);
      const entries: { file_path: string; content: string }[] = [];
      for (const [path, f] of Object.entries(zip.files)) {
        if (f.dir || /(^|\/)(node_modules|\.git|dist)\//.test(path) || !/\.(tsx?|jsx?|json|css|html|md|kts?|xml|gradle|properties|svg|txt)$/.test(path)) continue;
        let clean: string;
        try { clean = normalizeProjectPath(path); } catch { continue; }
        entries.push({ file_path: clean, content: await f.async("string") });
      }
      const prefix = entries.length && entries.every((e) => e.file_path.includes("/")) ? entries[0].file_path.split("/")[0] + "/" : "";
      if (prefix && entries.every((e) => e.file_path.startsWith(prefix))) entries.forEach((e) => (e.file_path = e.file_path.slice(prefix.length)));
      const isAndroid = entries.some((e) => e.file_path.endsWith(".kt"));
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error('Please sign in again');
      const { data: project, error } = await supabase.from("projects").insert({ user_id: user.user.id, name: file.name.replace(/\.zip$/i, ""), platform: isAndroid ? "android" : "web", framework: isAndroid ? "kotlin-compose" : "react-vite-ts-tailwind" }).select().single();
      if (error) throw error;
      if (entries.length) { const r = await supabase.from("project_files").insert(entries.slice(0, 400).map((e) => ({ ...e, project_id: project.id }))); if (r.error) throw r.error; }
      navigate({ to: "/builder/$projectId", params: { projectId: project.id } });
    } catch (e) { toast.error((e as Error).message); } finally { setCreating(false); }
  };

  const rename = async (id: string, current: string) => {
    const name = window.prompt(t("rename"), current)?.trim();
    if (!name) return;
    const { error } = await supabase.from("projects").update({ name }).eq("id", id);
    if (error) toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["projects"] });
  };
  const remove = async (id: string) => {
    if (!window.confirm(lang === "ar" ? "حذف هذا المشروع نهائيًا؟" : "Delete this project permanently?")) return;
    const { error } = await supabase.from("projects").delete().eq("id", id);
    if (error) toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["projects"] });
  };

  return (
    <div className="min-h-screen">
      <AppHeader signedIn />
      <section className="border-b border-border bg-surface">
        <div className="relative mx-auto max-w-5xl px-4 pb-8 pt-8 sm:pt-12">
          <div className="mb-4 flex items-center gap-2 text-xs font-medium text-accent"><Sparkle className="size-4" />{lang === 'ar' ? 'مساحة الإنشاء' : 'BUILD WORKSPACE'}</div>
          <h1 className="font-display text-3xl font-bold sm:text-4xl"><span className="text-brand">{t("appName")}</span></h1>
          <p className="mt-2 text-muted-foreground">{t("tagline")}</p>

          <div className="mt-6 rounded-lg border border-border bg-background p-3 sm:p-5">
            <Textarea
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              placeholder={t("ideaPlaceholder")}
              className="min-h-32 resize-none border-0 bg-transparent text-base shadow-none focus-visible:ring-0"
            />
            <div className="flex gap-1.5 overflow-x-auto pb-2">
              {IDEAS[lang].map((i) => (
                <Button variant="ghost" size="sm" key={i} onClick={() => setIdea(i)} className="shrink-0 text-xs text-muted-foreground">{i}</Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <div className="flex rounded-lg bg-muted p-1" role="radiogroup" aria-label={t("platform")}>
                {(["web", "android"] as const).map((p) => (
                  <Button variant="ghost" key={p} role="radio" aria-checked={platform === p} onClick={() => setPlatform(p)}
                    className={cn("flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition", platform === p ? "bg-background text-foreground shadow" : "text-muted-foreground")}>
                    {p === "web" ? <Globe className="size-4" /> : <Smartphone className="size-4" />}
                    {p === "web" ? "Web" : "Android"}
                  </Button>
                ))}
              </div>
              {platform === "web" && (
                <select value={template} onChange={(e) => setTemplate(e.target.value as TemplateId)} aria-label={t("start")}
                  className="h-9 rounded-lg border border-border bg-muted px-2 text-sm">
                  {WEB_TEMPLATES.map((tp) => <option key={tp.id} value={tp.id}>{lang === "ar" ? tp.ar : tp.en}</option>)}
                </select>
              )}
              <div className="flex-1" />
              <Button onClick={() => create(idea.trim())} disabled={creating || !idea.trim()}>
                {creating ? <Loader2 className="size-4 animate-spin" /> : <Sparkle className="size-4" />}
                {lang === 'ar' ? 'اعرض خطة التطبيق' : 'Plan this app'}
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-xl font-semibold">{t("yourProjects")}</h2>
          <div className="relative ms-auto w-full sm:w-64">
            <Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} className="ps-9" />
          </div>
          <select value={pf} onChange={(e) => setPf(e.target.value as "all" | Platform)} aria-label="Platform filter" className="h-9 rounded-lg border border-border bg-muted px-2 text-sm">
            <option value="all">All</option><option value="web">Web</option><option value="android">Android</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort" className="h-9 rounded-lg border border-border bg-muted px-2 text-sm">
            <option value="updated">Recent</option><option value="created">Newest</option><option value="name">A–Z</option>
          </select>
          <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 text-sm hover:bg-muted">
            <Upload className="size-4" /> ZIP
            <input type="file" accept=".zip" className="hidden" onChange={(e) => e.target.files?.[0] && importZip(e.target.files[0])} />
          </label>
          <Button variant="secondary" onClick={() => create("")} disabled={creating}><Plus className="size-4" />{t("newProject")}</Button>
        </div>

        {projects.isLoading ? (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-32 rounded-2xl bg-card animate-shimmer" />)}</div>
        ) : projects.error ? (
          <p className="mt-6 text-destructive">{(projects.error as Error).message}</p>
        ) : filtered.length === 0 ? (
          <p className="mt-6 rounded-2xl border border-dashed border-border p-10 text-center text-muted-foreground">{t("noProjects")}</p>
        ) : (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((p) => (
              <div key={p.id} className="group relative rounded-lg border border-border bg-card p-4 transition hover:border-primary/50 animate-fade-up">
                <Link to="/builder/$projectId" params={{ projectId: p.id }} className="absolute inset-0" aria-label={`${t("open")} ${p.name}`} />
                <div className="flex items-start gap-2">
                  <span className="grid size-9 place-items-center rounded-lg bg-muted text-primary">{p.platform === "android" ? <Smartphone className="size-4" /> : <Globe className="size-4" />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.name}</p>
                    <p className="text-xs text-muted-foreground">{new Date(p.updated_at).toLocaleString(lang === "ar" ? "ar" : "en")}</p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="relative z-10 size-8" aria-label="Project actions"><MoreVertical className="size-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => rename(p.id, p.name)}><Pencil className="size-4" />{t("rename")}</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => duplicate(p.id)}><CopyIcon className="size-4" />Duplicate</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => remove(p.id)} className="text-destructive"><Trash2 className="size-4" />{t("delete")}</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{p.description || "—"}</p>
                <Badge variant="secondary" className="mt-3">{p.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
