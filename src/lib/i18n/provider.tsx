"use client";

/**
 * Lightweight i18n: typed keys, {var} interpolation, en fallback.
 * Language persists to localStorage (guests) and user_settings.language
 * (signed-in, via PATCH /api/me) — applied after mount to avoid hydration
 * mismatches, since SSR always renders the default locale first.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { DICTIONARIES, LANGS, type Lang, type TranslationKey } from "./dictionaries";

const STORAGE_KEY = "derchess_lang";

type Vars = Record<string, string | number>;

interface LangCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: TranslationKey, vars?: Vars) => string;
}

const Ctx = createContext<LangCtx>({
  lang: "en",
  setLang: () => {},
  t: (key) => key,
});

function detectLang(): Lang {
  if (typeof navigator === "undefined") return "en";
  const n = navigator.language?.toLowerCase() ?? "en";
  if (n.startsWith("ru")) return "ru";
  if (n.startsWith("uz")) return "uz";
  return "en";
}

function readStored(): Lang | null {
  if (typeof window === "undefined") return null;
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === "en" || v === "ru" || v === "uz" ? v : null;
  } catch {
    return null;
  }
}

export function LangProvider({
  userLang,
  children,
}: {
  userLang?: string | null;
  children: React.ReactNode;
}) {
  const [lang, setLangState] = useState<Lang>("en");

  // 1) stored choice or browser language after mount (SSR-safe)
  useEffect(() => {
    setLangState(readStored() ?? detectLang());
  }, []);

  // 2) signed-in user's saved language when this browser has no explicit choice
  useEffect(() => {
    if (readStored()) return;
    if (userLang === "en" || userLang === "ru" || userLang === "uz") {
      setLangState(userLang);
    }
  }, [userLang]);

  // keep <html lang> in sync
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      window.localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* private mode */
    }
    // persist for signed-in users (fire and forget)
    void fetch("/api/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ settings: { language: l } }),
    }).catch(() => {});
  }, []);

  const t = useCallback(
    (key: TranslationKey, vars?: Vars) => {
      let s: string = DICTIONARIES[lang][key] ?? DICTIONARIES.en[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          s = s.split(`{${k}}`).join(String(v));
        }
      }
      return s;
    },
    [lang]
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLang(): LangCtx {
  return useContext(Ctx);
}

export { LANGS, type Lang, type TranslationKey };
