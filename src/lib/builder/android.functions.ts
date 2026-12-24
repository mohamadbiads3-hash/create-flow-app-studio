import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ANDROID_WORKFLOW } from "./templates";
import { checkAndroidProject } from "./build-check";

function gh() {
  const token = process.env["GITHUB_TOKEN"];
  const repo = process.env["GITHUB_BUILD_REPO"];
  if (!token || !repo) return null;
  const api = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "ai-app-builder", ...(init.headers ?? {}) },
    });
    if (!res.ok && res.status !== 302) throw new Error(`GitHub ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return res;
  };
  return { api, repo };
}

export const getBuildServiceStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const g = gh();
    if (!g) return { configured: false, error: 'A GitHub build repository and token are required.' };
    try { await g.api(''); return { configured: true, error: null }; }
    catch (error) { return { configured: false, error: `The build repository cannot be accessed. Check the repository name and token permissions. ${(error as Error).message}` }; }
  });

export const startAndroidBuild = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => d)
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: project } = await sb.from("projects").select("id, platform").eq("id", data.projectId).single();
    if (!project) throw new Error("Project not found");
    if (project.platform !== "android") throw new Error("Not an Android project");
    const g = gh();
    if (!g) throw new Error("Android build service is not configured. Add GITHUB_TOKEN and GITHUB_BUILD_REPO secrets.");

    const { data: rows } = await sb.from("project_files").select("file_path, content").eq("project_id", data.projectId);
    const files = Object.fromEntries((rows ?? []).map((r) => [r.file_path, r.content]));
    const check = checkAndroidProject(files);
    if (!check.ok) throw new Error(`Source check failed: ${check.issues.map((i) => `${i.file}: ${i.message}`).join("; ")}`);

    const { data: build, error } = await sb.from("android_builds").insert({ project_id: data.projectId, status: "generating_source" }).select().single();
    if (error || !build) throw new Error(error?.message ?? "Could not create build");
    try {
      const repoInfo = await (await g.api("")).json();
      const ref = await (await g.api(`/git/ref/heads/${repoInfo.default_branch}`)).json();
      const tree = [
        ...Object.entries(files).map(([path, content]) => ({ path, mode: "100644", type: "blob", content })),
        { path: ".github/workflows/android.yml", mode: "100644", type: "blob", content: ANDROID_WORKFLOW },
      ];
      const t = await (await g.api("/git/trees", { method: "POST", body: JSON.stringify({ tree }) })).json();
      const commit = await (await g.api("/git/commits", { method: "POST", body: JSON.stringify({ message: `APK build ${build.id}`, tree: t.sha, parents: [ref.object.sha] }) })).json();
      const branch = `build-${build.id.slice(0, 8)}`;
      await g.api("/git/refs", { method: "POST", body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: commit.sha }) });
      await sb.from("android_builds").update({ status: "building_apk", branch, updated_at: new Date().toISOString() }).eq("id", build.id);
      return { id: build.id, status: "building_apk" };
    } catch (e) {
      await sb.from("android_builds").update({ status: "failed", logs: (e as Error).message }).eq("id", build.id);
      throw e;
    }
  });

export const refreshAndroidBuild = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { buildId: string }) => d)
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: build } = await sb.from("android_builds").select("*").eq("id", data.buildId).single();
    if (!build) throw new Error("Build not found");
    const age = Date.now() - new Date(build.created_at).getTime();
    if (build.status === 'generating_source' && age > 600000) {
      const { data: updated } = await sb.from('android_builds').update({ status: 'failed', logs: 'Source submission was interrupted. Your files are saved; you can start a new APK build.' }).eq('id', build.id).select().single();
      return updated ?? build;
    }
    if (build.status !== "building_apk" || !build.branch) return build;
    const g = gh();
    if (!g) throw new Error("Android build service is not configured.");
    const runs = await (await g.api(`/actions/runs?branch=${build.branch}&per_page=1`)).json();
    const run = runs.workflow_runs?.[0];
    if (!run) {
      if (age < 600000) return build;
      const { data: updated } = await sb.from('android_builds').update({ status: 'failed', logs: 'No GitHub Actions run started within 10 minutes. Enable Actions and verify workflow permissions before retrying.' }).eq('id', build.id).select().single();
      return updated ?? build;
    }
    const patch: { run_id: number; updated_at: string; status?: string; artifact_id?: number | null; logs?: string } = { run_id: run.id, updated_at: new Date().toISOString() };
    if (run.status === "completed") {
      if (run.conclusion === "success") {
        const arts = await (await g.api(`/actions/runs/${run.id}/artifacts`)).json();
        const art = arts.artifacts?.find((a: { name: string; expired: boolean }) => a.name === 'app-debug' && !a.expired);
        patch.status = art ? "success" : "failed";
        patch.artifact_id = art?.id ?? null;
        if (!art) patch.logs = "Build finished but no APK artifact was produced.";
      } else {
        patch.status = "failed";
        const jobs = await (await g.api(`/actions/runs/${run.id}/jobs`)).json();
        const failed = (jobs.jobs ?? []).flatMap((j: { steps?: { name: string; conclusion: string }[] }) => (j.steps ?? []).filter((s) => s.conclusion === "failure").map((s) => s.name));
        patch.logs = `Gradle build ${run.conclusion}. Failed step(s): ${failed.join(", ") || "unknown"}. Full log: ${run.html_url}`;
      }
    }
    const { data: updated } = await sb.from("android_builds").update(patch).eq("id", build.id).select().single();
    return updated ?? build;
  });

export const getApkDownloadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { buildId: string }) => d)
  .handler(async ({ data, context }) => {
    const { data: build } = await context.supabase.from("android_builds").select("*").eq("id", data.buildId).single();
    if (!build || build.status !== "success" || !build.artifact_id) throw new Error("APK is not available for this build");
    const g = gh();
    if (!g) throw new Error("Android build service is not configured.");
    const res = await g.api(`/actions/artifacts/${build.artifact_id}/zip`, { redirect: "manual" });
    const url = res.headers.get("location");
    if (!url) throw new Error("GitHub did not return a download link");
    return { url };
  });
