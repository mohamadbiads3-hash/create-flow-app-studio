import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Bot, Code2, Play, Rocket, Smartphone, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppHeader } from "@/components/builder/AppHeader";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AI App Builder — Ideas to real apps" },
      { name: "description", content: "An AI coding agent that writes, builds, previews and publishes real React and native Android apps." },
      { property: "og:title", content: "AI App Builder — Ideas to real apps" },
      { property: "og:description", content: "An AI coding agent that writes, builds, previews and publishes real React and native Android apps." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  { icon: Bot, en: "Tool-using AI agent", ar: "وكيل ذكي يستخدم أدوات حقيقية" },
  { icon: Code2, en: "React + TypeScript + Tailwind", ar: "React و TypeScript و Tailwind" },
  { icon: Play, en: "Live sandboxed preview", ar: "معاينة حية في بيئة معزولة" },
  { icon: History, en: "Versions, undo & redo", ar: "إصدارات وتراجع وإعادة" },
  { icon: Smartphone, en: "Native Android (Kotlin + Compose)", ar: "Android أصلي (Kotlin و Compose)" },
  { icon: Rocket, en: "Publish & ZIP export", ar: "نشر وتصدير ZIP" },
];

function Landing() {
  const { t, lang } = useI18n();
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
  }, []);
  return (
    <div className="min-h-screen">
      <AppHeader signedIn={signedIn} />
      <section className="relative overflow-hidden bg-hero">
        <div className="pointer-events-none absolute inset-0 grid-bg" />
        <div className="relative mx-auto max-w-4xl px-4 pb-20 pt-20 text-center sm:pt-28">
          <h1 className="animate-fade-up font-display text-4xl font-bold leading-tight tracking-tight sm:text-6xl">
            <span className="text-brand">{t("appName")}</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl animate-fade-up text-lg text-muted-foreground">{t("tagline")}</p>
          <div className="mt-8 flex justify-center">
            <Button size="lg" className="shadow-glow" asChild>
              <Link to="/builder">{t("getStarted")}</Link>
            </Button>
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-5xl gap-3 px-4 pb-24 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, i) => (
          <div key={i} className="animate-fade-up rounded-2xl border border-border bg-card p-5 shadow-card" style={{ animationDelay: `${i * 60}ms` }}>
            <f.icon className="size-5 text-primary" />
            <p className="mt-3 font-medium">{lang === "ar" ? f.ar : f.en}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
