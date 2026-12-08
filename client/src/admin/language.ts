import {
  LANGS,
  type AboutText,
  type AdminAbout,
  type AdminCvEntry,
  type AdminFooter,
  type AdminHero,
  type AdminHeroSlide,
  type AdminOldProjects,
  type AdminProject,
  type CvText,
  type FooterText,
  type HeroSlideText,
  type HeroText,
  type Lang,
  type ProjectText,
} from "./types";

/** Порядок запасных языков: выбранный → польский → английский → украинский */
const FALLBACK_ORDER: Lang[] = ["pl", "en", "uk"];

export function isTranslated(text?: ProjectText): boolean {
  return !!text && text.title.trim().length > 0;
}

export function translatedLangs(project: AdminProject): Lang[] {
  return LANGS.filter((l) => isTranslated(project.texts[l]));
}

/** Какой язык показать посетителю, который выбрал `requested` */
export function pickLang(project: AdminProject, requested: Lang): Lang | null {
  const order = [requested, ...FALLBACK_ORDER.filter((l) => l !== requested)];
  return order.find((l) => isTranslated(project.texts[l])) ?? null;
}

// ---------- Главный экран ----------

export function isHeroTranslated(text?: HeroText): boolean {
  return (
    !!text &&
    (text.titleStart.trim().length > 0 || text.eyebrow.trim().length > 0 || text.description.trim().length > 0)
  );
}

export function translatedHeroLangs(hero: AdminHero): Lang[] {
  return LANGS.filter((l) => isHeroTranslated(hero.texts[l]));
}

export function pickHeroLang(hero: AdminHero, requested: Lang): Lang | null {
  const order = [requested, ...FALLBACK_ORDER.filter((l) => l !== requested)];
  return order.find((l) => isHeroTranslated(hero.texts[l])) ?? null;
}

// ---------- Слайды главного экрана ----------

export function isSlideTranslated(text?: HeroSlideText): boolean {
  return !!text && (text.title.trim().length > 0 || text.tag.trim().length > 0 || text.description.trim().length > 0);
}

/** Язык слайда, который увидит посетитель: выбранный → польский → английский → украинский */
export function pickSlideLang(slide: AdminHeroSlide, requested: Lang): Lang | null {
  const order = [requested, ...FALLBACK_ORDER.filter((l) => l !== requested)];
  return order.find((l) => isSlideTranslated(slide.texts[l])) ?? null;
}

// ---------- «О мне» ----------

export function isAboutTranslated(text?: AboutText): boolean {
  return !!text && (text.quoteStart.trim().length > 0 || text.bio.trim().length > 0);
}

export function translatedAboutLangs(about: AdminAbout): Lang[] {
  return LANGS.filter((l) => isAboutTranslated(about.texts[l]));
}

export function pickAboutLang(about: AdminAbout, requested: Lang): Lang | null {
  const order = [requested, ...FALLBACK_ORDER.filter((l) => l !== requested)];
  return order.find((l) => isAboutTranslated(about.texts[l])) ?? null;
}

// ---------- Опыт и образование ----------

export function isCvTranslated(text?: CvText): boolean {
  return !!text && text.role.trim().length > 0;
}

export function translatedCvLangs(entry: AdminCvEntry): Lang[] {
  return LANGS.filter((l) => isCvTranslated(entry.texts[l]));
}

export function pickCvLang(entry: AdminCvEntry, requested: Lang): Lang | null {
  const order = [requested, ...FALLBACK_ORDER.filter((l) => l !== requested)];
  return order.find((l) => isCvTranslated(entry.texts[l])) ?? null;
}

// ---------- Футер ----------

export function isFooterTranslated(text?: FooterText): boolean {
  return !!text && (text.titleStart.trim().length > 0 || text.eyebrow.trim().length > 0);
}

export function translatedFooterLangs(footer: AdminFooter): Lang[] {
  return LANGS.filter((l) => isFooterTranslated(footer.texts[l]));
}

export function pickFooterLang(footer: AdminFooter, requested: Lang): Lang | null {
  const order = [requested, ...FALLBACK_ORDER.filter((l) => l !== requested)];
  return order.find((l) => isFooterTranslated(footer.texts[l])) ?? null;
}

// ---------- Ссылка на старые проекты ----------

export function isOldProjectsTranslated(op: AdminOldProjects, lang: Lang): boolean {
  // «Один текст на всех языках» лежит в texts.pl и показывается на каждом языке
  const text = op.sameText ? op.texts.pl : op.texts[lang];
  return !!text && text.trim().length > 0;
}

export function translatedOldProjectsLangs(op: AdminOldProjects): Lang[] {
  return LANGS.filter((l) => isOldProjectsTranslated(op, l));
}

export function pickOldProjectsLang(op: AdminOldProjects, requested: Lang): Lang | null {
  const order = [requested, ...FALLBACK_ORDER.filter((l) => l !== requested)];
  return order.find((l) => isOldProjectsTranslated(op, l)) ?? null;
}
