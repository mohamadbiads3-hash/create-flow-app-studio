import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Loader2, Square } from "lucide-react";
import { compileWebProject } from "@/lib/builder/preview-runtime";
import type { FileMap } from "@/lib/builder/client";
import { cn } from "@/lib/utils";

export type Device = "mobile" | "tablet" | "desktop";
const WIDTH: Record<Device, string> = { mobile: "390px", tablet: "820px", desktop: "100%" };

export function PreviewFrame({
  files, runKey, running, device = "desktop", onRuntimeErrors, onFix, fullScreen, selectMode = false, onSelect, testKey = 0, onTestDone,
}: {
  selectMode?: boolean;
  onSelect?: (info: string) => void;
  testKey?: number;
  onTestDone?: (summary: { clicked: number; filled: number; errors: string[] }) => void;
  files: FileMap;
  runKey: number;
  running: boolean;
  device?: Device;
  onRuntimeErrors?: (errs: string[]) => void;
  onFix?: (errs: string[]) => void;
  fullScreen?: boolean;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState<"building" | "running" | "error">("building");
  const [errors, setErrors] = useState<string[]>([]);
  const errorsRef = useRef<string[]>([]);
  errorsRef.current = errors;
  const onSelectRef = useRef(onSelect); onSelectRef.current = onSelect;
  const onTestDoneRef = useRef(onTestDone); onTestDoneRef.current = onTestDone;
  const post = (msg: Record<string, unknown>) => iframeRef.current?.contentWindow?.postMessage(msg, "*");
  useEffect(() => { post({ __aibCmd: "select", on: selectMode }); }, [selectMode]);
  useEffect(() => { if (testKey > 0) { setErrors([]); post({ __aibCmd: "autotest" }); } }, [testKey]);

  // Rebuild only when the user runs / refreshes or files change.
  const compiled = useMemo(() => (running ? compileWebProject(files) : null), [files, runKey, running]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setErrors([]);
    if (!compiled) return;
    if (!compiled.ok) {
      setStatus("error");
      const errs = compiled.errors.map((e) => `${e.file}${e.line ? `:${e.line}` : ""} — ${e.message}`);
      setErrors(errs);
      onRuntimeErrors?.(errs);
    } else {
      setStatus("building");
      onRuntimeErrors?.([]);
    }
  }, [compiled]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source !== iframeRef.current?.contentWindow || !e.data?.__aib) return;
      const { kind, message, stack } = e.data as { kind: string; message: string; stack: string };
      if (kind === "ready") setStatus((s) => (s === "error" ? s : "running"));
      else if (kind === "selected") onSelectRef.current?.(message);
      else if (kind === "autotest") { try { const r = JSON.parse(message); onTestDoneRef.current?.({ ...r, errors: errorsRef.current }); } catch { /* ignore */ } }
      else {
        const line = `${kind === "console" ? "console.error" : "Runtime error"}: ${message}${stack ? `\n${stack.split("\n").slice(0, 4).join("\n")}` : ""}`;
        setStatus(kind === "error" ? "error" : (s) => s);
        setErrors((prev) => {
          const next = prev.includes(line) ? prev : [...prev, line].slice(-10);
          onRuntimeErrors?.(next);
          return next;
        });
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [onRuntimeErrors]);

  if (!running) {
    return (
      <div className="grid h-full place-items-center text-muted-foreground">
        <div className="text-center"><Square className="mx-auto size-6" /><p className="mt-2 text-sm">Preview stopped</p></div>
      </div>
    );
  }

  return (
    <div className={cn("relative flex h-full flex-col", !fullScreen && "bg-surface-2")}>
      <div className={cn("relative mx-auto h-full w-full transition-all duration-300", !fullScreen && device !== "desktop" && "py-4")} style={{ maxWidth: WIDTH[device] }}>
        {compiled?.ok && (
          <iframe
            key={runKey}
            ref={iframeRef}
            title="App preview"
            srcDoc={compiled.html}
            sandbox="allow-scripts allow-forms allow-modals allow-popups allow-downloads"
            className={cn("h-full w-full border-0 bg-white", !fullScreen && device !== "desktop" && "rounded-2xl border border-border shadow-card")}
          />
        )}
        {status === "building" && compiled?.ok && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1 animate-shimmer" />
        )}
      </div>
      {status === "building" && compiled?.ok && !fullScreen && (
        <div className="absolute end-3 top-3 flex items-center gap-2 rounded-full bg-background/90 px-3 py-1 text-xs"><Loader2 className="size-3 animate-spin" /> Building…</div>
      )}
      {errors.length > 0 && !fullScreen && (
        <div className="absolute inset-x-3 bottom-3 max-h-[45%] overflow-auto rounded-xl border border-destructive/50 bg-background/95 p-3 text-xs shadow-card backdrop-blur">
          <div className="mb-2 flex items-center gap-2 font-medium text-destructive"><AlertTriangle className="size-4" /> {errors.length} error(s)</div>
          <pre className="whitespace-pre-wrap font-mono text-muted-foreground">{errors.join("\n\n")}</pre>
          {onFix && (
            <button onClick={() => onFix(errors)} className="mt-2 rounded-md bg-destructive px-3 py-1.5 text-xs font-medium text-destructive-foreground">Fix with AI</button>
          )}
        </div>
      )}
    </div>
  );
}
