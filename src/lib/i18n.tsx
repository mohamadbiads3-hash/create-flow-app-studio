import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "en" | "ar";

const dict = {
  appName: { en: "AI App Builder", ar: "منشئ التطبيقات الذكي" },
  tagline: { en: "Describe an app in plain words. The AI agent writes real code, builds it, runs it, and ships it.", ar: "صف تطبيقك بكلمات بسيطة، وسيكتب الوكيل الذكي كودًا حقيقيًا ويبنيه ويشغّله وينشره." },
  newProject: { en: "New project", ar: "مشروع جديد" },
  yourProjects: { en: "Your projects", ar: "مشاريعك" },
  search: { en: "Search projects…", ar: "ابحث عن مشروع…" },
  ideaPlaceholder: { en: "e.g. An online electronics store with product grid, cart and checkout form", ar: "مثال: متجر إلكتروني للأجهزة مع شبكة منتجات وسلة مشتريات ونموذج دفع" },
  startBuilding: { en: "Start Building", ar: "ابدأ البناء" },
  platform: { en: "Platform", ar: "المنصة" },
  start: { en: "Start from", ar: "البدء من" },
  noProjects: { en: "No projects yet. Describe your first idea above.", ar: "لا توجد مشاريع بعد. اكتب فكرتك الأولى في الأعلى." },
  open: { en: "Open", ar: "فتح" },
  rename: { en: "Rename", ar: "إعادة تسمية" },
  delete: { en: "Delete", ar: "حذف" },
  signIn: { en: "Sign in", ar: "تسجيل الدخول" },
  signOut: { en: "Sign out", ar: "تسجيل الخروج" },
  signUp: { en: "Create account", ar: "إنشاء حساب" },
  getStarted: { en: "Open the builder", ar: "افتح المنشئ" },
  chat: { en: "Chat", ar: "المحادثة" },
  preview: { en: "Preview", ar: "المعاينة" },
  files: { en: "Files", ar: "الملفات" },
  run: { en: "Run", ar: "تشغيل" },
  stop: { en: "Stop", ar: "إيقاف" },
  refresh: { en: "Refresh", ar: "تحديث" },
  save: { en: "Save", ar: "حفظ" },
  undo: { en: "Undo", ar: "تراجع" },
  redo: { en: "Redo", ar: "إعادة" },
  versions: { en: "Versions", ar: "الإصدارات" },
  export: { en: "Export", ar: "تصدير" },
  publish: { en: "Publish", ar: "نشر" },
  askAgent: { en: "Ask the AI to build or change something…", ar: "اطلب من الذكاء الاصطناعي بناء أو تعديل شيء…" },
  send: { en: "Send", ar: "إرسال" },
  fixErrors: { en: "Fix with AI", ar: "أصلح بالذكاء الاصطناعي" },
  building: { en: "Building…", ar: "جارٍ البناء…" },
  running: { en: "Running", ar: "يعمل" },
  stopped: { en: "Stopped", ar: "متوقف" },
  buildApk: { en: "Build APK", ar: "بناء APK" },
  restore: { en: "Restore", ar: "استعادة" },
  back: { en: "Projects", ar: "المشاريع" },
} as const;

export type DictKey = keyof typeof dict;

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: (k: DictKey) => string; dir: "rtl" | "ltr" }>({
  lang: "en",
  setLang: () => {},
  t: (k) => dict[k].en,
  dir: "ltr",
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  useEffect(() => {
    const saved = localStorage.getItem("aib-lang");
    if (saved === "ar" || saved === "en") setLangState(saved);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);
  const setLang = (l: Lang) => {
    localStorage.setItem("aib-lang", l);
    setLangState(l);
  };
  return (
    <Ctx.Provider value={{ lang, setLang, t: (k) => dict[k][lang], dir: lang === "ar" ? "rtl" : "ltr" }}>{children}</Ctx.Provider>
  );
}

export const useI18n = () => useContext(Ctx);
