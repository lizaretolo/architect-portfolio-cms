/**
 * Операции со страницами проектов в админке: создание страницы, новые слайды, смена раскладки, адрес (slug).
 * Всё здесь чистые функции: на вход черновик, на выход новая версия.
 */
import { COVER_LAYOUT, getLayout } from "../projectPage/layouts/registry";
import { assignSlugs, hasPage, imageKey, imageKeySet, NO_HOVER_KEY, NO_ICON_KEY } from "../projectPage/resolve";
import type { BlockRole, ProjectPage, Slide, SlideImage, TextBlock } from "../projectPage/types";
import { isValidSlug, SLUG_MAX } from "../utils/slug";
import { uid } from "./ids";
import { translatedLangs } from "./language";
import type { AdminImage, AdminProject, Lang } from "./types";

/** Столько прежних адресов принимает сервер */
export const MAX_PREVIOUS_SLUGS = 20;
/** Столько слайдов принимает сервер */
export const MAX_SLIDES = 60;

export type PageStart = "template" | "empty";

// ---------- Картинки, блоки, слайды ----------

/** Картинка слайда из обычной картинки (файл, адрес или картинка проекта). Новый id: картинки не связаны */
export function toSlideImage(src: AdminImage, langs: Lang[] = []): SlideImage {
  const texts: SlideImage["texts"] = {};
  for (const l of langs) texts[l] = { title: "", caption: "", alt: "" };
  return {
    id: uid(),
    url: src.url,
    ...(src.file ? { file: src.file } : {}),
    x: src.x,
    y: src.y,
    lens: false,
    lensStrength: 2.5,
    viewer: { on: true, group: "" },
    credit: null,
    texts,
  };
}

export function newBlock(role: BlockRole, langs: Lang[], make?: (l: Lang) => { title: string; body: string }): TextBlock {
  const texts: TextBlock["texts"] = {};
  for (const l of langs) texts[l] = make ? make(l) : { title: "", body: "" };
  return { id: uid(), role, texts };
}

/** Опции раскладки: недостающие получают значения по умолчанию, лишние (от прежней раскладки) остаются */
function withDefaultOptions(layoutId: string, options: Slide["options"]): Slide["options"] {
  const out = { ...options };
  for (const o of getLayout(layoutId).options) {
    if (out[o.key] === undefined || !o.values.includes(out[o.key] as string | number)) out[o.key] = o.default;
  }
  return out;
}

/** У раскладки есть все нужные блоки: недостающие добавляются пустыми, ничего не удаляется */
function withRequiredBlocks(layoutId: string, blocks: TextBlock[], langs: Lang[]): TextBlock[] {
  const out = [...blocks];
  for (const def of getLayout(layoutId).blocks) {
    if (!out.some((b) => b.role === def.role)) out.push(newBlock(def.role, langs));
  }
  return out;
}

export function newSlide(layoutId: string, langs: Lang[]): Slide {
  const layout = getLayout(layoutId);
  return {
    id: uid(),
    layout: layout.id === "fallback" ? layoutId : layout.id,
    options: withDefaultOptions(layoutId, {}),
    show: { titles: false, captions: false },
    images: [],
    blocks: withRequiredBlocks(layoutId, [], langs),
    magnify: layout.images.max > 0 ? "viewer" : "none",
    lensSecondClick: "fullscreen",
    background: null,
    dividers: [],
    decor: null,
    anim: "none",
  };
}

// ---------- Первый экран ----------

/** Первый экран (cover): есть у каждой страницы, всегда первый слайд, его нельзя перемещать, дублировать и удалять */
export const isCover = (slide: Slide | undefined) => slide?.layout === COVER_LAYOUT;

/**
 * Первый экран страницы. Без своей картинки (images пустой) он показывает главную картинку проекта: так по умолчанию.
 * Тогда карточка на главной, слайд главного экрана и первый экран показывают одну и ту же картинку, и при переходе
 * она просто летит на место, без наложения двух разных картинок. Свою картинку можно выбрать в редакторе слайда
 */
export function coverSlide(_p: AdminProject, langs: Lang[]): Slide {
  return newSlide(COVER_LAYOUT, langs);
}

/** Первый экран показывает главную картинку проекта (своей картинки нет) */
export const usesMainImage = (slide: Slide) => isCover(slide) && slide.images.length === 0;

/**
 * Страница, у которой первый слайд это первый экран. Если первый экран стоит не первым, он переносится наверх;
 * если его нет совсем, создаётся из главной картинки проекта.
 */
export function withCover(page: ProjectPage, p: AdminProject): ProjectPage {
  if (isCover(page.slides[0])) return page;
  const i = page.slides.findIndex(isCover);
  if (i > 0) return { ...page, slides: [page.slides[i], ...page.slides.filter((_, k) => k !== i)] };
  return { ...page, slides: [coverSlide(p, pageLangs(page, p)), ...page.slides] };
}

const pageLangs = (page: ProjectPage, p: AdminProject) => (page.languages.length ? page.languages : translatedLangs(p));

/** Место для нового слайда: не выше первого экрана */
export const insertIndex = (slides: Slide[], at: number) => Math.max(isCover(slides[0]) ? 1 : 0, Math.min(at, slides.length));

/**
 * Другая раскладка: картинки и тексты сохраняются (лишние просто не показываются), опции дополняются.
 * Первый экран нельзя превратить в другой слайд, а обычный слайд в первый экран.
 */
export function changeLayout(slide: Slide, layoutId: string, langs: Lang[]): Slide {
  if (slide.layout !== layoutId && (isCover(slide) || layoutId === COVER_LAYOUT)) return slide;
  const layout = getLayout(layoutId);
  return {
    ...slide,
    layout: layoutId,
    options: withDefaultOptions(layoutId, slide.options),
    blocks: withRequiredBlocks(layoutId, slide.blocks, langs),
    magnify: slide.magnify === "none" && layout.images.max > 0 && slide.images.length === 0 ? "viewer" : slide.magnify,
  };
}

/** Копия слайда с новыми id (у слайда, картинок и блоков): id на странице не должны повторяться */
export function duplicateSlide(slide: Slide): Slide {
  const copy = JSON.parse(JSON.stringify({ ...slide, images: [] })) as Slide;
  // файл (ещё не загруженный) через JSON не копируется, поэтому картинки копируем отдельно
  const images = slide.images.map((img) => ({ ...img, id: uid(), texts: JSON.parse(JSON.stringify(img.texts)) }));
  // Списки картинок без приближения / без кружка ссылаются на id картинок: переводим на новые id
  const keyMap = new Map(slide.images.map((img, i) => [imageKey(img.id), imageKey(images[i].id)]));
  const options = { ...copy.options };
  for (const key of [NO_HOVER_KEY, NO_ICON_KEY]) {
    const list = [...imageKeySet(slide, key)].map((k) => keyMap.get(k)).filter(Boolean);
    if (list.length) options[key] = list.join(",");
    else delete options[key];
  }
  return {
    ...copy,
    id: uid(),
    options,
    images,
    blocks: copy.blocks.map((b) => ({ ...b, id: uid() })),
  };
}

/** Сколько картинок и блоков слайда раскладка не показывает */
export function hiddenContent(slide: Slide): { images: number; blocks: number } {
  const layout = getLayout(slide.layout);
  if (layout.id === "fallback") return { images: 0, blocks: 0 };
  const roles = new Set(layout.blocks.map((b) => b.role));
  const single = new Set(layout.blocks.filter((b) => !b.multiple).map((b) => b.role));
  const seen = new Set<BlockRole>();
  let blocks = 0;
  for (const b of slide.blocks) {
    if (!roles.has(b.role)) blocks++;
    else if (single.has(b.role)) {
      if (seen.has(b.role)) blocks++;
      seen.add(b.role);
    }
  }
  return { images: Math.max(0, slide.images.length - layout.images.max), blocks };
}

// ---------- Новая страница ----------

const L = (pl: string, en: string, uk: string): Record<Lang, string> => ({ pl, en, uk });
const ABOUT = L("O projekcie", "About the project", "Про проєкт");
const IDEA = L("Koncepcja", "Concept", "Концепція");
const FACTS = L("Dane projektu", "Project data", "Дані проєкту");
const GALLERY = L("Galeria", "Gallery", "Галерея");
const TYPE = L("Typ", "Type", "Тип");
const PLACE = L("Lokalizacja", "Location", "Локація");
const YEAR = L("Rok", "Year", "Рік");

function menuFor(langs: Lang[], label: Record<Lang, string>): Slide["menu"] {
  const out: Partial<Record<Lang, string>> = {};
  for (const l of langs) out[l] = label[l];
  return { enabled: true, label: out };
}

/**
 * Новая страница проекта.
 * template: первый экран, «О проекте», картинки с текстом, данные проекта, галерея. Заголовки и данные
 *           берутся из карточки проекта, тексты остаются пустыми (их пишет админ, примерного текста нет).
 * empty:    только первый экран с главной картинкой проекта.
 */
export function buildPage(p: AdminProject, start: PageStart): ProjectPage {
  const langs = translatedLangs(p);
  const t = (l: Lang) => p.texts[l] ?? p.texts.pl ?? p.texts.en ?? p.texts.uk;
  const slides: Slide[] = [];

  slides.push(coverSlide(p, langs));

  if (start === "template") {
    const gallery = p.gallery.length ? p.gallery : p.image ? [p.image] : [];

    const about = newSlide("text", langs);
    about.blocks = [newBlock("heading", langs, (l) => ({ title: ABOUT[l], body: "" })), newBlock("text", langs)];
    about.menu = menuFor(langs, ABOUT);
    slides.push(about);

    if (gallery.length) {
      const media = newSlide("media-text", langs);
      media.options = { ...media.options, side: "right", ratio: "natural" };
      media.images = gallery.slice(0, 2).map((g) => toSlideImage(g, langs));
      media.blocks = [newBlock("heading", langs, (l) => ({ title: IDEA[l], body: "" })), newBlock("text", langs)];
      media.menu = menuFor(langs, IDEA);
      slides.push(media);
    }

    const facts = newSlide("facts", langs);
    facts.blocks = [
      newBlock("heading", langs, (l) => ({ title: FACTS[l], body: "" })),
      newBlock("fact", langs, (l) => ({ title: TYPE[l], body: t(l)?.type ?? "" })),
      newBlock("fact", langs, (l) => ({ title: PLACE[l], body: t(l)?.location ?? "" })),
      newBlock("fact", langs, (l) => ({ title: YEAR[l], body: p.year })),
    ];
    slides.push(facts);

    if (gallery.length) {
      const row = newSlide("row", langs);
      row.options = { columns: Math.min(3, gallery.length), ratio: gallery.length === 1 ? "natural" : "4:3" };
      row.images = gallery.map((g) => toSlideImage(g, langs));
      row.menu = menuFor(langs, GALLERY);
      slides.push(row);
    }
  }

  return {
    v: 1,
    languages: langs,
    defaultCredit: "",
    background: null,
    viewer: { scrollToSlide: true },
    slides,
  };
}

/**
 * Создаёт страницы проектам без страницы. Адрес каждого такого проекта записывается в slug явно:
 * после этого переименование проекта не меняет адрес страницы.
 */
export function withNewPages(projects: AdminProject[], ids: string[], start: PageStart): AdminProject[] {
  const slugs = assignSlugs(projects);
  const wanted = new Set(ids);
  return projects.map((p) =>
    wanted.has(p.id) && !hasPage(p)
      ? { ...p, slug: (p.slug ?? "").trim() || slugs.get(p.id) || "", page: buildPage(p, start) }
      : p
  );
}

// ---------- Адрес страницы ----------

/** Проблемы с адресом проекта `id`, если задать ему `candidate`. Пустой список: адрес можно сохранить */
export function slugProblems(projects: AdminProject[], id: string, candidate: string, previous: string[]): string[] {
  const out: string[] = [];
  const slug = candidate.trim();
  if (!slug) return ["The address is empty"];
  if (!isValidSlug(slug)) {
    out.push(`Use only small latin letters, digits and single dashes (max ${SLUG_MAX} characters)`);
    return out;
  }

  const others = projects.filter((p) => p.id !== id);
  const title = (p: AdminProject) => {
    const l = translatedLangs(p)[0];
    return (l && p.texts[l]?.title) || "another project";
  };

  // Адреса остальных проектов до и после изменения. «До» важно: адрес из названия у другого проекта
  // молча получил бы -2, и его опубликованные ссылки сломались бы
  const before = assignSlugs(projects);
  const current = assignSlugs(projects.map((p) => (p.id === id ? { ...p, slug } : p)));
  const taken = others.find((p) => before.get(p.id) === slug || current.get(p.id) === slug);
  if (taken) out.push(`“${title(taken)}” already uses this address`);

  const old = others.find((p) => (p.previousSlugs ?? []).includes(slug));
  if (old) out.push(`This is an old address of “${title(old)}”: links to it lead there. Remove it there first`);

  for (const prev of previous) {
    const owner = others.find((p) => current.get(p.id) === prev);
    if (owner) out.push(`Old address “${prev}” is now the address of “${title(owner)}”. Remove it from the list`);
  }
  return out;
}

/**
 * Новый адрес проекта. Прежний адрес уходит в previousSlugs (по нему старые ссылки перенаправляют на новый),
 * если страница с ним уже была опубликована. Возврат к одному из прежних адресов убирает его из списка.
 */
export function applySlug(project: AdminProject, slug: string, currentSlug: string, published: boolean): AdminProject {
  const next = slug.trim();
  let previous = (project.previousSlugs ?? []).filter((s) => s !== next);
  if (published && currentSlug && currentSlug !== next && !previous.includes(currentSlug)) {
    previous = [currentSlug, ...previous];
  }
  return { ...project, slug: next, previousSlugs: previous.slice(0, MAX_PREVIOUS_SLUGS) };
}
