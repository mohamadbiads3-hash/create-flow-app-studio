import { useEffect, useRef, useState } from "react";
import { ImagePlus, MousePointerClick, X, ArrowUp, Bot, CheckCircle2, Loader2, Square, Wrench, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type ToolStep = { name: string; ok?: boolean; summary?: string };
export type ChatMsg = { id: string; role: "user" | "assistant"; content: string; steps?: ToolStep[]; error?: string; pending?: boolean };

const QUICK_WEB = ["Fix all errors", "Make it fully responsive", "Improve the design", "Add dark mode", "Add a contact form", "Add login and signup pages"];
const QUICK_ANDROID = ["Fix build errors", "Add a settings screen", "Add bottom navigation", "Improve the Material 3 design"];

export function ChatPanel({ messages, busy, onSend, onStop, onClear, platform = "web", selection, onClearSelection, onImage }: { messages: ChatMsg[]; busy: boolean; onSend: (t: string) => void; onStop: () => void; onClear?: () => void; platform?: string; selection?: string | null; onClearSelection?: () => void; onImage?: (file: File, text: string) => Promise<void> }) {
  const { t } = useI18n();
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const fileRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const submit = () => {
    const v = input.trim();
    if (!v || busy) return;
    onSend(selection ? `Change only this selected element in the preview:\n${selection}\n\nRequest: ${v}` : v);
    onClearSelection?.();
    setInput("");
  };
  const pickImage = async (file?: File) => {
    if (!file || !onImage) return;
    setReading(true);
    try { await onImage(file, input.trim()); setInput(""); } finally { setReading(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {messages.length === 0 && <p className="pt-10 text-center text-sm text-muted-foreground">{t("askAgent")}</p>}
        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="ms-8 rounded-lg border border-border bg-secondary px-3.5 py-2.5 text-sm text-secondary-foreground whitespace-pre-wrap animate-fade-up">{m.content}</div>
          ) : (
            <div key={m.id} className="flex gap-2.5 animate-fade-up">
              <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-brand text-primary-foreground"><Bot className="size-4" /></span>
              <div className="min-w-0 flex-1 space-y-2 text-sm">
                {m.steps && m.steps.length > 0 && (
                  <details className="rounded-lg border border-border bg-surface-2 text-xs" open={m.pending}>
                    <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-muted-foreground">
                      <Wrench className="size-3.5" /> {m.steps.length} tool call(s)
                    </summary>
                    <ul className="space-y-1 border-t border-border px-3 py-2 font-mono">
                      {m.steps.map((s, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          {s.ok === undefined ? <Loader2 className="mt-0.5 size-3 shrink-0 animate-spin text-primary" /> : s.ok ? <CheckCircle2 className="mt-0.5 size-3 shrink-0 text-success" /> : <XCircle className="mt-0.5 size-3 shrink-0 text-destructive" />}
                          <span className="text-foreground">{s.name}</span>
                          {s.summary && <span className="truncate text-muted-foreground">— {s.summary}</span>}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {m.content && <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>}
                {m.pending && !m.content && <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> Thinking…</div>}
                {m.error && <div className="rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2 text-destructive">{m.error}</div>}
              </div>
            </div>
          ),
        )}
        <div ref={endRef} />
      </div>
      <div className="border-t border-border p-3">
        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
          {(platform === "android" ? QUICK_ANDROID : QUICK_WEB).map((q) => (
            <Button variant="ghost" size="sm" key={q} disabled={busy} onClick={() => onSend(q)} className="shrink-0 text-xs text-muted-foreground">{q}</Button>
          ))}
          {onClear && messages.length > 0 && <Button variant="ghost" size="sm" disabled={busy} onClick={onClear} className="shrink-0 text-xs text-destructive">Clear chat</Button>}
        </div>
        {selection && (
          <div className="mb-2 flex items-center gap-2 rounded-md border border-primary/40 bg-primary/10 px-2 py-1 text-xs">
            <MousePointerClick className="size-3.5 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 truncate">{(() => { try { const s = JSON.parse(selection); return `<${s.tag}> ${s.text || s.path}`; } catch { return selection; } })()}</span>
            <button onClick={onClearSelection} aria-label="Clear selection"><X className="size-3.5" /></button>
          </div>
        )}
        <div className="rounded-lg border border-border bg-background p-2 focus-within:border-primary/60">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
            placeholder={t("askAgent")}
            className="min-h-16 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
          />
          <div className="flex items-center justify-between">
            {onImage ? (
              <>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => pickImage(e.target.files?.[0])} />
                <Button size="sm" variant="ghost" disabled={busy || reading} onClick={() => fileRef.current?.click()} className="h-8 gap-1.5 text-xs text-muted-foreground">
                  {reading ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />} Image → App
                </Button>
              </>
            ) : <span />}
            {busy ? (
              <Button size="icon" variant="secondary" onClick={onStop} aria-label={t("stop")} className={cn("size-8")}><Square className="size-3.5" /></Button>
            ) : (
              <Button size="icon" onClick={submit} disabled={!input.trim()} aria-label={t("send")} className="size-8"><ArrowUp className="size-4" /></Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
