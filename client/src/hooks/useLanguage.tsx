import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Language } from "../data/translations";

/**
 * Язык сайта общий для главной и страниц проектов: переходы между ними его не сбрасывают.
 * Выбор помнится в рамках вкладки (sessionStorage), поэтому обновление страницы проекта
 * не возвращает польский.
 */
const KEY = "site:lang";
const LANGS: Language[] = ["pl", "en", "uk"];

function readInitial(): Language {
  try {
    const v = window.sessionStorage.getItem(KEY);
    if (v && LANGS.includes(v as Language)) return v as Language;
  } catch {
    /* хранилище недоступно: остаётся польский */
  }
  return "pl";
}

interface LanguageContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(readInitial);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      window.sessionStorage.setItem(KEY, next);
    } catch {
      /* не страшно */
    }
  }, []);

  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage должен вызываться внутри LanguageProvider");
  return ctx;
}
