import type { CSSProperties } from "react";
import { pickLang, translatedLangs } from "../admin/language";
import { LANGS, type AdminProject, type Lang } from "../admin/types";
import { assetUrl } from "../utils/assets";
import { slugify } from "../utils/slug";
import { autoPhoneSize, clipPathOf, decorClip, decorEdge, decorFade, decorTransform, decorPhone, decorPhonePlace, slideLook } from "./slideLook";
import { backgroundStyle, backgroundTone, dividerView, parseColor, TEXT_DARK, TEXT_LIGHT } from "./look";
import type {
  BlockView,
  DecorView,
  ImageView,
  ProjectPageView,
  Slide,
  SlideImage,
  SlideView,
  SwitcherLook,
  SwitcherView,
} from "./types";

const ORDER: Lang[] = ["pl", "en", "uk"];

const round = (n: number) => Math.round(n * 10) / 10;
/** Точка фокуса картинки в виде CSS object-position (то же, что на главной) */
const focusToPosition = (img: { x: number; y: number }) => `${round(img.x)}% ${round(img.y)}%`;

/** Запасные языки: выбранный → польский → английский → украинский */
const withFallback = (lang: Lang): Lang[] => [lang, ...ORDER.filter((l) => l !== lang)];

function pickFrom<T>(map: Partial<Record<Lang, T>> | undefined, lang: Lang, isEmpty: (v: T) => boolean): T | undefined {
  if (!map) return undefined;
  for (const l of withFallback(lang)) {
    const v = map[l];
    if (v !== undefined && !isEmpty(v)) return v;
  }
  return undefined;
}

// ---------- Адреса ----------

/**
 * Адрес каждого проекта. Заданный вручную (project.slug) главнее; остальные берутся из названия.
 * Если два проекта получают одинаковый адрес, второму добавляется -2, -3 и т. д.
 */
export function assignSlugs(projects: AdminProject[]): Map<string, string> {
  const result = new Map<string, string>();
  const taken = new Set<string>();

  for (const p of projects) {
    const own = (p.slug ?? "").trim();
    if (own && !taken.has(own)) {
      result.set(p.id, own);
      taken.add(own);
    }
  }

  projects.forEach((p, i) => {
    if (result.has(p.id)) return;
    const lang = pickLang(p, "pl");
    const title = lang ? p.texts[lang]!.title : "";
    const base = slugify(title) || `project-${i + 1}`;
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    result.set(p.id, slug);
    taken.add(slug);
  });

  return result;
}

export function hasPage(project: AdminProject): boolean {
  return !!project.page && typeof project.page === "object";
}

// ---------- Языки ----------

/** Языки страницы. Если админ их не отметил, берём языки карточки */
export function pageLanguages(project: AdminProject): Lang[] {
  const own = (project.page?.languages ?? []).filter((l) => LANGS.includes(l));
  return own.length ? own : translatedLangs(project);
}

/** Язык, на котором показать страницу посетителю, выбравшему `requested` */
export function pickPageLang(project: AdminProject, requested: Lang): Lang | null {
  const langs = pageLanguages(project);
  return withFallback(requested).find((l) => langs.includes(l)) ?? null;
}

// ---------- Поиск проекта по адресу ----------

export interface FoundProject {
  project: AdminProject;
  slug: string;
  /** Открыли по старому адресу: нужно перейти на текущий */
  outdated: boolean;
}

export function findProject(projects: AdminProject[], slug: string): FoundProject | null {
  const slugs = assignSlugs(projects);
  for (const p of projects) {
    if (hasPage(p) && slugs.get(p.id) === slug) return { project: p, slug, outdated: false };
  }
  for (const p of projects) {
    if (hasPage(p) && (p.previousSlugs ?? []).includes(slug)) {
      return { project: p, slug: slugs.get(p.id)!, outdated: true };
    }
  }
  return null;
}

/** Админка: проект по адресу, даже если у него нет страницы (её можно создать) */
export function findAnyProject(projects: AdminProject[], slug: string): FoundProject | null {
  const slugs = assignSlugs(projects);
  const own = projects.find((p) => slugs.get(p.id) === slug);
  if (own) return { project: own, slug, outdated: false };
  const old = projects.find((p) => (p.previousSlugs ?? []).includes(slug));
  return old ? { project: old, slug: slugs.get(old.id)!, outdated: true } : null;
}

/**
 * Соседние проекты для блока «Poprzedni / Następny». Идём по кругу, проекты без страницы и скрытые пропускаются.
 * all: все проекты подряд (админка: так можно пройти по всем, в том числе ещё без страницы)
 */
export function neighbours(projects: AdminProject[], currentId: string, all = false) {
  const list = all ? projects : projects.filter((p) => !p.hidden && hasPage(p));
  const i = list.findIndex((p) => p.id === currentId);
  if (i < 0 || list.length < 2) return null;
  return {
    prev: list[(i - 1 + list.length) % list.length],
    next: list[(i + 1) % list.length],
  };
}

/** Название проекта на выбранном языке (с запасными языками) */
export function projectTitle(project: AdminProject, lang: Lang): string {
  const shown = pickLang(project, lang);
  return shown ? project.texts[shown]!.title : "";
}

// ---------- Данные для показа ----------

/** Как увеличивать картинки слайда: окно просмотра и (или) лупа */
interface ZoomMode {
  viewer: boolean;
  lens: boolean;
  slideId: string;
  /** Картинки без приближения при наведении / касании и без кружка «развернуть» (ключи imageKey) */
  noHover: Set<string>;
  noIcon: Set<string>;
}

/**
 * Приближение при наведении (на телефоне — у картинки посередине экрана) и кружок «развернуть» можно выключить
 * у отдельных картинок слайда. Сервер новых полей картинки не знает (отбросил бы их), поэтому списки картинок,
 * у которых это выключено, хранятся в опциях слайда: через запятую, по первым 8 символам id картинки
 * (24 картинки × 9 = 216 символов, сервер принимает строку опции до 500). Перестановка картинок их не ломает.
 */
export const NO_HOVER_KEY = "zNoHover";
export const NO_ICON_KEY = "zNoIcon";
export const imageKey = (id: string) => id.replace(/-/g, "").slice(0, 8);

export function imageKeySet(slide: Pick<Slide, "options">, key: string): Set<string> {
  const v = slide.options?.[key];
  return new Set(typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : []);
}

const clampNum = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

/** Номер слоя рисунка-декора (1–9): хранится в опциях слайда, чтобы сервер не менять */
export const DECOR_ORDER_KEY = "decorOrder";
export const DECOR_ORDER_MIN = 1;
export const DECOR_ORDER_MAX = 9;

export function decorOrder(slide: Pick<Slide, "options">): number {
  const v = slide.options?.[DECOR_ORDER_KEY];
  return typeof v === "number" && Number.isFinite(v)
    ? Math.round(Math.min(DECOR_ORDER_MAX, Math.max(DECOR_ORDER_MIN, v)))
    : DECOR_ORDER_MIN;
}

// Рисунок-декор на телефоне, края, прозрачность поверх текста: projectPage/slideLook.ts
export { DECOR_PHONE_KEY, decorPhone } from "./slideLook";
export type { DecorPhone } from "./slideLook";

/**
 * Рисунок-декор: x, y это центр рисунка в % слайда, size это ширина в % ширины слайда.
 * Слои всей страницы (слайды сами слоёв не создают, поэтому рисунок лежит над фонами любых слайдов):
 *   фоны слайдов → рисунки «под содержимым» (z 1–9) → содержимое (z 20) → разделители (21)
 *   → рисунки «над содержимым» (z 31–39) → первый экран (z 45, на него рисунки не заходят).
 * Внутри одного слоя выше рисунок с большим номером.
 */
function resolveDecor(slide: Slide): DecorView | null {
  const d = slide.decor;
  if (!d?.image?.url || slide.layout === COVER) return null;
  const layer = d.layer === "above" ? "above" : "below";
  const phone = decorPhone(slide);
  const size = clampNum(d.size, 30, 1, 500);
  const x = clampNum(d.x, 50, -100, 200);
  const y = clampNum(d.y, 50, -100, 200);
  // На телефоне (≤900px): «Auto» — то же место, ширина вдвое большей доли (экран в 3–4 раза уже), «Custom» — своё
  const p = phone === "custom" ? decorPhonePlace(slide) : { size: autoPhoneSize(size), x, y };
  return {
    src: assetUrl(d.image.url),
    layer,
    phone,
    fade: decorFade(slide) / 100,
    // Обёртка во весь слайд: слой рисунка (z-index) и обрезка по выбранным краям слайда
    boxStyle: {
      zIndex: (layer === "above" ? 30 : 0) + decorOrder(slide),
      // «Обрезать» — clip-path; «сдвинуть и уменьшить» — поправки ставит useDecorFit (data-fit на обёртке)
      clipPath: decorEdge(slide) === "cut" ? clipPathOf(decorClip(slide)) : undefined,
    },
    style: {
      "--d-x": `${x}%`,
      "--d-y": `${y}%`,
      "--d-w": `${size}%`,
      "--d-px": `${p.x}%`,
      "--d-py": `${p.y}%`,
      "--d-pw": `${p.size}%`,
      "--d-op": String(clampNum(d.opacity, 1, 0, 1)),
      transform: decorTransform(clampNum(d.rotate, 0, -360, 360)),
    } as CSSProperties,
  };
}

function resolveImage(img: SlideImage, lang: Lang, fallbackCredit: string, zoom?: ZoomMode): ImageView {
  const t = pickFrom(img.texts, lang, (v) => !v.title.trim() && !v.caption.trim() && !v.alt.trim());
  return {
    id: img.id,
    src: assetUrl(img.url),
    position: focusToPosition(img),
    w: img.w,
    h: img.h,
    title: t?.title.trim() ?? "",
    caption: t?.caption.trim() ?? "",
    alt: t?.alt.trim() || t?.title.trim() || "",
    credit: img.credit ?? fallbackCredit,
    viewer: !!zoom?.viewer && img.viewer?.on !== false,
    group: zoom ? img.viewer?.group?.trim() || `slide:${zoom.slideId}` : "",
    lens: zoom?.lens && img.lens ? clampNum(img.lensStrength, 2.5, 1.1, 8) : 0,
    hoverZoom: !zoom?.noHover.has(imageKey(img.id)),
    expandIcon: !zoom?.noIcon.has(imageKey(img.id)),
  };
}

/** id раскладки первого экрана (как COVER_LAYOUT в реестре; реестр отсюда не импортируем, чтобы не было цикла) */
const COVER = "cover";

/**
 * Главная картинка проекта в виде картинки слайда: её показывает первый экран без своей картинки
 * («Main image of the project» в редакторе). Тексты у неё пустые, подпись (alt) берётся из названия проекта.
 */
function mainAsSlideImage(project: AdminProject): SlideImage | null {
  if (!project.image) return null;
  return {
    ...project.image,
    lens: false,
    lensStrength: 2.5,
    viewer: { on: true, group: "" },
    credit: null,
    texts: {},
  };
}

/**
 * Картинка первого экрана страницы. У первого экрана без своей картинки это главная картинка проекта
 * (та же, что на карточке и, по умолчанию, на слайде главного экрана): поэтому переходы между ними
 * не смешивают две разные картинки
 */
export function pageCoverImage(project: AdminProject): { url: string; x: number; y: number } | undefined {
  const slides = project.page?.slides ?? [];
  const first = slides[0];
  if (first?.layout === COVER) return first.images[0] ?? project.image ?? undefined;
  return slides.find((s) => s.images.length > 0)?.images[0];
}

function resolveSlide(slide: Slide, lang: Lang, fallbackCredit: string, main: SlideImage | null): SlideView {
  // Первый экран без своей картинки показывает главную картинку проекта
  const cover = slide.layout === COVER;
  const images = cover && slide.images.length === 0 && main ? [main] : slide.images;
  // У первого экрана нет ни увеличения, ни анимации появления: его картинка участвует в «полёте» с главной
  const zoom: ZoomMode | undefined = cover
    ? undefined
    : {
        // Лупа работает только в окне-карусели, поэтому «lens» (из старых версий) тоже открывает окно
        viewer: slide.magnify === "viewer" || slide.magnify === "lens" || slide.magnify === "both",
        lens: slide.magnify === "lens" || slide.magnify === "both",
        slideId: slide.id,
        noHover: imageKeySet(slide, NO_HOVER_KEY),
        noIcon: imageKeySet(slide, NO_ICON_KEY),
      };
  const blocks: BlockView[] = slide.blocks.map((b) => {
    const t = pickFrom(b.texts, lang, (v) => !v.title.trim() && !v.body.trim());
    return { id: b.id, role: b.role, title: t?.title.trim() ?? "", body: t?.body.trim() ?? "" };
  });

  return {
    id: slide.id,
    layout: slide.layout,
    options: slide.options,
    showTitles: slide.show.titles,
    showCaptions: slide.show.captions,
    images: images.map((img) => resolveImage(img, lang, fallbackCredit, zoom)),
    blocks,
    background: backgroundStyle(slide.background),
    tone: backgroundTone(slide.background),
    dividers: (slide.dividers ?? []).slice(0, 4).map(dividerView),
    decor: resolveDecor(slide),
    look: slideLook(slide),
    anim: cover ? "none" : slide.anim || "none",
    lensSecondClick: slide.lensSecondClick === "close" ? "close" : "fullscreen",
  };
}

export function resolvePage(project: AdminProject, slug: string, requested: Lang): ProjectPageView | null {
  const page = project.page;
  const shown = pickPageLang(project, requested);
  if (!page || !shown) return null;

  const meta = project.texts[pickLang(project, shown) ?? shown];
  const credit = page.defaultCredit || project.credit;

  const menu = page.slides.flatMap((s) => {
    if (!s.menu?.enabled) return [];
    const label = pickFrom(s.menu.label, shown, (v) => !v.trim())?.trim();
    return label ? [{ id: s.id, label }] : [];
  });

  return {
    projectId: project.id,
    slug,
    title: meta?.title ?? "",
    type: meta?.type ?? "",
    year: project.year,
    location: meta?.location ?? "",
    shownLang: shown,
    slides: page.slides.map((s) => resolveSlide(s, shown, credit, mainAsSlideImage(project))),
    menu,
    background: backgroundStyle(page.background),
    tone: backgroundTone(page.background),
    scrollToSlide: page.viewer?.scrollToSlide !== false,
    cover: coverOf(project),
    switcher: switcherView(page.switcher),
  };
}

/**
 * Блок «предыдущий / следующий проект»: свой фон и цвет текста и линий.
 * Цвет не задан: светлый на тёмном фоне, тёмный на светлом. Кнопка под курсором заливается цветом текста,
 * её текст тогда цвета --pp-switch-ink (противоположный тон)
 */
function switcherView(look: SwitcherLook | null | undefined): SwitcherView | null {
  if (!look) return null;
  const bg = look.background && look.background.type !== "none" ? look.background : null;
  const own = look.color && parseColor(look.color) ? look.color.trim() : "";
  const tone = backgroundTone(bg);
  const ink = own || (tone === "dark" ? TEXT_LIGHT : tone === "light" ? TEXT_DARK : "");
  if (!bg && !ink) return null;
  const style: Record<string, string | number | undefined> = { ...(backgroundStyle(bg) as Record<string, string | number | undefined>) };
  if (ink) {
    const inkIsDark = backgroundTone({ type: "color", color: ink }) === "dark";
    style.color = ink;
    style["--color-text-main"] = ink;
    style["--color-text-muted"] = `color-mix(in srgb, ${ink} 70%, transparent)`;
    style["--pp-line"] = `color-mix(in srgb, ${ink} 30%, transparent)`;
    style["--pp-switch-border"] = `color-mix(in srgb, ${ink} 35%, transparent)`;
    style["--pp-switch-ink"] = inkIsDark ? "#f2f0ea" : "#20221e";
  }
  return { style: style as CSSProperties, filled: !!bg };
}

/** Первая картинка страницы вместе с точкой фокуса: переход с главной «вырастает» именно в неё */
export function coverViewOf(project: AdminProject): { src: string; position: string } | undefined {
  const img = pageCoverImage(project);
  return img ? { src: assetUrl(img.url), position: focusToPosition(img) } : undefined;
}

/** Адрес первой картинки страницы: её подгружаем заранее */
export function coverOf(project: AdminProject): string | undefined {
  const img = pageCoverImage(project);
  return img ? assetUrl(img.url) : undefined;
}
