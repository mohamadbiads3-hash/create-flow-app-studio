import JSZip from "jszip";
import { supabase } from "@/integrations/supabase/client";
import { checkWebProject } from './build-check';

export type FileMap = Record<string, string>;

export async function loadFiles(projectId: string): Promise<FileMap> {
  const { data, error } = await supabase.from("project_files").select("file_path, content").eq("project_id", projectId);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((f) => [f.file_path, f.content]));
}

export async function saveFile(projectId: string, path: string, content: string) {
  const { error } = await supabase.from("project_files").upsert(
    { project_id: projectId, file_path: path, content, updated_at: new Date().toISOString() },
    { onConflict: "project_id,file_path" },
  );
  if (error) throw error;
}

export async function saveVersion(projectId: string, description: string) {
  const files = await loadFiles(projectId);
  const { data } = await supabase.from("project_versions").select("version_number").eq("project_id", projectId).order("version_number", { ascending: false }).limit(1);
  const version_number = (data?.[0]?.version_number ?? 0) + 1;
  const { error } = await supabase.from("project_versions").insert({ project_id: projectId, version_number, files_snapshot: files, description });
  if (error) throw error;
  return version_number;
}

export async function restoreVersion(projectId: string, versionNumber: number) {
  const { data, error } = await supabase.from("project_versions").select("files_snapshot").eq("project_id", projectId).eq("version_number", versionNumber).single();
  if (error || !data) throw error ?? new Error("Version not found");
  const snap = data.files_snapshot as FileMap;
  const del = await supabase.from("project_files").delete().eq("project_id", projectId);
  if (del.error) throw del.error;
  const rows = Object.entries(snap).map(([file_path, content]) => ({ project_id: projectId, file_path, content }));
  if (rows.length) {
    const ins = await supabase.from("project_files").insert(rows);
    if (ins.error) throw ins.error;
  }
}

export async function exportZip(name: string, files: FileMap) {
  const zip = new JSZip();
  for (const [p, c] of Object.entries(files)) zip.file(p, c);
  const blob = await zip.generateAsync({ type: "blob" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name.replace(/[^\w-]+/g, "-") || "project"}.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export async function publishProject(projectId: string, name: string) {
  const files = await loadFiles(projectId);
  const check = checkWebProject(files);
  if (!check.ok) throw new Error(check.issues.map(i => `${i.file}: ${i.message}`).join('\n'));
  const { data: existing } = await supabase.from("deployments").select("slug").eq("project_id", projectId).maybeSingle();
  const slug = existing?.slug ?? `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "app"}-${projectId.slice(0, 6)}`;
  const { error } = await supabase.from("deployments").upsert(
    { project_id: projectId, slug, files_snapshot: files, status: "live", updated_at: new Date().toISOString() },
    { onConflict: "project_id" },
  );
  if (error) throw error;
  await supabase.from("projects").update({ status: "published" }).eq("id", projectId);
  return slug;
}

export async function wakeBuilderJob(jobId: string) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Please sign in again');
  const response = await fetch('/api/agent', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify({ jobId }) });
  if (!response.ok) throw new Error((await response.json()).error || 'Could not start the saved request');
}

export type AgentEvent =
  | { type: "text"; delta: string }
  | { type: "tool"; name: string; input: unknown }
  | { type: "tool_result"; name: string; ok: boolean; summary: string }
  | { type: "files_changed"; path?: string }
  | { type: "build"; ok: boolean; issues: number }
  | { type: "preview" }
  | { type: "export_ready" }
  | { type: "deployed"; slug: string }
  | { type: "error"; status: number; message: string }
  | { type: "done"; version: number | null; changed: boolean; preview: boolean };

export async function streamAgent(
  body: { projectId: string; prompt: string; runtimeErrors: string[] },
  onEvent: (e: AgentEvent) => void,
  signal: AbortSignal,
) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Please sign in again.");
  const res = await fetch("/api/agent", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j.error ?? `Request failed (${res.status})`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) onEvent(JSON.parse(line));
    }
  }
}
