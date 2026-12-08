import type {
  About,
  ContactRow,
  Cv,
  CvEntry,
  FooterData,
  Hero,
  HeroSlideView,
  OldProjects,
  Profile,
  SiteInfo,
} from "../api/portfolio";
import { buildAutoUrl, labelForKind, prettyUrl } from "../utils/contacts";
import { assetUrl } from "../utils/assets";
import { buildPeriod } from "../utils/period";
import { DEFAULT_HERO_ICONS } from "./normalize";
import type { Project } from "../types/project";
import { assignSlugs, hasPage, pageLanguages } from "../projectPage/resolve";
import { adminProjectPath, projectPagePath } from "../utils/projectPage";
import {
  pickAboutLang,
  pickCvLang,
  pickSlideLang,
  pickFooterLang,
  pickHeroLang,
  pickLang,
  pickOldProjectsLang,
  translatedAboutLangs,
  translatedCvLangs,
  translatedFooterLangs,
  translatedHeroLangs,
  translatedLangs,
  translatedOldProjectsLangs,
} from "./language";
import type {
  AdminAbout,
  AdminContactRow,
  AdminCvEntry,
  AdminFooter,
  AdminHero,
  AdminHeroSlide,
  AdminImage,
  AdminOldProjects,
  AdminProfile,
  AdminProject,
  AdminSite,
  Lang,
} from "./types";

const round = (n: number) => Math.round(n * 10) / 10;

export function focusToPosition(img: Pick<AdminImage, "x" | "y">): string {
  return `${round(img.x)}% ${round(img.y)}%`;
}

/** Превращает проекты из черновика в формат, который понимают компоненты сайта */
export function resolveProjects(projects: AdminProject[], lang: Lang): Project[] {
  const slugs = assignSlugs(projects);
  return projects.map((p, i) => {
    const shown = pickLang(p, lang);
    // Своя картинка карточки или (по умолчанию) главная картинка проекта
    const card = p.cardImage ?? p.image;
    const t = shown
      ? p.texts[shown]!
      : { title: "(untitled)", type: "", location: "", alt: "" };

    return {
      id: p.id,
      number: String(i + 1).padStart(2, "0"),
      title: t.title,
      type: t.type,
      year: p.year,
      location: t.location,
      image: card ? assetUrl(card.url) : "",
      alt: t.alt || t.title,
      credit: p.credit,
      subImages: p.gallery.map((g) => assetUrl(g.url)),
      imagePosition: card ? focusToPosition(card) : undefined,
      subImagePositions: p.gallery.map(focusToPosition),
      // под проектом показываем языки страницы, а если страницы нет, языки карточки
      languages: hasPage(p) ? pageLanguages(p) : translatedLangs(p),
      galleryLayout: p.galleryLayout,
      hidden: p.hidden,
      slug: slugs.get(p.id),
      hasPage: hasPage(p),
      admin: {
        languages: translatedLangs(p),
        shownLang: shown ?? lang,
        requestedLang: lang,
      },
    };
  });
}

/**
 * Страница проекта, на которую ведёт слайд. Сначала проект, выбранный в слайде (projectId);
 * если он не выбран, проект находится по названию из слайда (на любом языке).
 */
/** Проект, который админ выбрал слайду (projectId). Не выбран или удалён: undefined */
export function heroSlideProject(slide: AdminHeroSlide, projects: AdminProject[]): AdminProject | undefined {
  return slide.projectId ? projects.find((p) => p.id === slide.projectId) : undefined;
}

/**
 * Адрес кнопки «Zobacz projekt». Кнопка есть, только если админ выбрал слайду проект и у проекта есть страница
 * (и он не скрыт). В админке тот же адрес, но внутри /admin, чтобы черновик не пропал.
 */
function slideProjectHref(slide: AdminHeroSlide, projects?: AdminProject[], admin?: boolean): string | undefined {
  if (!projects?.length) return undefined;
  const project = heroSlideProject(slide, projects);
  if (!project || !hasPage(project) || project.hidden) return undefined;
  const slug = assignSlugs(projects).get(project.id);
  if (!slug) return undefined;
  return admin ? adminProjectPath(slug) : (projectPagePath({ slug, hasPage: true }) ?? undefined);
}

/** Слайд главного экрана → формат компонента Hero. Незаполненные блоки с иконками отбрасываются */
function resolveSlide(slide: AdminHeroSlide, lang: Lang, projects?: AdminProject[], admin?: boolean): HeroSlideView {
  const shown = pickSlideLang(slide, lang);
  const t = shown ? slide.texts[shown]! : null;
  // Своей картинки нет: главная картинка выбранного проекта (та же, что на карточке и на первом экране его страницы).
  // Нет и её (проект удалён или скрыт): картинка главного экрана по умолчанию (hero.image, подставляет Hero)
  const image = slide.image ?? (projects ? heroSlideProject(slide, projects)?.image : null) ?? null;

  return {
    id: slide.id,
    imageUrl: image ? assetUrl(image.url) : "",
    imagePosition: image ? focusToPosition(image) : undefined,
    tag: t?.tag.trim() ?? "",
    project: t?.project.trim() ?? "",
    title: t?.title.trim() ?? "",
    desc: t?.description.trim() ?? "",
    projectHref: slideProjectHref(slide, projects, admin),
    features: (t?.features ?? [])
      .map((f, i) => ({ icon: slide.icons[i] ?? DEFAULT_HERO_ICONS[i] ?? "sun", title: f.title.trim(), text: f.text.trim() }))
      .filter((f) => f.title || f.text),
  };
}

/** Главный экран из черновика → формат компонента Hero */
export function resolveHero(hero: AdminHero | null, lang: Lang, projects?: AdminProject[], admin?: boolean): Hero | null {
  if (!hero) return null;

  const shown = pickHeroLang(hero, lang);
  const t = shown
    ? hero.texts[shown]!
    : { index: "", eyebrow: "", titleStart: "", titleEm: "", description: "", imageAlt: "" };

  return {
    index: t.index,
    eyebrow: t.eyebrow,
    titleStart: t.titleStart,
    titleEm: t.titleEm,
    desc: t.description,
    imageUrl: hero.image ? assetUrl(hero.image.url) : "",
    imageAlt: t.imageAlt,
    credit: hero.credit,
    imagePosition: hero.image ? focusToPosition(hero.image) : undefined,
    // у слайдов без текста ни на одном языке показывать нечего: такие слайды пропускаются
    slides: (hero.slides ?? []).map((s) => resolveSlide(s, lang, projects, admin)).filter((s) => s.title || s.tag || s.desc),
    admin: {
      languages: translatedHeroLangs(hero),
      shownLang: shown ?? lang,
      requestedLang: lang,
    },
  };
}

const ORDER: Lang[] = ["pl", "en", "uk"];

/** Текст на нужном языке: выбранный → польский → английский → украинский */
function pickText(map: Partial<Record<Lang, string>>, lang: Lang): string {
  for (const l of [lang, ...ORDER.filter((x) => x !== lang)]) {
    const v = map[l]?.trim();
    if (v) return v;
  }
  return "";
}

/** Шапка и верх меню контактов для выбранного языка */
export function resolveProfile(p: AdminProfile, lang: Lang): Profile {
  return {
    initials: p.initials,
    name: pickText(p.names, lang),
    headerRole: pickText(p.headerRole, lang),
    drawerLine: pickText(p.drawerLine, lang),
    avatarUrl: p.avatar ? assetUrl(p.avatar.url) : "",
    avatarPosition: p.avatar ? focusToPosition(p.avatar) : undefined,
  };
}

/** Строки меню контактов для выбранного языка */
export function resolveRows(rows: AdminContactRow[], lang: Lang): ContactRow[] {
  return rows.map((r) => {
    const baseText = pickText(r.texts, "pl");
    const text = r.sameText ? baseText : pickText(r.texts, lang);
    const url =
      r.linkMode === "custom" ? r.url.trim() : r.linkMode === "auto" ? buildAutoUrl(r.kind, baseText) : "";

    return {
      id: r.id,
      kind: r.kind,
      label: labelForKind(r.kind, lang, pickText(r.customLabel, lang)),
      text: text || (url ? prettyUrl(url) : ""),
      url,
      inMenu: r.inMenu,
      inFooter: r.inFooter,
    };
  });
}

/** «О мне» из черновика → формат компонента About */
export function resolveAbout(about: AdminAbout | null, lang: Lang): About | null {
  if (!about) return null;

  const shown = pickAboutLang(about, lang);
  const t = shown ? about.texts[shown]! : { quoteStart: "", quoteEm: "", bio: "" };

  return {
    quoteStart: t.quoteStart,
    quoteEm: t.quoteEm,
    bio: t.bio,
    link: about.linkMode === "custom" ? about.url.trim() : about.linkMode === "none" ? "" : undefined,
    admin: { languages: translatedAboutLangs(about), shownLang: shown ?? lang, requestedLang: lang },
  };
}

/** Образование и опыт из черновика → формат компонента Experience */
export function resolveCv(entries: AdminCvEntry[], lang: Lang): Cv {
  const toEntry = (e: AdminCvEntry): CvEntry => {
    const shown = pickCvLang(e, lang);
    const t = shown ? e.texts[shown]! : { role: "", place: "" };
    return {
      id: e.id,
      period: buildPeriod(e.startYear, e.endYear, e.present, lang),
      role: t.role,
      place: t.place,
      admin: { languages: translatedCvLangs(e), shownLang: shown ?? lang, requestedLang: lang },
    };
  };

  return {
    education: entries.filter((e) => e.kind === "education").map(toEntry),
    jobs: entries.filter((e) => e.kind === "job").map(toEntry),
  };
}

/** Футер из черновика → формат компонента Footer */
export function resolveFooter(footer: AdminFooter, lang: Lang): FooterData {
  const shown = pickFooterLang(footer, lang);
  const t = shown ? footer.texts[shown]! : { eyebrow: "", titleStart: "", titleEm: "" };

  const mailText = footer.mail.text.trim();
  const mailUrl =
    footer.mail.linkMode === "custom"
      ? footer.mail.url.trim()
      : footer.mail.linkMode === "auto"
        ? buildAutoUrl("email", mailText)
        : "";

  return {
    eyebrow: t.eyebrow,
    titleStart: t.titleStart,
    titleEm: t.titleEm,
    mail: mailText ? { text: mailText, url: mailUrl } : undefined,
    admin: { languages: translatedFooterLangs(footer), shownLang: shown ?? lang, requestedLang: lang },
  };
}

/** Название сайта и значок */
export function resolveSite(site: AdminSite): SiteInfo {
  return {
    title: site.title.trim(),
    faviconUrl: site.favicon ? assetUrl(site.favicon.url) : "",
  };
}

/** Ссылка на старые проекты из черновика → формат секции проектов */
export function resolveOldProjects(op: AdminOldProjects | undefined, lang: Lang): OldProjects {
  if (!op) return { text: "", url: "" };

  const shown = pickOldProjectsLang(op, lang);
  const text = op.sameText ? (op.texts.pl ?? "").trim() : pickText(op.texts, lang);

  return {
    text,
    url: (op.url ?? "").trim(),
    admin: { languages: translatedOldProjectsLangs(op), shownLang: shown ?? lang, requestedLang: lang },
  };
}
