import type { Profile } from "../api/portfolio";
import type { Language } from "../data/translations";

/**
 * Инициалы, имя и специальность для шапки запоминаются с последнего успешного визита (по языкам).
 * Если сервер не отвечает, шапка страницы ошибки показывает их, а не значения по умолчанию.
 * "site:initials" отдельно читает страница загрузки в index.html.
 */
const KEY = "site:profile";
const INITIALS_KEY = "site:initials";

export type HeaderProfile = Pick<Profile, "initials" | "name" | "headerRole">;

function readAll(): Partial<Record<Language, HeaderProfile>> {
  try {
    const raw = window.localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export function readCachedProfile(lang: Language): HeaderProfile | null {
  const all = readAll();
  const p = all[lang] ?? all.pl ?? all.en ?? all.uk;
  return p && typeof p.initials === "string" && typeof p.name === "string" ? p : null;
}

export function saveCachedProfile(lang: Language, p: HeaderProfile) {
  try {
    const all = readAll();
    const prev = all[lang];
    if (prev && prev.initials === p.initials && prev.name === p.name && prev.headerRole === p.headerRole) return;
    all[lang] = { initials: p.initials, name: p.name, headerRole: p.headerRole };
    window.localStorage.setItem(KEY, JSON.stringify(all));
    window.localStorage.setItem(INITIALS_KEY, p.initials);
  } catch {
    /* хранилище недоступно: не страшно */
  }
}
