import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppHeader } from "@/components/builder/AppHeader";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — AI App Builder" },
      { name: "description", content: "Sign in to build, save and publish your AI-generated apps." },
      { property: "og:title", content: "Sign in — AI App Builder" },
      { property: "og:description", content: "Sign in to build, save and publish your AI-generated apps." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const GoogleG = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
);

function AuthPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: "/builder" });
      } else {
        const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + "/builder", data: { name } } });
        if (error) throw error;
        setSent(true);
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (r.error) return toast.error(r.error.message ?? "Google sign-in failed");
    if (r.redirected) return;
    navigate({ to: "/builder" });
  };

  return (
    <div className="min-h-screen bg-hero">
      <AppHeader signedIn={false} />
      <div className="mx-auto max-w-sm px-4 py-16">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card animate-fade-up">
          <h1 className="font-display text-2xl font-semibold">{mode === "in" ? t("signIn") : t("signUp")}</h1>
          {sent ? (
            <p className="mt-4 text-sm text-muted-foreground">
              {lang === "ar" ? "تحقق من بريدك الإلكتروني لتأكيد الحساب، ثم سجّل الدخول." : "Check your email to confirm your account, then sign in."}
            </p>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={google} className="google-button mt-5 h-10 w-full gap-[10px] px-3 text-sm font-medium">
                <GoogleG /> {lang === 'ar' ? 'المتابعة باستخدام Google' : 'Continue with Google'}
              </Button>
              <Button type="button" variant="outline" className="mt-2 w-full" onClick={async () => { const r = await lovable.auth.signInWithOAuth('lovable', { redirect_uri: window.location.origin }); if (r.error) toast.error(r.error.message); else if (!r.redirected) navigate({ to: '/builder' }); }}> {lang === 'ar' ? 'المتابعة باستخدام Lovable' : 'Continue with Lovable'}</Button>
              <div className="my-4 text-center text-xs text-muted-foreground">— {lang === "ar" ? "أو" : "or"} —</div>
              <form onSubmit={submit} className="space-y-3">
                {mode === "up" && (
                  <div className="space-y-1.5"><Label>{lang === "ar" ? "الاسم" : "Name"}</Label><Input value={name} onChange={(e) => setName(e.target.value)} required /></div>
                )}
                <div className="space-y-1.5"><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
                <div className="space-y-1.5"><Label>{lang === "ar" ? "كلمة المرور" : "Password"}</Label><Input type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
                <Button className="w-full" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}{mode === "in" ? t("signIn") : t("signUp")}</Button>
              </form>
              <button className="mt-4 w-full text-sm text-primary hover:underline" onClick={() => setMode(mode === "in" ? "up" : "in")}>
                {mode === "in" ? t("signUp") : t("signIn")}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
