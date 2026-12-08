import { HERO_ICON_NAMES, type HeroIconName } from "../components/ui/HeroIcon";
import type {
  Background,
  BlockRole,
  BlockText,
  Decor,
  Divider,
  Magnify,
  ProjectPage,
  Slide,
  SlideImage,
  SlideImageText,
  SlideMenu,
  SwitcherLook,
  TextBlock,
} from "../projectPage/types";
import { uid } from "./ids";
import {
  HERO_FEATURE_COUNT,
  LANGS,
  type AdminDocument,
  type AdminHeroSlide,
  type AdminImage,
  type AdminProject,
  type HeroFeatureText,
  type HeroSlideText,
  type Lang,
} from "./types";

/** Иконки по умолчанию для блоков слайда */
export const DEFAULT_HERO_ICONS: HeroIconName[] = ["sun", "cube", "eye"];

const str = (v: unknown): string => (typeof v === "string" ? v : "");

const isIcon = (v: unknown): v is HeroIconName => HERO_ICON_NAMES.includes(v as HeroIconName);

export const emptyFeature = (): HeroFeatureText => ({ title: "", text: "" });

export const emptySlideText = (): HeroSlideText => ({
  tag: "",
  project: "",
  title: "",
  description: "",
  features: Array.from({ length: HERO_FEATURE_COUNT }, emptyFeature),
});

function normalizeImage(v: unknown): AdminImage | null {
  if (!v || typeof v !== "object") return null;
  const img = v as Partial<AdminImage>;
  if (typeof img.url !== "string" || !img.url) return null;
  return {
    ...img,
    id: str(img.id) || uid(),
    url: img.url,
    x: typeof img.x === "number" ? img.x : 50,
    y: typeof img.y === "number" ? img.y : 50,
  };
}

function normalizeSlideText(v: unknown): HeroSlideText {
  const t = (v && typeof v === "object" ? v : {}) as Partial<HeroSlideText>;
  const given = Array.isArray(t.features) ? t.features : [];
  return {
    tag: str(t.tag),
    project: str(t.project),
    title: str(t.title),
    description: str(t.description),
    // всегда ровно три блока: лишние отбрасываются, недостающие остаются пустыми
    features: Array.from({ length: HERO_FEATURE_COUNT }, (_, i) => {
      const f = (given[i] && typeof given[i] === "object" ? given[i] : {}) as Partial<HeroFeatureText>;
      return { title: str(f.title), text: str(f.text) };
    }),
  };
}

function normalizeSlide(v: unknown): AdminHeroSlide {
  const s = (v && typeof v === "object" ? v : {}) as Partial<AdminHeroSlide>;
  const given = Array.isArray(s.icons) ? s.icons : [];
  const rawTexts = (s.texts && typeof s.texts === "object" ? s.texts : {}) as Record<string, unknown>;

  const texts: Partial<Record<Lang, HeroSlideText>> = {};
  for (const l of LANGS) {
    if (rawTexts[l]) texts[l] = normalizeSlideText(rawTexts[l]);
  }

  return {
    id: str(s.id) || uid(),
    image: normalizeImage(s.image),
    icons: Array.from({ length: HERO_FEATURE_COUNT }, (_, i) => (isIcon(given[i]) ? given[i] : DEFAULT_HERO_ICONS[i])),
    texts,
    ...(str(s.projectId) ? { projectId: str(s.projectId) } : {}),
  };
}

// ---------- Страницы проектов ----------

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);

const MAGNIFY: Magnify[] = ["none", "viewer", "lens", "both"];
const ROLES: BlockRole[] = ["heading", "text", "column", "fact", "quote"];

function perLang<T>(v: unknown, make: (raw: unknown) => T): Partial<Record<Lang, T>> {
  const out: Partial<Record<Lang, T>> = {};
  if (!isObj(v)) return out;
  for (const l of LANGS) if (v[l] !== undefined && v[l] !== null) out[l] = make(v[l]);
  return out;
}

function normalizeSlideImage(v: unknown): SlideImage | null {
  const base = normalizeImage(v);
  if (!base) return null;
  const raw = v as Record<string, unknown>;
  const viewer = isObj(raw.viewer) ? raw.viewer : {};
  return {
    ...base,
    w: typeof raw.w === "number" ? raw.w : undefined,
    h: typeof raw.h === "number" ? raw.h : undefined,
    lens: bool(raw.lens, false),
    lensStrength: Math.min(8, Math.max(1.1, num(raw.lensStrength, 2.5))),
    viewer: { on: bool(viewer.on, true), group: str(viewer.group) },
    credit: typeof raw.credit === "string" ? raw.credit : null,
    texts: perLang<SlideImageText>(raw.texts, (t) => {
      const o = isObj(t) ? t : {};
      return { title: str(o.title), caption: str(o.caption), alt: str(o.alt) };
    }),
  };
}

function normalizeBlock(v: unknown): TextBlock | null {
  if (!isObj(v)) return null;
  return {
    id: str(v.id) || uid(),
    role: ROLES.includes(v.role as BlockRole) ? (v.role as BlockRole) : "text",
    texts: perLang<BlockText>(v.texts, (t) => {
      const o = isObj(t) ? t : {};
      return { title: str(o.title), body: str(o.body) };
    }),
  };
}

/** Фон с заполненными полями выбранного типа (у старых или неполных данных подставляются значения по умолчанию) */
export function normalizeBackground(v: unknown): Background | null {
  if (!isObj(v) || typeof v.type !== "string") return null;
  switch (v.type) {
    case "none":
      return { type: "none" };
    case "color":
      return { type: "color", color: str(v.color) || "#f2f0ea" };
    case "gradient": {
      const stops = (Array.isArray(v.stops) ? v.stops : [])
        .filter(isObj)
        .map((s) => ({ color: str(s.color) || "#f2f0ea", pos: Math.min(100, Math.max(0, num(s.pos, 0))) }))
        .slice(0, 10);
      if (stops.length < 2) return null;
      return { type: "gradient", angle: num(v.angle, 180), stops };
    }
    case "pattern":
      return {
        type: "pattern",
        id: str(v.id) || "grid",
        color: str(v.color) || "#242621",
        bg: str(v.bg) || "#f2f0ea",
        scale: Math.min(20, Math.max(0.05, num(v.scale, 1))),
        opacity: Math.min(1, Math.max(0, num(v.opacity, 0.2))),
      };
    case "image": {
      const image = normalizeImage(v.image);
      if (!image) return null;
      const fit = v.fit === "contain" || v.fit === "tile" ? v.fit : "cover";
      return {
        type: "image",
        image,
        fit,
        overlay: str(v.overlay),
        overlayOpacity: Math.min(1, Math.max(0, num(v.overlayOpacity, 0))),
      };
    }
    default:
      // неизвестный тип из более новой версии: без фона
      return null;
  }
}

const SIDES: Divider["side"][] = ["top", "bottom", "left", "right"];

function normalizeDivider(v: unknown): Divider | null {
  if (!isObj(v)) return null;
  return {
    style: str(v.style) || "line",
    side: SIDES.includes(v.side as Divider["side"]) ? (v.side as Divider["side"]) : "bottom",
    color: str(v.color) || "#242621",
    width: Math.min(200, Math.max(0, num(v.width, 1))),
  };
}

function normalizeDecor(v: unknown): Decor | null {
  if (!isObj(v)) return null;
  const image = normalizeImage(v.image);
  if (!image) return null;
  const range = (x: unknown, fallback: number, min: number, max: number) => Math.min(max, Math.max(min, num(x, fallback)));
  return {
    image,
    size: range(v.size, 30, 1, 500),
    rotate: range(v.rotate, 0, -360, 360),
    opacity: range(v.opacity, 1, 0, 1),
    layer: v.layer === "above" ? "above" : "below",
    x: range(v.x, 50, -100, 200),
    y: range(v.y, 50, -100, 200),
  };
}

function normalizeOptions(v: unknown): Slide["options"] {
  const out: Slide["options"] = {};
  if (!isObj(v)) return out;
  for (const [k, val] of Object.entries(v)) {
    if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") out[k] = val;
  }
  return out;
}

function normalizePageSlide(v: unknown): Slide | null {
  if (!isObj(v)) return null;
  const show = isObj(v.show) ? v.show : {};
  const menu: SlideMenu | undefined = isObj(v.menu)
    ? {
        enabled: bool(v.menu.enabled, false),
        label: perLang<string>(v.menu.label, (x) => str(x)),
      }
    : undefined;

  return {
    id: str(v.id) || uid(),
    layout: str(v.layout) || "text",
    options: normalizeOptions(v.options),
    show: { titles: bool(show.titles, false), captions: bool(show.captions, false) },
    images: (Array.isArray(v.images) ? v.images : []).map(normalizeSlideImage).filter((x): x is SlideImage => !!x),
    blocks: (Array.isArray(v.blocks) ? v.blocks : []).map(normalizeBlock).filter((x): x is TextBlock => !!x),
    ...(menu ? { menu } : {}),
    magnify: MAGNIFY.includes(v.magnify as Magnify) ? (v.magnify as Magnify) : "none",
    lensSecondClick: v.lensSecondClick === "close" ? "close" : "fullscreen",
    background: normalizeBackground(v.background),
    dividers: (Array.isArray(v.dividers) ? v.dividers : [])
      .map(normalizeDivider)
      .filter((x): x is Divider => !!x)
      .slice(0, 4),
    decor: normalizeDecor(v.decor),
    anim: str(v.anim) || "none",
  };
}

/** Вид блока переключения проектов. Ни фона, ни цвета: null (блок как обычно) */
function normalizeSwitcher(v: unknown): SwitcherLook | null {
  if (!isObj(v)) return null;
  const background = normalizeBackground(v.background);
  const color = str(v.color).trim();
  if ((!background || background.type === "none") && !color) return null;
  return { background: background && background.type !== "none" ? background : null, color };
}

/** Страница проекта из документа. Нет страницы или она повреждена: null (ссылок на неё нет) */
export function normalizePage(v: unknown): ProjectPage | null {
  if (!isObj(v)) return null;
  const viewer = isObj(v.viewer) ? v.viewer : {};
  const langs = (Array.isArray(v.languages) ? v.languages : []).filter((l): l is Lang => LANGS.includes(l as Lang));
  return {
    v: num(v.v, 1),
    languages: LANGS.filter((l) => langs.includes(l)),
    defaultCredit: str(v.defaultCredit),
    background: normalizeBackground(v.background),
    viewer: { scrollToSlide: bool(viewer.scrollToSlide, true) },
    switcher: normalizeSwitcher(v.switcher),
    slides: (Array.isArray(v.slides) ? v.slides : []).map(normalizePageSlide).filter((x): x is Slide => !!x),
  };
}

function normalizeProject(p: AdminProject): AdminProject {
  return {
    ...p,
    cardImage: normalizeImage(p.cardImage),
    slug: str(p.slug),
    previousSlugs: (Array.isArray(p.previousSlugs) ? p.previousSlugs : []).filter((x): x is string => typeof x === "string" && !!x),
    page: normalizePage(p.page),
  };
}

/**
 * Приводит документ с сервера к виду, с которым работает фронтенд.
 * Старые версии из истории открываются без ошибок: вместо отсутствующего списка слайдов
 * главного экрана появляется пустой список, у проекта без страницы page = null, без адреса slug = "".
 */
export function normalizeDocument(doc: AdminDocument): AdminDocument {
  const projects = Array.isArray(doc.projects) ? doc.projects.map(normalizeProject) : doc.projects;
  if (!doc.hero) return { ...doc, projects };
  const raw: unknown = (doc.hero as { slides?: unknown }).slides;
  const slides = Array.isArray(raw)
    ? raw
        .filter(Boolean)
        .map(normalizeSlide)
        .map((s) => usesProjectMainImage(s, Array.isArray(projects) ? projects : []))
    : [];
  return { ...doc, projects, hero: { ...doc.hero, slides } };
}

/**
 * Слайд главного экрана с «Main image of the project».
 * Сервер хранит у слайда копию главной картинки проекта (картинка у слайда обязательна, см. withHeroMainImages),
 * а редактор и сайт работают со слайдом без своей картинки (image = null): тогда показывается главная картинка
 * проекта, и если её сменить, слайд меняется вместе с ней. Копию узнаём по адресу картинки.
 */
function usesProjectMainImage(slide: AdminHeroSlide, projects: AdminProject[]): AdminHeroSlide {
  if (!slide.projectId || !slide.image) return slide;
  const main = projects.find((p) => p.id === slide.projectId)?.image;
  return main && main.url === slide.image.url ? { ...slide, image: null } : slide;
}

/**
 * Перед сохранением: слайдам главного экрана с «Main image of the project» (image = null и выбран проект)
 * записываем копию текущей главной картинки проекта. Так документ проходит проверку сервера (картинка слайда
 * обязательна), а на сайте слайд и страница проекта показывают одну и ту же картинку
 */
export function withHeroMainImages(doc: AdminDocument): AdminDocument {
  if (!doc.hero) return doc;
  let changed = false;
  const slides = doc.hero.slides.map((s) => {
    if (s.image || !s.projectId) return s;
    const main = doc.projects.find((p) => p.id === s.projectId)?.image;
    if (!main) return s;
    changed = true;
    return { ...s, image: { ...main, id: uid() } };
  });
  return changed ? { ...doc, hero: { ...doc.hero, slides } } : doc;
}
