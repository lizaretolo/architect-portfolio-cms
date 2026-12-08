import type { NavigateFunction } from "react-router-dom";
import { getCachedSite } from "../hooks/useSiteDocument";
import { coverViewOf, findProject } from "../projectPage/resolve";
import { imageKey } from "./images";

/**
 * Переходы по сайту без перезагрузки страницы.
 *
 * SiteLink и карусель находятся вне React-роутера, поэтому RouterBridge передаёт сюда
 * функцию navigate. Для страницы проекта действует единая точка входа goToProject():
 * здесь же подключается анимация «картинка вырастает» (View Transitions API).
 */
let routerNavigate: NavigateFunction | null = null;
let pendingResolve: (() => void) | null = null;

export function setRouterNavigate(fn: NavigateFunction) {
  routerNavigate = fn;
}

/** RouterBridge вызывает это, когда новая страница уже в DOM: анимация может заканчиваться */
export function notifyRouteCommitted() {
  const done = pendingResolve;
  pendingResolve = null;
  done?.();
}

/** Внутренний адрес сайта (/…): открывается без перезагрузки */
export const isInternalPath = (href: string) => href.startsWith("/") && !href.startsWith("//");

export function navigateTo(href: string) {
  if (routerNavigate) routerNavigate(href);
  else window.location.assign(href);
}

type ViewTransitionLike = { finished?: Promise<unknown>; skipTransition?: () => void };
type DocWithTransitions = Document & {
  startViewTransition?: (cb: () => Promise<void> | void) => ViewTransitionLike | undefined;
};

const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Имя общего элемента: картинка проекта на главной «превращается» в первый экран страницы */
export const COVER_TRANSITION_NAME = "project-cover";

/** Код страницы проекта грузится один раз; тот же промис использует lazy() в main.tsx */
let projectPageModule: Promise<unknown> | null = null;
export function loadProjectPage() {
  projectPageModule ??= import("../pages/ProjectPage");
  return projectPageModule;
}

const TRANSITION_CLASS = "vt-active";

/**
 * Режимы перехода (оформление в transitions.css, выбирается через html[data-vt]):
 *  grow    картинка с главной вырастает в первый экран проекта;
 *  ungrow  обратно: первый экран уменьшается до картинки, с которой открывали проект;
 *  switch  соседний проект (переключатель): новая обложка проявляется на месте старой;
 *  home    остальное: мягкое растворение одной страницы в другую.
 */
type Mode = "grow" | "ungrow" | "switch" | "home";

const DARK_BG = "#20221e";
const PROJECT_PREFIX = "/project/";

const norm = (p: string) => {
  try {
    return decodeURIComponent(p);
  } catch {
    return p;
  }
};
const isProjectPath = (p: string) => p.startsWith(PROJECT_PREFIX);

/* ---------- Запоминаем, откуда открыли проект, и положение прокрутки страниц ---------- */

type OriginKind = "card" | "carousel" | "hero";
interface Origin {
  kind: OriginKind;
  /** Для карусели: номер картинки, которая была в центре */
  index?: number;
}
const origins = new Map<string, Origin>();

let currentPath = typeof window !== "undefined" ? window.location.pathname : "/";
const scrollByPath = new Map<string, number>();

/** RouterBridge сообщает, какая страница сейчас показана */
export function setCurrentPath(p: string) {
  currentPath = p;
}
export function savedScroll(p: string) {
  return scrollByPath.get(norm(p)) ?? 0;
}
if (typeof window !== "undefined") {
  window.addEventListener(
    "scroll",
    () => {
      // Во время смены адреса location уже новый, а currentPath ещё старый: такую прокрутку не записываем
      if (norm(window.location.pathname) === norm(currentPath)) scrollByPath.set(norm(currentPath), window.scrollY);
    },
    { passive: true }
  );
}

/** Прокрутку возвращаем сами (браузер делает это раньше, чем появится нужная страница) */
let manualScroll = false;
function ensureManualScroll() {
  if (manualScroll) return;
  manualScroll = true;
  try {
    window.history.scrollRestoration = "manual";
  } catch {
    /* не страшно */
  }
}

/** Карусель закрывалась переходом на проект: при возврате она открывается на той же картинке */
let restoreViewer: { href: string; index: number } | null = null;
export function peekRestoredViewer(href: string): number | null {
  return restoreViewer && norm(restoreViewer.href) === norm(href) ? restoreViewer.index : null;
}

function originOf(el: Element): Origin | null {
  const slide = el.closest(".cf-slide");
  if (slide?.parentElement) return { kind: "carousel", index: Array.from(slide.parentElement.children).indexOf(slide) };
  if (el.closest(".hero-slide")) return { kind: "hero" };
  if (el.closest(".project-card")) return { kind: "card" };
  return null;
}

/** Достаточная часть элемента на экране: иначе анимировать его бессмысленно */
function mostlyVisible(el: Element, share = 0.4) {
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  const h = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
  const w = Math.min(r.right, window.innerWidth) - Math.max(r.left, 0);
  return h > 0 && w > 0 && (h * w) / (r.width * r.height) >= share;
}

function cardImage(href: string): HTMLElement | null {
  for (const a of document.querySelectorAll<HTMLElement>("a[data-href]")) {
    if (norm(a.dataset.href ?? "") !== norm(href)) continue;
    const img = a.querySelector<HTMLElement>("img");
    if (img && mostlyVisible(img)) return img;
  }
  return null;
}

function returnSource(origin: Origin, href: string): HTMLElement | null {
  const el =
    origin.kind === "carousel"
      ? document.querySelector<HTMLElement>(".cf-slide.is-active img")
      : origin.kind === "hero"
        ? document.querySelector<HTMLElement>(".hero-slide:not(.is-leaving) img")
        : cardImage(href);
  return el && mostlyVisible(el) ? el : null;
}

/**
 * «Вперёд» в браузере на страницу проекта: картинка, из которой её открыли бы кликом и которая сейчас на экране.
 * Сначала окно-карусель (оно поверх всего), потом слайд главного экрана с этим проектом, потом карточка.
 */
function forwardSource(href: string): HTMLImageElement | null {
  const n = norm(href);
  const box = document.querySelector<HTMLElement>(".cf-root:not(.pg-root)");
  if (box) {
    // Открыта карусель другого проекта: она закрывает всё остальное, лететь неоткуда
    if (norm(box.dataset.projectHref ?? "") !== n) return null;
    const img = box.querySelector<HTMLImageElement>(".cf-slide.is-active img");
    return img && mostlyVisible(img) ? img : null;
  }
  for (const link of document.querySelectorAll<HTMLElement>(".hero-slide:not(.is-leaving) .hero-project-link")) {
    if (norm(link.dataset.href ?? "") !== n) continue;
    const img = link.closest(".hero-slide")?.querySelector<HTMLImageElement>("img");
    if (img && mostlyVisible(img, 0.3)) return img;
  }
  const card = cardImage(href);
  return card instanceof HTMLImageElement ? card : null;
}

/**
 * У картинки главного экрана и первого экрана проекта идёт бесконечный медленный зум (heroZoom).
 * Летящая копия садится без зума, а настоящая картинка к этому времени уже чуть приближена: при подмене был заметен
 * «щелчок». Перед подменой зум начинается заново, с масштаба 1, и картинки совпадают точно.
 */
function restartZoom(img: Element | null | undefined) {
  if (!img || typeof img.getAnimations !== "function") return;
  for (const a of img.getAnimations()) {
    if ((a as CSSAnimation).animationName === "heroZoom") a.currentTime = 0;
  }
}

/** Цвет фона вокруг картинки: берём у ближайшего предка с непрозрачным фоном */
function surroundColor(el: Element | null): string {
  for (let n: Element | null = el; n; n = n.parentElement) {
    const c = getComputedStyle(n).backgroundColor;
    if (c && c !== "transparent" && !/rgba?\(\s*0,\s*0,\s*0,\s*0\s*\)/.test(c)) return c;
  }
  return DARK_BG;
}

/** Ждём, пока картинки, которые видны на экране, будут готовы (не дольше 0,8 с) */
async function settleImages() {
  const pending = Array.from(document.images)
    .filter((img) => img.src && mostlyVisible(img, 0.05))
    .map((img) => (img.decode ? img.decode().catch(() => undefined) : Promise.resolve()));
  if (pending.length === 0) return;
  await Promise.race([Promise.all(pending), new Promise((r) => window.setTimeout(r, 800))]);
}

/** Блокирует прокрутку на время анимации; жесты, сделанные в это время, не откладываются и после неё не срабатывают */
function lockScroll(): () => void {
  const stop = (e: Event) => e.preventDefault();
  const onKey = (e: KeyboardEvent) => {
    if (SCROLL_KEYS.has(e.key)) e.preventDefault();
  };
  window.addEventListener("wheel", stop, { passive: false });
  window.addEventListener("touchmove", stop, { passive: false });
  window.addEventListener("keydown", onKey);
  return () => {
    window.removeEventListener("wheel", stop);
    window.removeEventListener("touchmove", stop);
    window.removeEventListener("keydown", onKey);
  };
}

/* ---------- «Полёт» картинки: одна картинка плавно меняет рамку ---------- */
/*
 * Для перехода между главной и первым экраном проекта картинка не «перетекает» из одного снимка в другой
 * (из-за этого в середине анимации менялась обрезка и казалось, что картинку подменяют).
 * Вместо этого поверх страницы летит настоящая картинка в рамке, которая плавно меняет положение и размер:
 * object-fit: cover сам пересчитывает обрезку по ширине и высоте одновременно. В начале она совпадает с исходной картинкой,
 * в конце с конечной, поэтому подмены нет. Старая страница остаётся на месте, новая подставляется под картинкой, когда та закрыла экран.
 */

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
interface Pic {
  src: string;
  pos: string;
}
interface Flight {
  el: HTMLElement;
  imgs: HTMLImageElement[];
}

const FLY_MS = 850;
const FLY_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
let flying = false;

const canFly = () =>
  typeof Element !== "undefined" && typeof Element.prototype.animate === "function" && !prefersReducedMotion() && !!routerNavigate;

const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};
const boxCss = (b: Box) => ({
  left: `${b.left}px`,
  top: `${b.top}px`,
  width: `${b.width}px`,
  height: `${b.height}px`,
});
/** Ключ картинки для сравнения «та же ли это картинка»: любая уменьшенная копия = оригинал (utils/images.ts) */
const absUrl = (u: string) => {
  try {
    return imageKey(new URL(u, window.location.href).href);
  } catch {
    return u;
  }
};
const picOf = (img: HTMLImageElement): Pic => ({ src: img.currentSrc || img.src, pos: getComputedStyle(img).objectPosition });
const nextFrames = (n: number) =>
  new Promise<void>((resolve) => {
    const step = (left: number) => (left <= 0 ? resolve() : requestAnimationFrame(() => step(left - 1)));
    step(n);
  });

/** Рамка первого экрана проекта: измеряем по настоящему стилю страницы (в том числе на телефоне) */
function coverBox(): Box {
  const probe = document.createElement("div");
  probe.className = "pp-cover";
  Object.assign(probe.style, { position: "absolute", left: "0", top: "0", width: "100%", visibility: "hidden", pointerEvents: "none" });
  document.body.appendChild(probe);
  const r = probe.getBoundingClientRect();
  probe.remove();
  return { left: 0, top: 0, width: r.width, height: r.height };
}

function coverInfoFor(href: string): Pic | null {
  const doc = getCachedSite();
  if (!doc) return null;
  const found = findProject(doc.projects, norm(href.replace(PROJECT_PREFIX, "").split(/[?#]/)[0]));
  const cover = found ? coverViewOf(found.project) : undefined;
  return cover ? { src: cover.src, pos: cover.position } : null;
}

function makeFlight(from: Box, layers: Pic[]): Flight {
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  Object.assign(el.style, {
    position: "fixed",
    overflow: "hidden",
    zIndex: "85", // выше окна с каруселью (80), ниже меню и шапки
    pointerEvents: "none",
    background: DARK_BG,
    ...boxCss(from),
  });
  const imgs = layers.map((p, i) => {
    const im = document.createElement("img");
    im.alt = "";
    im.decoding = "async";
    Object.assign(im.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      objectFit: "cover",
      objectPosition: p.pos,
      // Верхний слой (конечная картинка) проявляется только в полёте (runFlight). Без этого, пока картинки декодировались,
      // он несколько кадров был виден целиком: «Zobacz projekt» на миг показывал другую картинку вместо картинки слайда
      opacity: i > 0 ? "0" : "1",
    });
    im.src = p.src;
    el.appendChild(im);
    return im;
  });
  document.body.appendChild(el);
  return { el, imgs };
}

const decodeAll = (imgs: HTMLImageElement[]) =>
  Promise.race([
    Promise.all(imgs.map((i) => (i.decode ? i.decode().catch(() => undefined) : Promise.resolve()))),
    new Promise((r) => window.setTimeout(r, 1500)),
  ]);

/** Рамка летит из from в to; если слоёв два, верхний (конечная картинка) плавно проявляется по пути */
function runFlight(fl: Flight, from: Box, to: Box, shadow?: "grow", startTransform?: string): Promise<unknown> {
  const frames: Keyframe[] = [
    { ...boxCss(from), ...(shadow ? { boxShadow: "0 1.5rem 5rem rgba(0,0,0,0.45)" } : {}) },
    { ...boxCss(to), ...(shadow ? { boxShadow: "0 0 0 rgba(0,0,0,0)" } : {}) },
  ];
  const box = fl.el.animate(frames, { duration: FLY_MS, easing: FLY_EASE, fill: "forwards" });
  // Картинка, у которой шёл медленный зум, начинает с того же увеличения и плавно приходит к обычному размеру
  if (startTransform && startTransform !== "none") {
    fl.imgs[0].animate([{ transform: startTransform }, { transform: "none" }], { duration: FLY_MS, easing: FLY_EASE, fill: "forwards" });
  }
  if (fl.imgs[1]) {
    fl.imgs[1].animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: FLY_MS * 0.55,
      delay: FLY_MS * 0.05,
      easing: "ease-in-out",
      fill: "both",
    });
  }
  return box.finished;
}

/**
 * Подпись на картинке карточки («Fot. …»): летящая картинка её перекрывала, и она пропадала или появлялась рывком.
 * Копия подписи едет внутри летящей рамки: при открытии плавно гаснет, при возврате проявляется, когда картинка почти встала.
 */
function addCredit(fl: Flight, parent: Element | null, mode: "out" | "in") {
  if (!parent || !parent.classList.contains("project-image")) return;
  const smalls = parent.querySelectorAll<HTMLElement>("small");
  if (smalls.length === 0) return;
  // Рамка получает тот же класс, поэтому подпись выглядит и стоит так же, как на карточке
  fl.el.classList.add("project-image");
  Object.assign(fl.el.style, { minHeight: "0", aspectRatio: "auto" });
  smalls.forEach((sm) => {
    const clone = sm.cloneNode(true) as HTMLElement;
    const op = parseFloat(getComputedStyle(sm).opacity) || 1;
    fl.el.appendChild(clone);
    if (mode === "out") {
      clone.animate([{ opacity: op }, { opacity: 0 }], { duration: 260, easing: "ease-out", fill: "forwards" });
    } else {
      clone.style.opacity = "0";
      clone.animate([{ opacity: 0 }, { opacity: op }], { duration: FLY_MS * 0.4, delay: FLY_MS * 0.55, easing: "ease-in", fill: "both" });
    }
  });
}

/**
 * Возврат в главный экран (hero): у картинки там приглушённый цвет (filter) и затемнение (.hero-slide::after).
 * У летящей картинки их нет, и раньше после посадки «серость» включалась рывком. Теперь цвет приглушается
 * по ходу полёта, а копия затемнения плавно проявляется во второй половине полёта: в конце картинка уже такая же,
 * как на месте, и подмена незаметна.
 */
function addHeroLook(fl: Flight, dest: HTMLElement, mode: "in" | "out" = "in") {
  // in: возврат в главный экран (вид приходит к концу полёта); out: открытие проекта (вид уходит в начале полёта)
  const filter = getComputedStyle(dest).filter;
  if (filter && filter !== "none") {
    for (const im of fl.imgs) {
      const frames = mode === "in" ? [{ filter: "none" }, { filter }] : [{ filter }, { filter: "none" }];
      im.animate(frames, { duration: mode === "in" ? FLY_MS : FLY_MS * 0.6, easing: "ease-in-out", fill: "both" });
    }
  }
  // Затемнение лежит в самом слайде (.hero-slide::after, globals.css)
  const host = dest.closest(".hero-slide");
  if (!host) return;
  const after = getComputedStyle(host, "::after");
  if (!after.backgroundImage || after.backgroundImage === "none") return;
  const shade = document.createElement("div");
  Object.assign(shade.style, {
    position: "absolute",
    inset: "0",
    pointerEvents: "none",
    backgroundImage: after.backgroundImage,
    opacity: "0",
  });
  fl.el.appendChild(shade);
  if (mode === "in") {
    shade.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FLY_MS * 0.65, delay: FLY_MS * 0.3, easing: "ease-in-out", fill: "forwards" });
  } else {
    shade.style.opacity = "1";
    shade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FLY_MS * 0.55, easing: "ease-in-out", fill: "forwards" });
  }
}

/**
 * Текст главного экрана ждёт, пока летящая картинка почти сядет на место: иначе бо́льшая часть его появления
 * шла под картинкой. Пока у html есть data-fly-hold, анимации появления стоят на паузе (transitions.css).
 */
const HOLD_ATTR = "flyHold";
const holdHeroText = () => (document.documentElement.dataset[HOLD_ATTR] = "");
const releaseHeroText = () => delete document.documentElement.dataset[HOLD_ATTR];

/**
 * Главная открылась переходом со страницы проекта: картинка главного экрана не должна заново проявляться
 * из прозрачности (heroFadeOnly 1,2 с, как при первой загрузке сайта). У .hero нет своего фона, и пока картинка
 * проявлялась, сквозь неё на полсекунды светил светлый фон страницы: «белая вспышка» после возврата.
 * Переход сам плавно показывает страницу, поэтому вступление картинки просто завершаем.
 */
function finishHeroIntro() {
  for (const slide of document.querySelectorAll<HTMLElement>(".hero-slide.is-first")) {
    for (const a of slide.getAnimations()) {
      if ((a as CSSAnimation).animationName === "heroFadeOnly") {
        try {
          a.finish();
        } catch {
          /* бесконечную анимацию завершить нельзя: такой здесь нет */
        }
      }
    }
  }
}

/** Подложка цвета страницы: прикрывает всё, что вокруг летящей картинки, пока под ней меняется страница */
function makeBackdrop(): HTMLElement {
  // Тёмная подложка: светлая даёт на тёмных картинках белую вспышку
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  Object.assign(el.style, {
    position: "fixed",
    inset: "0",
    zIndex: "84",
    pointerEvents: "none",
    opacity: "0",
    background: DARK_BG,
  });
  document.body.appendChild(el);
  return el;
}

const fade = (el: Element, from: number, to: number, duration: number, delay = 0, easing = "ease-in-out") =>
  el.animate([{ opacity: from }, { opacity: to }], { duration, delay, easing, fill: "forwards" });

/** Шапка старой страницы гаснет, шапка новой проявится сама, когда страница сменится */
function fadeOutHeader(): Animation | null {
  const h = document.querySelector(".site-header");
  return h ? fade(h, 1, 0, 300) : null;
}

function commitRoute(fn: () => void): Promise<void> {
  return new Promise<void>((resolve) => {
    // Страховка: если новая страница не отрисовалась, анимация не должна зависнуть
    const timer = window.setTimeout(resolve, 3000);
    pendingResolve = () => {
      window.clearTimeout(timer);
      resolve();
    };
    fn();
  });
}

/** Главная → проект: картинка из карточки (слайдера, карусели) вырастает в первый экран */
async function flyGrow(href: string, img: HTMLImageElement, info: Pic, commit?: () => void) {
  flying = true;
  // Как у остальных переходов: прокрутку при «назад» возвращаем сами. Иначе браузер сам прокручивал страницу проекта
  // в момент «назад», пока картинка уже летела, и настоящая обложка съезжала и была видна под летящей копией
  ensureManualScroll();
  const root = document.documentElement;
  let committed = false;
  let fl: Flight | null = null;
  let backdrop: HTMLElement | null = null;
  let headerAnim: Animation | null = null;
  let unlock = () => {};
  try {
    await loadProjectPage();
    // Без увеличения при наведении: картинка и её копия должны совпадать
    img.style.transition = "none";
    img.style.transform = "none";
    const from = boxOf(img.parentElement ?? img);
    const to = coverBox();
    const start = picOf(img);
    const startTf = getComputedStyle(img).transform;
    const layers = [start];
    if (absUrl(info.src) !== absUrl(start.src)) layers.push(info);
    fl = makeFlight(from, layers);
    if (startTf && startTf !== "none") fl.imgs[0].style.transform = startTf;
    addCredit(fl, img.parentElement, "out");
    // С главного экрана: приглушённый цвет и затемнение картинки уходят плавно, а не пропадают в первый же кадр
    if (img.closest(".hero-slide")) addHeroLook(fl, img, "out");
    await decodeAll(fl.imgs);
    img.style.visibility = "hidden";
    root.dataset.fly = "grow";
    unlock = lockScroll();
    backdrop = makeBackdrop();
    fade(backdrop, 0, 1, FLY_MS * 0.6, FLY_MS * 0.2);
    headerAnim = fadeOutHeader();

    await runFlight(fl, from, to, "grow", startTf);

    // Картинка закрыла экран: под ней меняем страницу
    window.scrollTo({ top: 0, left: 0, behavior: "instant" } as ScrollToOptions);
    committed = true;
    await commitRoute(commit ?? (() => routerNavigate!(href)));
    await nextFrames(2);
    // Подложка плавно открывает остальную страницу, а летевшая картинка всё это время остаётся сверху.
    // Убирать её раньше нельзя: тёмная подложка закрыла бы только что показанную обложку
    await fade(backdrop, 1, 0, 400, 0, "ease-out").finished;
    // Картинка на странице совпадает с летевшей: зум обложки с начала, копия растворяется, текст проявляется
    restartZoom(document.querySelector(".pp-cover-img"));
    await nextFrames(1);
    await fade(fl.el, 1, 0, 220, 0, "ease-out").finished.catch(() => undefined);
    fl.el.remove();
    delete root.dataset.fly;
  } catch {
    if (!committed) (commit ?? (() => navigateTo(href)))();
  } finally {
    headerAnim?.cancel();
    backdrop?.remove();
    img.style.visibility = "";
    img.style.transition = "";
    img.style.transform = "";
    fl?.el.remove();
    delete root.dataset.fly;
    unlock();
    flying = false;
  }
}

/**
 * Проект → главная кнопкой «назад»: первый экран уменьшается обратно в картинку, откуда открывали проект.
 * Кнопкой «на главную» (логотип): та же анимация, но в картинку главного экрана, и главная открывается сверху (top = 0).
 */
async function flyBack(from: string, to: string, origin: Origin, replay: () => void, top?: number) {
  flying = true;
  const root = document.documentElement;
  const coverEl = document.querySelector<HTMLElement>(".pp-cover");
  const coverImg = document.querySelector<HTMLImageElement>(".pp-cover-img");
  let committed = false;
  let fl: Flight | null = null;
  let dest: HTMLElement | null = null;
  let backdrop: HTMLElement | null = null;
  let headerAnim: Animation | null = null;
  let landed = false;
  const unlock = lockScroll();
  // Если окно с каруселью закрыли, пока картинка ещё летит, она плавно гаснет вместе с ним
  let closed = false;
  let wake: (() => void) | null = null;
  const onClosing = () => {
    closed = true;
    wake?.();
  };
  window.addEventListener("cf-closing", onClosing);
  try {
    if (!coverEl || !coverImg) throw new Error("no cover");
    const fromBox = boxOf(coverEl);
    fl = makeFlight(fromBox, [picOf(coverImg)]);
    const startTf = getComputedStyle(coverImg).transform;
    if (startTf && startTf !== "none") fl.imgs[0].style.transform = startTf;

    // Затемнение и текст копируем в летящую рамку и плавно гасим, чтобы они не пропадали рывком
    for (const part of coverEl.querySelectorAll<HTMLElement>(".pp-cover-shade, .pp-cover-text")) {
      const copy = part.cloneNode(true) as HTMLElement;
      copy.style.setProperty("view-transition-name", "none");
      copy.style.animation = "none";
      copy.querySelectorAll<HTMLElement>("*").forEach((n) => (n.style.animation = "none"));
      fl.el.appendChild(copy);
      copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: "ease-in-out", fill: "forwards" });
    }
    await decodeAll(fl.imgs);
    root.dataset.fly = "back";
    headerAnim = fadeOutHeader();
    // Подложка прикрывает остальную страницу проекта, пока меняется страница
    backdrop = makeBackdrop();
    await fade(backdrop, 0, 1, 320).finished;

    // Если проект открывали из карусели, она откроется сама на той же картинке
    if (origin.kind === "carousel") restoreViewer = { href: from, index: origin.index ?? 0 };

    committed = true;
    if (origin.kind === "hero") holdHeroText();
    await commitRoute(replay);
    finishHeroIntro();
    const y = top ?? savedScroll(to);
    window.scrollTo({ top: y, left: 0, behavior: "instant" } as ScrollToOptions);
    await settleImages();
    window.scrollTo({ top: y, left: 0, behavior: "instant" } as ScrollToOptions);

    dest = returnSource(origin, from);
    if (!dest) {
      // Нужной картинки нет на экране: просто растворяем
      releaseHeroText();
      fade(backdrop, 1, 0, 450);
      await fade(fl.el, 1, 0, 450).finished;
      return;
    }
    fade(backdrop, 1, 0, 550, 0, "ease-out");
    const toBox = boxOf(dest.parentElement ?? dest);
    if (dest instanceof HTMLImageElement) {
      const end = picOf(dest);
      if (absUrl(end.src) !== absUrl(picOf(coverImg).src)) {
        const extra = makeFlight(fromBox, [end]);
        const layer = extra.imgs[0];
        layer.style.opacity = "0";
        extra.el.remove();
        fl.el.appendChild(layer);
        await decodeAll([layer]);
        fl.imgs.push(layer);
      }
    }
    dest.style.visibility = "hidden";
    if (!closed) {
      addCredit(fl, dest.parentElement, "in");
      if (origin.kind === "hero") {
        addHeroLook(fl, dest);
        // Текст начинает появляться (у него своя задержка 0,3 с), когда картинка проходит ~60% пути: проявляется уже
        // рядом с ней, а не под ней
        window.setTimeout(releaseHeroText, FLY_MS * 0.6);
      }
      await Promise.race([runFlight(fl, fromBox, toBox, undefined, startTf), new Promise<void>((r) => (wake = r))]);
      landed = !closed;
    }
    if (closed) await fade(fl.el, 1, 0, 250).finished;
  } catch {
    if (!committed) replay();
  } finally {
    window.removeEventListener("cf-closing", onClosing);
    if (dest) {
      restartZoom(dest);
      await nextFrames(1);
      dest.style.visibility = "";
    }
    // Мягкая посадка: настоящая картинка уже видна под летящей копией, копия растворяется. Резкая подмена давала
    // «щелчок»: у картинки главного экрана свой медленный зум и отрисовка, и она отличается на доли пикселя
    if (landed && fl) {
      await nextFrames(1);
      await fade(fl.el, 1, 0, 260, 0, "ease-out").finished.catch(() => undefined);
    }
    fl?.el.remove();
    backdrop?.remove();
    headerAnim?.cancel();
    releaseHeroText();
    delete root.dataset.fly;
    restoreViewer = null;
    unlock();
    flying = false;
  }
}

/**
 * Переключатель проектов (и «назад» между проектами): обложка соседнего проекта проявляется поверх старой страницы
 * с небольшим сдвигом в сторону листания, под ней меняется страница. Без снимков браузера, поэтому картинка не «дрожит».
 */
async function flySwitch(dir: string, info: Pic, commit: () => void) {
  flying = true;
  ensureManualScroll();
  const root = document.documentElement;
  let committed = false;
  let fl: Flight | null = null;
  let backdrop: HTMLElement | null = null;
  let headerAnim: Animation | null = null;
  let headerIn: Animation | null = null;
  let unlock = () => {};
  try {
    await loadProjectPage();
    const to = coverBox();
    fl = makeFlight(to, [info]);
    fl.el.style.opacity = "0";
    await decodeAll(fl.imgs);
    root.dataset.fly = "switch";
    unlock = lockScroll();
    backdrop = makeBackdrop();
    const headerEl = document.querySelector(".site-header");
    headerAnim = fadeOutHeader();
    const shift = dir === "prev" ? "-2.5rem" : "2.5rem";
    fl.imgs[0].animate([{ transform: `translateX(${shift}) scale(1.06)` }, { transform: "none" }], {
      duration: 1000,
      easing: FLY_EASE,
      fill: "both",
    });
    fade(backdrop, 0, 1, 650);
    await fade(fl.el, 0, 1, 650).finished;

    window.scrollTo({ top: 0, left: 0, behavior: "instant" } as ScrollToOptions);
    committed = true;
    await commitRoute(commit);
    await nextFrames(2);
    // Страница проекта та же (меняется только адрес), поэтому шапка не создаётся заново: она остаётся скрытой
    // и должна так же плавно проявиться, а не вернуться рывком, когда снимется анимация гашения
    const header = document.querySelector(".site-header");
    if (header && header === headerEl) {
      headerIn = header.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 300, easing: "ease-in-out", fill: "both" });
      headerAnim?.cancel();
      headerAnim = null;
    }
    await fade(backdrop, 1, 0, 400, 0, "ease-out").finished;
    restartZoom(document.querySelector(".pp-cover-img"));
    await nextFrames(1);
    await fade(fl.el, 1, 0, 220, 0, "ease-out").finished.catch(() => undefined);
    fl.el.remove();
    delete root.dataset.fly;
    await headerIn?.finished;
  } catch {
    if (!committed) commit();
  } finally {
    headerAnim?.cancel();
    headerIn?.cancel();
    backdrop?.remove();
    fl?.el.remove();
    delete root.dataset.fly;
    unlock();
    flying = false;
  }
}

/* ---------- Запуск перехода ---------- */

interface Ctx {
  /** Назначить элементу общее имя, чтобы он «перетёк» в картинку на другой странице */
  name(el: HTMLElement | null): boolean;
  setMode(mode: Mode): void;
}
interface Plan {
  mode: Mode;
  dir?: string;
  bg?: string;
  /** Картинка на текущей странице, из которой растёт новая */
  source?: HTMLElement | null;
  /** Обложка текущей страницы не должна перетекать в новую (переключатель проектов) */
  unnameCover?: boolean;
  preload?: () => Promise<unknown>;
  /** Куда прокрутить новую страницу: наверх или туда, где она была раньше */
  scroll: "top" | "restore";
  to: string;
  /** Выполняет саму смену страницы */
  commit: () => void;
  /** Вызывается, когда новая страница уже в DOM, но анимация ещё не «сняла» её */
  afterCommit?: (ctx: Ctx) => void | Promise<void>;
}

const SCROLL_KEYS = new Set([" ", "PageDown", "PageUp", "ArrowDown", "ArrowUp"]);

function begin(plan: Plan): boolean {
  const doc = document as DocWithTransitions;
  if (!doc.startViewTransition || prefersReducedMotion()) return false;
  ensureManualScroll();

  const root = document.documentElement;
  const touched: { el: HTMLElement; prev: string }[] = [];
  const name = (el: HTMLElement | null, value = COVER_TRANSITION_NAME) => {
    if (!el) return false;
    touched.push({ el, prev: el.style.getPropertyValue("view-transition-name") });
    el.style.setProperty("view-transition-name", value);
    return true;
  };
  name(plan.source ?? null);
  if (plan.unnameCover) name(document.querySelector<HTMLElement>(".pp-cover-img"), "none");

  root.style.setProperty("--vt-bg", plan.bg ?? DARK_BG);
  root.dataset.vt = plan.mode;
  if (plan.dir) root.dataset.vtDir = plan.dir;
  else delete root.dataset.vtDir;
  root.classList.add(TRANSITION_CLASS);

  let transition: ViewTransitionLike | undefined;
  const stopSkip: (() => void)[] = [];

  const cleanup = () => {
    stopSkip.forEach((f) => f());
    root.classList.remove(TRANSITION_CLASS);
    delete root.dataset.vt;
    delete root.dataset.vtDir;
    delete root.dataset.vtNew;
    root.style.removeProperty("--vt-bg");
    for (const { el, prev } of touched) {
      if (prev) el.style.setProperty("view-transition-name", prev);
      else el.style.removeProperty("view-transition-name");
    }
    restoreViewer = null;
  };

  const scrollTo = () =>
    window.scrollTo({
      top: plan.scroll === "restore" ? savedScroll(plan.to) : 0,
      left: 0,
      behavior: "instant",
    } as ScrollToOptions);

  try {
    transition = doc.startViewTransition(async () => {
      // С этого момента старая страница уже снята; всё, что помечено data-vt-new, относится только к новой странице
      root.dataset.vtNew = "";
      await plan.preload?.().catch(() => undefined);
      // Старая страница уже снята: прокручиваем без видимых скачков
      scrollTo();
      await new Promise<void>((resolve) => {
        // Страховка: если новая страница не отрисовалась, анимация не должна зависнуть
        const timer = window.setTimeout(resolve, 3000);
        pendingResolve = () => {
          window.clearTimeout(timer);
          resolve();
        };
        plan.commit();
      });
      scrollTo();
      // Новая страница должна быть «снята» со всеми картинками, а не с серыми заглушками
      await settleImages();
      await plan.afterCommit?.({
        name: (el) => name(el),
        setMode: (m) => {
          root.dataset.vt = m;
        },
      });
    });
  } catch {
    cleanup();
    return false;
  }

  // Пока играет анимация, страница не листается: снимок не прокручивается. Жесты в это время просто отбрасываются
  stopSkip.push(lockScroll());

  if (transition?.finished) void transition.finished.then(cleanup, cleanup);
  else window.setTimeout(cleanup, 1500);
  return true;
}

function pushPlan(href: string, plan: Omit<Plan, "to" | "commit" | "scroll">) {
  if (!routerNavigate) {
    navigateTo(href);
    return;
  }
  const ok = begin({ ...plan, scroll: "top", to: href, commit: () => routerNavigate!(href) });
  if (!ok) navigateTo(href);
}

/**
 * Переход на страницу проекта.
 * С картинкой (source) она вырастает в первый экран. Без неё (переключатель проектов) обложка нового проекта проявляется на месте старой.
 */
export function goToProject(href: string, source?: Element | null, dir?: string) {
  if (flying) return;
  const el = source instanceof HTMLElement ? source : null;
  if (el) {
    const origin = originOf(el);
    if (origin) origins.set(norm(href), origin);
    const info = el instanceof HTMLImageElement && canFly() ? coverInfoFor(href) : null;
    if (info && el instanceof HTMLImageElement) {
      void flyGrow(href, el, info);
      return;
    }
    pushPlan(href, { mode: "grow", source: el, bg: surroundColor(el.parentElement), preload: loadProjectPage });
  } else {
    const d = dir === "prev" ? "prev" : "next";
    const info = canFly() ? coverInfoFor(href) : null;
    if (info && routerNavigate) {
      void flySwitch(d, info, () => routerNavigate!(href));
      return;
    }
    pushPlan(href, { mode: "switch", dir: d, unnameCover: true, preload: loadProjectPage });
  }
}

/** Любой другой внутренний переход (кнопка «на главную» и т. д.): мягкое растворение, главная открывается с начала */
export function goSmooth(href: string) {
  if (flying) return;
  // Со страницы проекта на главную, пока первый экран виден: его картинка улетает в картинку главного экрана
  // (тот же слайд, что был на главной, когда посетитель ушёл: Hero помнит его)
  const from = currentPath;
  if (norm(href) === "/" && isProjectPath(from) && canFly()) {
    const coverEl = document.querySelector<HTMLElement>(".pp-cover");
    if (coverEl && mostlyVisible(coverEl, 0.5)) {
      void flyBack(from, "/", { kind: "hero" }, () => routerNavigate!("/"), 0);
      return;
    }
  }
  pushPlan(href, {
    mode: "home",
    preload: isProjectPath(href) ? loadProjectPage : undefined,
    afterCommit: isProjectPath(href) ? undefined : finishHeroIntro,
  });
}

/* ---------- Якорные ссылки внутри страницы (меню: Projekty, O mnie, ...) ---------- */
/*
 * Прокручиваем сами, а не через переход браузера по хэшу: положение цели пересчитывается каждый кадр.
 * Иначе при первой прокрутке «к цели» раскладка секций ещё меняется (подгружаются картинки, считается
 * высота шторок), и страницу в конце резко дёргало. Каждый переход добавляет запись в историю,
 * а кнопка «назад» так же плавно возвращает страницу на прежнее место.
 */
let anchorRaf = 0;
let stopAnchorInput: (() => void) | null = null;

export function cancelAnchorScroll() {
  cancelAnimationFrame(anchorRaf);
  stopAnchorInput?.();
  stopAnchorInput = null;
}

function animateScroll(getY: () => number) {
  cancelAnchorScroll();
  const start = window.scrollY;
  const dist = Math.abs(getY() - start);
  if (prefersReducedMotion() || dist < 2) {
    window.scrollTo({ top: getY(), left: 0, behavior: "instant" } as ScrollToOptions);
    return;
  }
  const ms = Math.min(1100, Math.max(450, 350 + dist * 0.22));
  const t0 = performance.now();
  const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  // Посетитель сам начал листать: уступаем ему
  const stop = () => cancelAnchorScroll();
  window.addEventListener("wheel", stop, { passive: true });
  window.addEventListener("touchstart", stop, { passive: true });
  window.addEventListener("keydown", stop);
  stopAnchorInput = () => {
    window.removeEventListener("wheel", stop);
    window.removeEventListener("touchstart", stop);
    window.removeEventListener("keydown", stop);
  };
  const step = (now: number) => {
    const p = Math.min(1, (now - t0) / ms);
    const y = start + (getY() - start) * ease(p);
    window.scrollTo({ top: y, left: 0, behavior: "instant" } as ScrollToOptions);
    if (p < 1) anchorRaf = requestAnimationFrame(step);
    else cancelAnchorScroll();
  };
  anchorRaf = requestAnimationFrame(step);
}

const anchorId = (hash: string) => {
  const id = norm(hash.replace(/^#/, ""));
  return id === "top" ? "" : id;
};

/**
 * Плавно прокручивает к секции с таким id (пустой id: к началу страницы).
 * Прокрутку ведёт сам браузер (behavior: "smooth"): она идёт в отдельном потоке и не замирает, когда страница занята
 * (распаковка картинок, анимации). Раньше её вёл скрипт кадр за кадром (animateScroll) — при первом проезде по
 * странице она подвисала. Отступ под шапку берётся из scroll-margin-top секции (его учитывает и браузер).
 */
export function scrollToAnchor(hash: string) {
  const id = anchorId(hash);
  const target = id ? document.getElementById(id) : null;
  if (id && !target) return;
  cancelAnchorScroll();
  const behavior: ScrollBehavior = prefersReducedMotion() ? "instant" : "smooth";
  if (target) target.scrollIntoView({ behavior, block: "start" });
  else window.scrollTo({ top: 0, left: 0, behavior });
}

/**
 * Клик по ссылке меню вида #projekty (или пункт меню страницы проекта): только плавная прокрутка.
 * Адрес не меняется и в истории ничего не добавляется: раньше в адрес дописывался якорь
 * (на странице проекта — id слайда вида #8b1aa5d3-…), после перезагрузки страница прыгала к нему, а «назад»/«вперёд»
 * сначала ходили по этим якорям. Если в адресе остался якорь (старая ссылка), он убирается без новой записи в истории.
 */
export function goToAnchor(hash: string) {
  ensureManualScroll();
  if (window.location.hash) {
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }
  scrollToAnchor(hash);
}

/* ---------- Кнопки «назад» и «вперёд» в браузере ---------- */

let replaying = false;

/**
 * Перехват «назад» для окон поверх страницы (окно просмотра картинок на странице проекта):
 * функция возвращает true, если сама обработала событие. Тогда ни прокрутка, ни роутер его не видят
 */
let popGuard: ((e: PopStateEvent) => boolean) | null = null;

export function setPopGuard(fn: ((e: PopStateEvent) => boolean) | null) {
  popGuard = fn;
}

function onPop(e: PopStateEvent) {
  if (replaying) return;
  if (popGuard?.(e)) {
    e.stopImmediatePropagation();
    return;
  }
  // Меняется только якорь (между секциями одной страницы): плавно едем на прежнее место
  if (norm(window.location.pathname) === norm(currentPath)) {
    const y = (window.history.state as { y?: unknown } | null)?.y;
    if (typeof y === "number") animateScroll(() => y);
    else scrollToAnchor(window.location.hash);
    return;
  }
  const doc = document as DocWithTransitions;
  const to = window.location.pathname;
  const from = currentPath;
  const skipTransition =
    !doc.startViewTransition ||
    prefersReducedMotion() ||
    !routerNavigate ||
    norm(to) === norm(from) ||
    /^\/(admin|login)/.test(to) ||
    /^\/(admin|login)/.test(from);
  if (skipTransition) return;

  const fromProject = isProjectPath(from);
  const toProject = isProjectPath(to);

  const replay = () => {
    replaying = true;
    try {
      window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
    } finally {
      replaying = false;
    }
  };

  // «Вперёд» на проект: если на экране его картинка (карусель, слайд главного экрана, карточка), она вырастает
  // в первый экран так же, как при клике
  if (!fromProject && toProject && canFly() && !flying) {
    const src = forwardSource(to);
    const info = src ? coverInfoFor(to) : null;
    if (src && info) {
      e.stopImmediatePropagation();
      const origin = originOf(src);
      if (origin) origins.set(norm(to), origin);
      void flyGrow(to, src, info, replay);
      return;
    }
  }

  // Возврат с первого экрана проекта: он уменьшается обратно в картинку, откуда открывали проект
  if (fromProject && !toProject && norm(to) === "/" && canFly() && !flying) {
    const origin = origins.get(norm(from));
    const coverEl = document.querySelector<HTMLElement>(".pp-cover");
    if (origin && coverEl && mostlyVisible(coverEl, 0.5)) {
      e.stopImmediatePropagation();
      void flyBack(from, to, origin, replay);
      return;
    }
  }

  // «Назад» между проектами: то же проявление обложки, если страница откроется сверху
  if (fromProject && toProject && canFly() && !flying && savedScroll(to) < 2) {
    const info = coverInfoFor(to);
    if (info) {
      e.stopImmediatePropagation();
      void flySwitch("prev", info, replay);
      return;
    }
  }

  let plan: Omit<Plan, "commit" | "scroll" | "to">;
  if (fromProject && toProject) {
    plan = { mode: "switch", dir: "prev", unnameCover: true, preload: loadProjectPage };
  } else if (toProject) {
    const src = cardImage(to);
    plan = src
      ? { mode: "grow", source: src, bg: surroundColor(src.parentElement), preload: loadProjectPage }
      : { mode: "home", preload: loadProjectPage };
  } else {
    plan = { mode: "home", afterCommit: finishHeroIntro };
  }

  e.stopImmediatePropagation();
  const grows = plan.mode === "grow";
  const ok = begin({
    ...plan,
    to,
    scroll: grows ? "top" : "restore",
    commit: replay,
  });
  // Анимация не запустилась: отдаём событие роутеру как обычно
  if (!ok) replay();
}

/** Вызывается один раз при старте приложения, до создания роутера (чтобы слушатель сработал первым) */
export function initPopTransitions() {
  if (typeof window === "undefined") return;
  window.addEventListener("popstate", onPop, true);
}
