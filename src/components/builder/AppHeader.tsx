import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Languages, LogOut, Hexagon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";

export function LangToggle() {
  const { lang, setLang } = useI18n();
  return (
    <Button variant="ghost" size="sm" onClick={() => setLang(lang === "en" ? "ar" : "en")} aria-label="Toggle language">
      <Languages className="size-4" />
      {lang === "en" ? "العربية" : "English"}
    </Button>
  );
}

export function Logo() {
  const { t } = useI18n();
  return (
    <Link to="/" className="flex items-center gap-2 font-display font-semibold">
      <span className="grid size-8 place-items-center rounded-lg bg-brand text-primary-foreground shadow-glow">
        <Hexagon className="size-4" strokeWidth={2.5} />
      </span>
      <span className="hidden sm:inline">{t("appName")}</span>
    </Link>
  );
}

export function AppHeader({ signedIn }: { signedIn: boolean }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Logo />
        <div className="flex items-center gap-1">
          <LangToggle />
          {signedIn ? (
            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="size-4" />
              <span className="hidden sm:inline">{t("signOut")}</span>
            </Button>
          ) : (
            <Button size="sm" asChild>
              <Link to="/auth">{t("signIn")}</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
