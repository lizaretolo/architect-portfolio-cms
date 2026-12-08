import type { Language } from "../data/translations";
import type { Portfolio } from "../api/portfolio";
import {
  resolveAbout,
  resolveCv,
  resolveFooter,
  resolveHero,
  resolveOldProjects,
  resolveProfile,
  resolveProjects,
  resolveRows,
  resolveSite,
} from "../admin/resolve";
import type { AdminDocument } from "../admin/types";

/** Превращает документ сайта (все языки) в данные для выбранного языка */
export function buildPortfolio(doc: AdminDocument, lang: Language): Portfolio {
  return {
    site: resolveSite(doc.site),
    hero: resolveHero(doc.hero, lang, doc.projects),
    projects: resolveProjects(doc.projects, lang),
    about: resolveAbout(doc.about, lang),
    cv: resolveCv(doc.cv, lang),
    contact: { rows: resolveRows(doc.contacts, lang) },
    profile: resolveProfile(doc.profile, lang),
    footer: resolveFooter(doc.footer, lang),
    oldProjects: resolveOldProjects(doc.oldProjects, lang),
  };
}
