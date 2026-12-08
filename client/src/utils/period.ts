import type { Language } from "../data/translations";

/** Слово «по настоящее время» на каждом языке */
export const PRESENT_WORD: Record<Language, string> = {
  pl: "obecnie",
  en: "present",
  uk: "дотепер",
};

/** «2021 — obecnie», «2018 — 2021» или просто год начала */
export function buildPeriod(startYear: string, endYear: string, present: boolean, lang: Language): string {
  const start = startYear.trim();
  const end = present ? PRESENT_WORD[lang] : endYear.trim();
  if (!start) return end;
  if (!end) return start;
  return `${start} — ${end}`;
}

/** Разбирает готовую строку периода (нужно один раз, при загрузке данных со старого сервера) */
export function parsePeriod(raw: string): { startYear: string; endYear: string; present: boolean } {
  const years = raw.match(/\b(19|20)\d{2}\b/g) ?? [];
  const startYear = years[0] ?? "";
  if (years.length >= 2) return { startYear, endYear: years[1], present: false };
  const hasWord = /[A-Za-zÀ-žА-Яа-яІіЇїЄєҐґ]/.test(raw);
  return { startYear, endYear: "", present: years.length === 1 && hasWord };
}
