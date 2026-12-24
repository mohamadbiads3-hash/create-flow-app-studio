import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Download, Hammer, Loader2, Smartphone, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getApkDownloadUrl, getBuildServiceStatus, refreshAndroidBuild, startAndroidBuild } from "@/lib/builder/android.functions";

type Build = { id: string; status: string; logs: string | null; created_at: string };

const LABEL: Record<string, string> = {
  generating_source: "Generating Source",
  building_apk: "Building APK",
  success: "Build Successful",
  failed: "Build Failed",
};

export function AndroidBuildPanel({ projectId }: { projectId: string }) {
  const start = useServerFn(startAndroidBuild);
  const refresh = useServerFn(refreshAndroidBuild);
  const download = useServerFn(getApkDownloadUrl);
  const serviceStatus = useServerFn(getBuildServiceStatus);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [serviceError, setServiceError] = useState<string | null>(null);
  const [builds, setBuilds] = useState<Build[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from("android_builds").select("id, status, logs, created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(10);
    setBuilds(data ?? []);
  }, [projectId]);

  useEffect(() => {
    load();
    serviceStatus().then((r) => { setConfigured(r.configured); setServiceError(r.error); }).catch((e) => { setConfigured(false); setServiceError((e as Error).message); });
  }, [load, serviceStatus]);

  const active = builds.find((b) => b.status === "building_apk" || b.status === "generating_source");
  useEffect(() => {
    if (!active) return;
    const id = setInterval(async () => {
      try { await refresh({ data: { buildId: active.id } }); await load(); } catch (e) { toast.error((e as Error).message); }
    }, 15000);
    return () => clearInterval(id);
  }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async () => {
    setBusy(true);
    try { await start({ data: { projectId } }); await load(); toast.success("APK build started"); }
    catch (e) { toast.error((e as Error).message); await load(); }
    finally { setBusy(false); }
  };

  const get = async (id: string) => {
    try { const { url } = await download({ data: { buildId: id } }); window.open(url, "_blank", "noopener"); }
    catch (e) { toast.error((e as Error).message); }
  };

  return (
    <div className="mx-auto max-w-xl space-y-4 p-6">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-muted text-primary"><Smartphone className="size-5" /></span>
          <div>
            <p className="font-medium">Native Android build</p>
            <p className="text-xs text-muted-foreground">Kotlin + Jetpack Compose, built by Gradle in GitHub Actions</p>
          </div>
        </div>
        {configured === false && (
          <p className="mt-4 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
            {serviceError || "The build service isn't set up yet. It needs a GitHub token and a build repository before APKs can be produced."}
          </p>
        )}
        <Button className="mt-4 w-full" onClick={run} disabled={busy || !!active || configured !== true}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Hammer className="size-4" />} Build APK
        </Button>
      </div>
      {builds.map((b) => (
        <div key={b.id} className="rounded-xl border border-border bg-card p-4 text-sm">
          <div className="flex items-center gap-2">
            {b.status === "success" ? <CheckCircle2 className="size-4 text-success" /> : b.status === "failed" ? <XCircle className="size-4 text-destructive" /> : <Loader2 className="size-4 animate-spin text-primary" />}
            <span className="font-medium">{LABEL[b.status] ?? b.status}</span>
            <span className="ms-auto text-xs text-muted-foreground">{new Date(b.created_at).toLocaleString()}</span>
          </div>
          {b.logs && <pre className="mt-2 whitespace-pre-wrap font-mono text-xs text-muted-foreground">{b.logs}</pre>}
          {b.status === "success" && (
            <Button size="sm" variant="secondary" className="mt-3" onClick={() => get(b.id)}><Download className="size-4" /> Download APK (zip)</Button>
          )}
        </div>
      ))}
    </div>
  );
}
