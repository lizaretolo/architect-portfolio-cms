import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { useGrabCursor } from "../utils/grabCursor";
import { useNoNativePan } from "../utils/noNativePan";
import { useSwipeClose } from "../utils/swipeClose";
import { fullSrcOf, imgProps, markLoaded, onImageLoad, SIZES } from "../utils/images";
import "../styles/lightbox.css";
import "../styles/image-viewer.css";

/** Оригиналы для лупы: уже загруженные и те, что грузятся */
const fullLoaded = new Set<string>();
const fullLoading = new Set<string>();
/** Ширина в пикселях у картинок, уже скачанных страницей (адрес копии → ширина) */
const pageWidths: Record<string, number> = {};

export interface ViewerItem {
  id: string;
  src: string;
  alt: string;
  title: string;
  caption: string;
  credit: string;
  w?: number;
  h?: number;
  /** Слайд, на котором стоит картинка: к нему прокручивается страница после закрытия */
  slideId: string;
  /** Сила лупы; 0: у картинки лупы нет */
  lens: number;
}

export interface ViewerLabels {
  close: string;
  prev: string;
  next: string;
  dialog: string;
  /** Подсказка у значка лупы */
  lens: string;
}

interface Props {
  items: ViewerItem[];
  start: number;
  /** Название проекта слева в верхней панели */
  title: string;
  labels: ViewerLabels;
  /** Окно закрылось; index: последняя просмотренная картинка */
  onClose: (index: number) => void;
  /** Для «назад» в браузере: как закрыть окно, не трогая историю */
  registerClose: (close: (() => void) | null) => void;
  /** Картинка на странице, по которой кликнули: из неё окно «вылетает» */
  origin?: HTMLElement | null;
}

// Те же значения, что у карусели главной (components/sections/Projects/ProjectLightbox.tsx)
const SWIPE = 48;
const CLOSE_MS = 420;
const WHEEL_THRESHOLD = 30;
const WHEEL_COOLDOWN_MS = 450;
const KEY_COOLDOWN_MS = 350;
const NAV_COOLDOWN_MS = 450;
const SETTLE_MS = 300;
const FLY_MS = 750;
const FLY_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
const LENS_SIZE = 180;
/** Пределы силы лупы при изменении колесом (как ползунок в редакторе: 1.5–8) */
const LENS_MIN = 1.5;
const LENS_MAX = 8;
const MAX_ZOOM = 5;
const TAP_ZOOM = 2.5;

interface Slot {
  v: number;
  instant: boolean;
}
interface Zoom {
  k: number;
  tx: number;
  ty: number;
  /** Плавно (двойное касание). Пальцами (два пальца, сдвиг) картинка идёт за пальцами без задержки */
  smooth?: boolean;
}

const NO_ZOOM: Zoom = { k: 1, tx: 0, ty: 0 };
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const pad = (n: number) => String(n).padStart(2, "0");

function circularDelta(index: number, active: number, count: number) {
  let d = (((index - active) % count) + count) % count;
  if (d > count / 2) d -= count;
  return d;
}

const clampSlot = (d: number) => Math.max(-2, Math.min(2, d));

/** Размеры сцены в пикселях: наибольшая ширина рамки (--cf-w), наибольшая высота (--pg-hmax), ширина окна */
interface Geo {
  cfw: number;
  hmax: number;
  vw: number;
}

const SIDE_SCALE = 0.58;
const HIDDEN_SCALE = 0.45;

/** Зазор между центральной картинкой и боковыми */
const gapFor = (vw: number) => Math.max(14, Math.min(40, vw * 0.022));

/**
 * Сдвиг картинки от центра в пикселях. Считается по настоящим ширинам рамок (вертикальная картинка узкая),
 * поэтому боковые стоят на одинаковом небольшом расстоянии от центральной, какой бы ширины она ни была.
 * Спрятанные (|v| = 2) стоят за краем экрана: при листании новая картинка въезжает снаружи.
 */
function slotX(v: number, i: number, active: number, count: number, widthOf: (i: number) => number, geo: Geo) {
  if (v === 0) return 0;
  const side = v < 0 ? -1 : 1;
  const gap = gapFor(geo.vw);
  const half = widthOf(active) / 2;
  const n1 = (((active + side) % count) + count) % count;
  const w1 = widthOf(n1) * SIDE_SCALE;
  if (Math.abs(v) === 1) return side * (half + gap + (widthOf(i) * SIDE_SCALE) / 2);
  const wi = widthOf(i) * HIDDEN_SCALE;
  return side * Math.max(half + gap + w1 + gap + wi / 2, geo.vw / 2 + wi / 2 + 40);
}

/** Положение картинки на сцене: вид как у карусели главной (переменные --cf-* из lightbox.css), сдвиг --pg-x в пикселях */
function slideStyle({ v, instant }: Slot, x: number): CSSProperties {
  const abs = Math.abs(v);
  const noAnim: CSSProperties = instant ? { transition: "none" } : {};
  const pos = { "--pg-x": `${Math.round(x)}px`, "--cf-side": Math.sign(v) };
  if (abs === 0) return { ...noAnim, ...pos, "--cf-scale": 1, "--cf-dim": 0, "--cf-opacity": 1, zIndex: 3 } as CSSProperties;
  if (abs === 1) {
    return { ...noAnim, ...pos, "--cf-scale": SIDE_SCALE, "--cf-dim": 0.62, "--cf-opacity": 1, zIndex: 2 } as CSSProperties;
  }
  return {
    ...noAnim,
    ...pos,
    "--cf-scale": HIDDEN_SCALE,
    "--cf-dim": 0.8,
    "--cf-opacity": 0,
    zIndex: 1,
    pointerEvents: "none",
  } as CSSProperties;
}

const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * Окно картинок страницы проекта: такая же карусель, как у шторки проекта на главной. В центре крупная картинка,
 * по бокам прошлая и следующая; листание стрелками, клавишами, колесом, свайпом, кликом по боковой картинке и точками.
 *
 * Открывается «полётом»: картинка, по которой кликнули на странице, плавно становится центральной,
 * боковые выезжают из-под неё.
 * Лупа (только мышь): у картинки с лупой слева снизу значок; клик по центральной картинке включает лупу,
 * следующий клик выключает. На телефоне лупы нет: двойное касание и два пальца увеличивают картинку.
 */
export function PageGallery({ items: realItems, start, title, labels, onClose, registerClose, origin }: Props) {
  // При 3–4 картинках ряд внутри повторяется (как у карусели-слайда): по бокам всегда по две картинки, поэтому
  // уезжающая боковая уходит за край, а новая въезжает с другой стороны. Раньше при 3 картинках боковая на середине
  // анимации исчезала и такая же появлялась с другой стороны. Индексы ниже «виртуальные», настоящая: i % realCount
  const realCount = realItems.length;
  const items = useMemo(() => (realCount >= 3 && realCount < 5 ? [...realItems, ...realItems] : realItems), [realItems, realCount]);
  const count = items.length;
  const initial = clamp(start, 0, Math.max(0, count - 1));

  const [active, setActive] = useState(initial);
  const [slots, setSlots] = useState<Slot[]>(() => items.map((_, i) => ({ v: clampSlot(circularDelta(i, initial, count)), instant: false })));
  const [leaving, setLeaving] = useState(false);
  const [settledFor, setSettledFor] = useState<number | null>(null);
  const [lensOn, setLensOn] = useState(false);
  const [zoom, setZoom] = useState<Zoom>(NO_ZOOM);
  // Картинки страницы, которые уже скачаны (по id): в окне они видны, пока грузятся копии для окна
  const [pageThumbs] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    document.querySelectorAll<HTMLElement>(".pp-figure-media[data-img-id]").forEach((el) => {
      const im = el.querySelector("img");
      const id = el.dataset.imgId;
      if (id && im && im.complete && im.naturalWidth > 0 && !out[id]) {
        out[id] = im.currentSrc;
        pageWidths[im.currentSrc] = im.naturalWidth;
      }
    });
    return out;
  });
  // Сколько пикселей картинке нужно в окне (ширина рамки × плотность экрана), с запасом 10%
  const [viewerNeedPx] = useState(() => {
    const w = window.innerWidth;
    return (w <= 760 ? w * 0.84 : Math.min(w * 0.64, 1300)) * (window.devicePixelRatio || 1) * 0.9;
  });
  const [flying, setFlying] = useState(() => !!origin && !prefersReducedMotion());
  // Окно открылось «полётом»: обычное появление сцены (cf-stage-in) не нужно ни во время полёта, ни после.
  // Отдельный признак, потому что если выключать анимацию только классом is-flying, то после посадки, когда класс
  // снимается, браузер запускал cf-stage-in заново: сцена на миг становилась прозрачной (чёрная вспышка)
  const [flown, setFlown] = useState(flying);
  // Пропорции картинок без записанных размеров (узнаём при загрузке)
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const [geo, setGeo] = useState<Geo | null>(null);
  // Курсор над зоной листания слева или справа: боковая картинка и стрелка подсвечиваются
  const [hoverSide, setHoverSide] = useState<-1 | 1 | 0>(0);
  // Пока картинка «летит» при открытии, листать нельзя: иначе анимация обрывалась и центральная картинка пропадала
  const flyingRef = useRef(flying);
  flyingRef.current = flying;
  // Куда листнуть, когда «полёт» закончится (клик или свайп во время открытия)
  const pendingNavRef = useRef<number | null>(null);
  const probeRef = useRef<HTMLDivElement>(null);

  const activeRef = useRef(initial);
  const slotsRef = useRef(slots);
  const tokenRef = useRef(0);
  const leavingRef = useRef(false);
  const lastNavRef = useRef(0);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  // Лупа: колесо мыши меняет её силу (только пока лупа включена; иначе колесо листает картинки).
  // Своя сила живёт, пока открыта эта картинка, и никуда не сохраняется
  const lensOnRef = useRef(lensOn);
  lensOnRef.current = lensOn;
  const lensKRef = useRef<number | null>(null);
  const lensAtRef = useRef<{ x: number; y: number } | null>(null);
  const [lensLabel, setLensLabel] = useState<string | null>(null);
  const lensLabelTimer = useRef(0);

  const rootRef = useRef<HTMLDivElement>(null);
  // Курсор «тянет», пока кнопка мыши зажата (перетаскивание листает картинки)
  useGrabCursor(rootRef);
  // Свайп пальцем браузер не считает прокруткой (иначе после свайпа первое касание пропадало: utils/noNativePan.ts)
  useNoNativePan(rootRef);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lensRef = useRef<HTMLDivElement>(null);

  const item = items[active];

  // ---------- закрытие ----------
  const finish = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLensOn(false);
    setLeaving(true);
    window.setTimeout(() => onClose(activeRef.current % realCount), CLOSE_MS);
  }, [onClose]);

  useEffect(() => {
    registerClose(finish);
    return () => registerClose(null);
  }, [finish, registerClose]);

  /** Кнопка, Esc, клик по фону: окно добавило запись в историю, поэтому закрываем через «назад» (она уходит) */
  const close = useCallback(() => {
    if (leavingRef.current) return;
    if ((window.history.state as { ppViewer?: boolean } | null)?.ppViewer) window.history.back();
    else finish();
  }, [finish]);

  // ---------- листание (как у карусели главной: каждая картинка идёт кратчайшим путём) ----------
  const navigateTo = useCallback(
    (next: number) => {
      if (count < 2 || next === activeRef.current || leavingRef.current) return;
      // Окно ещё «вылетает» (центральная садится или боковые выезжают): листание запоминаем и делаем после посадки.
      // Раньше клик в это время накладывал новое положение на недоигранную анимацию, и картинки дёргались
      if (flyingRef.current) {
        pendingNavRef.current = next;
        return;
      }
      lastNavRef.current = Date.now();
      setLensOn(false);
      setZoom(NO_ZOOM);

      const prev = slotsRef.current;
      const from: Slot[] = [];
      const to: Slot[] = [];
      let needPrepare = false;
      for (let i = 0; i < count; i++) {
        const d = circularDelta(i, next, count);
        const p = prev[i].v;
        const target = Math.abs(d) >= 2 ? (p !== 0 ? Math.sign(p) : Math.sign(d) || 1) * 2 : d;
        if (target !== 0 && p !== 0 && Math.sign(p) !== Math.sign(target)) {
          from.push({ v: Math.sign(target) * 2, instant: true });
          needPrepare = true;
        } else from.push({ v: p, instant: false });
        to.push({ v: target, instant: false });
      }

      activeRef.current = next;
      slotsRef.current = to;
      setActive(next);
      const token = ++tokenRef.current;
      if (needPrepare) {
        setSlots(from);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (token === tokenRef.current) setSlots(to);
          }),
        );
      } else setSlots(to);
    },
    [count],
  );

  const go = useCallback((step: number) => navigateTo((((activeRef.current + step) % count) + count) % count), [count, navigateTo]);

  /** Повтор настоящей картинки r, ближайший к текущему месту (точки внизу) */
  const nearestCopy = (r: number) => {
    let best = r;
    for (let v = r; v < count; v += realCount) {
      if (Math.abs(circularDelta(v, activeRef.current, count)) < Math.abs(circularDelta(best, activeRef.current, count))) best = v;
    }
    return best;
  };

  useEffect(() => {
    const t = window.setTimeout(() => setSettledFor(active), SETTLE_MS);
    return () => window.clearTimeout(t);
  }, [active]);

  // ---------- размеры сцены ----------
  const measure = useCallback((): Geo | null => {
    const p = probeRef.current;
    if (!p) return null;
    return { cfw: p.offsetWidth, hmax: p.offsetHeight, vw: rootRef.current?.clientWidth || window.innerWidth };
  }, []);

  useLayoutEffect(() => {
    setGeo(measure());
    const onResize = () => setGeo(measure());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [measure]);

  const ratioOf = (i: number) => {
    const it = items[i];
    return it?.w && it.h ? it.w / it.h : (ratios[it?.id ?? ""] ?? 1.5);
  };
  /** Ширина рамки картинки (без уменьшения боковых), как в CSS: min(--cf-w, --pg-hmax × пропорции) */
  const widthWith = (g: Geo) => (i: number) => Math.min(g.cfw, g.hmax * ratioOf(i));
  const xOf = (i: number, g: Geo | null = geo) =>
    g ? slotX(slots[i]?.v ?? 2, i, active, count, widthWith(g), g) : 0;

  // ---------- «полёт» при открытии: картинка со страницы становится центральной ----------
  useLayoutEffect(() => {
    if (!flying || !origin) return;
    const el = slideRefs.current[initial];
    const src = origin.querySelector("img") ?? origin;
    // Полёта не будет: окно появляется обычной анимацией сцены (до первой отрисовки, поэтому без рывка)
    if (!el || typeof el.animate !== "function") {
      setFlying(false);
      setFlown(false);
      return;
    }
    const to = el.getBoundingClientRect();
    const from = src.getBoundingClientRect();
    if (to.width <= 0 || from.width <= 0) {
      setFlying(false);
      setFlown(false);
      return;
    }
    // Рамка окна (с пропорциями картинки) увеличивается так, чтобы закрыть картинку на странице, и обрезается до её рамки
    // с той же точкой фокуса: в начале полёта видно ровно то, что было на странице
    const [px, py] = (getComputedStyle(src).objectPosition || "50% 50%")
      .split(" ")
      .map((v) => (v.endsWith("%") ? parseFloat(v) / 100 : 0.5));
    const s = Math.max(from.width / to.width, from.height / to.height);
    const W = to.width * s;
    const H = to.height * s;
    const ox = (W - from.width) * (Number.isFinite(px) ? px : 0.5);
    const oy = (H - from.height) * (Number.isFinite(py) ? py : 0.5);
    const tx = from.left - ox - to.left;
    const ty = from.top - oy - to.top;
    // Картинка на странице могла быть приближена наведением (scale 1.04 у img): её края за рамкой не видны.
    // Обрезаем начало полёта ещё и по видимой рамке (origin), тогда эти края раскрываются плавно вместе с полётом,
    // а не появляются целиком в первом кадре
    const frame = src !== origin ? origin.getBoundingClientRect() : from;
    const cut = {
      top: Math.max(0, frame.top - from.top),
      right: Math.max(0, from.right - frame.right),
      bottom: Math.max(0, from.bottom - frame.bottom),
      left: Math.max(0, frame.left - from.left),
    };
    const inset = `inset(${(oy + cut.top) / s}px ${(W - from.width - ox + cut.right) / s}px ${(H - from.height - oy + cut.bottom) / s}px ${(ox + cut.left) / s}px)`;
    // Тень центральной картинки: во время полёта её обрезает clip-path (всё, что за рамкой), и в момент посадки,
    // когда clip-path снимался, она появлялась целиком сразу. Теперь после посадки она проявляется за 0,45 с
    // (до посадки — прозрачная, fill: backwards)
    // Один кадр «от» (прозрачная тень той же формы, что в lightbox.css), «до» — тень из CSS (неявный конечный кадр):
    // читать тень через getComputedStyle нельзя, при повторном запуске эффекта она уже прозрачная от этой же анимации
    const shadowIn = el.animate([{ boxShadow: "0 30px 70px rgba(0, 0, 0, 0)", offset: 0 }], {
      duration: 450,
      delay: FLY_MS,
      easing: "ease-out",
      fill: "backwards",
    });
    const anims: Animation[] = [
      el.animate(
        [
          { transformOrigin: "0 0", transform: `translate(${tx}px, ${ty}px) scale(${s})`, clipPath: inset, boxShadow: "none" },
          { transformOrigin: "0 0", transform: "translate(0px, 0px) scale(1)", clipPath: "inset(0px 0px 0px 0px)" },
        ],
        { duration: FLY_MS, easing: FLY_EASE },
      ),
    ];
    // Боковые картинки въезжают из-за краёв экрана на свои места
    const g = measure();
    // Телефон: боковые видны только узкими полосками у краёв, поэтому заметно в основном их проявление.
    // С кривой полёта (очень быстрое начало) они за ~0,1 с в самом конце открытия из прозрачных становились
    // тёмными (на них затемнение боковых) — края экрана резко чернели. Здесь проявление отдельно от движения:
    // начинается раньше, идёт дольше и по мягкой кривой, вместе со сгущением фона окна
    const narrow = window.matchMedia?.("(max-width: 760px)").matches ?? false;
    slideRefs.current.forEach((side, i) => {
      const v = slotsRef.current[i]?.v ?? 2;
      if (!side || i === initial || Math.abs(v) !== 1 || !g) return;
      const endX = slotX(v, i, initial, count, widthWith(g), g);
      const startX = Math.sign(v) * (g.vw / 2 + widthWith(g)(i) * SIDE_SCALE);
      if (narrow) {
        anims.push(
          side.animate(
            [{ transform: `translateX(${startX}px) scale(${SIDE_SCALE})` }, { transform: `translateX(${endX}px) scale(${SIDE_SCALE})` }],
            { duration: FLY_MS, delay: FLY_MS * 0.25, easing: FLY_EASE, fill: "backwards" },
          ),
          side.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: FLY_MS * 1.3,
            delay: FLY_MS * 0.12,
            easing: "cubic-bezier(0.45, 0, 0.3, 1)",
            fill: "backwards",
          }),
        );
        return;
      }
      anims.push(
        side.animate(
          [
            { transform: `translateX(${startX}px) scale(${SIDE_SCALE})`, opacity: 0 },
            { transform: `translateX(${endX}px) scale(${SIDE_SCALE})`, opacity: 1 },
          ],
          { duration: FLY_MS, delay: FLY_MS * 0.25, easing: FLY_EASE, fill: "backwards" },
        ),
      );
    });
    // «Полёт» кончается, когда доиграли ВСЕ анимации: боковые картинки выезжают с задержкой и садятся
    // позже центральной (раньше флаг снимался по центральной, и клик в эти ~200 мс ломал анимацию)
    let cancelled = false;
    const done = () => {
      if (cancelled) return;
      flyingRef.current = false;
      setFlying(false);
      const next = pendingNavRef.current;
      pendingNavRef.current = null;
      if (next !== null) requestAnimationFrame(() => navigateTo(next));
    };
    void Promise.allSettled(anims.map((a) => a.finished)).then(done);
    return () => {
      cancelled = true;
      anims.forEach((a) => a.cancel());
      shadowIn.cancel();
    };
    // только при открытии окна
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- шапка, фокус, клавиатура, колесо ----------
  useEffect(() => {
    if (leaving) return;
    document.body.classList.add("cf-lightbox-open");
    return () => document.body.classList.remove("cf-lightbox-open");
  }, [leaving]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    rootRef.current?.focus({ preventScroll: true });
    return () => previous?.focus?.({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onDocClick = (e: Event) => {
      const link = (e.target as Element | null)?.closest?.("a[href^='#']");
      if (link && !rootRef.current?.contains(link) && link.closest(".site-header, .contact-drawer")) finish();
    };
    document.addEventListener("click", onDocClick, true);
    return () => document.removeEventListener("click", onDocClick, true);
  }, [finish]);

  const lastKey = useRef(0);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector(".contact-drawer.is-open")) return;
      const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        // Сначала гаснет лупа, следующий Esc закрывает окно
        if (lensOn) setLensOn(false);
        else close();
      } else if (step) {
        e.preventDefault();
        const now = performance.now();
        if (now - lastKey.current < KEY_COOLDOWN_MS) return;
        lastKey.current = now;
        go(step);
      } else if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) {
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [close, go, lensOn]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let lastAt = 0;
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (leavingRef.current || zoomRef.current.k > 1) return;
      // Лупа включена: колесо меняет её силу (вверх — сильнее, вниз — слабее), картинки не листаются.
      // Шаг зависит от величины прокрутки: колесо щёлкает ступеньками, тачпад меняет плавно
      if (lensOnRef.current) {
        const base = items[activeRef.current]?.lens ?? 0;
        if (base <= 0) return;
        const cur = lensKRef.current ?? base;
        const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
        const k = Math.round(clamp(cur * Math.exp(-delta * 0.0015), LENS_MIN, LENS_MAX) * 10) / 10;
        if (k === cur) return;
        lensKRef.current = k;
        const at = lensAtRef.current;
        if (at) placeLensRef.current(at.x, at.y);
        setLensLabel(`×${k.toFixed(1).replace(/\.0$/, "")}`);
        window.clearTimeout(lensLabelTimer.current);
        lensLabelTimer.current = window.setTimeout(() => setLensLabel(null), 900);
        acc = 0;
        return;
      }
      const now = performance.now();
      if (now - lastAt < WHEEL_COOLDOWN_MS) {
        acc = 0;
        return;
      }
      acc += Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(acc) < WHEEL_THRESHOLD) return;
      go(acc > 0 ? 1 : -1);
      acc = 0;
      lastAt = now;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [go, items]);

  // ---------- лупа ----------
  const centerImg = () => slideRefs.current[activeRef.current]?.querySelector("img") ?? null;

  /** Сила лупы для текущей картинки: своя, если её меняли колесом, иначе из редактора */
  const lensK = () => lensKRef.current ?? items[activeRef.current]?.lens ?? 0;

  /** Круг лупы над точкой курсора (картинка в рамке целиком: object-fit contain) */
  const placeLens = (clientX: number, clientY: number) => {
    lensAtRef.current = { x: clientX, y: clientY };
    const lens = lensRef.current;
    const img = centerImg();
    const k = items[activeRef.current]?.lens ? lensK() : 0;
    if (!lens || !img || !img.naturalWidth || k <= 0) return;
    const r = img.getBoundingClientRect();
    const scale = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const ix = clientX - r.left - (r.width - dw) / 2;
    const iy = clientY - r.top - (r.height - dh) / 2;
    const half = LENS_SIZE / 2;
    lens.style.left = `${clientX}px`;
    lens.style.top = `${clientY}px`;
    // Лупа показывает оригинал (полное качество: схемы и чертежи в PNG без потерь). Пока он грузится — копию с экрана
    // адрес оригинала берём из данных: у <img> в окне может стоять копия со страницы
    const full = fullSrcOf(items[activeRef.current]?.src ?? img.src);
    const shown = fullLoaded.has(full) ? full : img.currentSrc || full;
    if (!fullLoaded.has(full) && !fullLoading.has(full)) {
      fullLoading.add(full);
      const pre = new Image();
      pre.decoding = "async";
      pre.onload = () => {
        fullLoaded.add(full);
        const at = lensAtRef.current;
        if (at) placeLensRef.current(at.x, at.y);
      };
      pre.onerror = () => fullLoading.delete(full);
      pre.src = full;
    }
    lens.style.backgroundImage = `url("${shown}")`;
    lens.style.backgroundSize = `${dw * k}px ${dh * k}px`;
    lens.style.backgroundPosition = `${half - ix * k}px ${half - iy * k}px`;
  };
  const placeLensRef = useRef(placeLens);
  placeLensRef.current = placeLens;

  // Другая картинка: её лупа снова со своей силой из редактора
  useEffect(() => {
    lensKRef.current = null;
    setLensLabel(null);
  }, [active]);
  useEffect(() => () => window.clearTimeout(lensLabelTimer.current), []);

  // ---------- увеличение пальцами (телефон) ----------
  const bound = (z: Zoom): Zoom => {
    const el = centerImg();
    if (!el || z.k <= 1) return NO_ZOOM;
    const mx = (el.offsetWidth * (z.k - 1)) / 2;
    const my = (el.offsetHeight * (z.k - 1)) / 2;
    return { k: z.k, tx: clamp(z.tx, -mx, mx), ty: clamp(z.ty, -my, my) };
  };

  const zoomAt = (clientX: number, clientY: number, k: number) => {
    const el = centerImg();
    if (!el) return;
    const r = el.getBoundingClientRect();
    // Двойное касание приближает плавно, как и отдаляет (раньше приближение было мгновенным)
    setZoom({ ...bound({ k, tx: (r.left + r.width / 2 - clientX) * (k - 1), ty: (r.top + r.height / 2 - clientY) * (k - 1) }), smooth: true });
  };

  // ---------- указатели: свайп, два пальца, двойное касание ----------
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    x: number;
    y: number;
    moved: boolean;
    touch: boolean;
    onCenter: boolean;
    pinch?: { d: number; k: number; tx: number; ty: number };
    pan?: { tx: number; ty: number };
  } | null>(null);
  const movedRef = useRef(false);
  const downOnBgRef = useRef(false);
  const lastTap = useRef(0);

  // Вверх или вниз пальцем или мышью — закрыть окно (utils/swipeClose.ts)
  const swipe = useSwipeClose(rootRef, close);

  const dist = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const target = e.target as HTMLElement;
    downOnBgRef.current = !target.closest("[data-keep]");
    movedRef.current = false;
    if (target.closest("button")) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const touch = e.pointerType !== "mouse";
    const onCenter = !!target.closest(".cf-slide.is-active");
    // Закрытие жестом вверх/вниз: не когда картинка приближена, включена лупа или окно ещё «вылетает»
    if (pointers.current.size === 1 && zoomRef.current.k <= 1 && !lensOn && !flyingRef.current) {
      swipe.begin(e.clientX, e.clientY, e.pointerId);
    } else swipe.cancel();
    if (touch && pointers.current.size === 2) {
      const z = zoomRef.current;
      gesture.current = { x: e.clientX, y: e.clientY, moved: true, touch, onCenter, pinch: { d: dist(), k: z.k, tx: z.tx, ty: z.ty } };
      movedRef.current = true;
      return;
    }
    gesture.current = {
      x: e.clientX,
      y: e.clientY,
      moved: false,
      touch,
      onCenter,
      pan: touch && zoomRef.current.k > 1 ? { tx: zoomRef.current.tx, ty: zoomRef.current.ty } : undefined,
    };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    if (g.pinch && pointers.current.size >= 2) {
      const k = clamp((g.pinch.k * dist()) / Math.max(1, g.pinch.d), 1, MAX_ZOOM);
      const f = g.pinch.k > 0 ? k / g.pinch.k : 1;
      setZoom(bound({ k, tx: g.pinch.tx * f, ty: g.pinch.ty * f }));
      return;
    }
    const root = e.currentTarget;
    if (!g.pan && swipe.move(e.clientX, e.clientY, e.pointerId, () => root.setPointerCapture(e.pointerId))) {
      g.moved = true;
      movedRef.current = true;
      return;
    }
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (Math.hypot(dx, dy) > 10) {
      g.moved = true;
      movedRef.current = true;
    }
    if (g.pan) setZoom(bound({ k: zoomRef.current.k, tx: g.pan.tx + dx, ty: g.pan.ty + dy }));
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const had = pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (!had || !g) return;
    if (g.pinch) {
      if (pointers.current.size === 1) {
        const [p] = [...pointers.current.values()];
        gesture.current = { x: p.x, y: p.y, moved: true, touch: true, onCenter: true, pan: { tx: zoomRef.current.tx, ty: zoomRef.current.ty } };
      } else gesture.current = null;
      return;
    }
    gesture.current = null;
    if (swipe.end()) return;
    const dx = e.clientX - g.x;
    if (!g.pan && zoomRef.current.k <= 1 && Math.abs(dx) >= SWIPE && Math.abs(dx) > Math.abs(e.clientY - g.y)) {
      go(dx < 0 ? 1 : -1);
      return;
    }
    // Двойное касание центральной картинки: увеличить в этой точке или вернуть как было
    if (g.touch && g.onCenter && !g.moved) {
      const now = Date.now();
      if (now - lastTap.current < 320) {
        lastTap.current = 0;
        if (zoomRef.current.k > 1) setZoom(NO_ZOOM);
        else zoomAt(e.clientX, e.clientY, TAP_ZOOM);
      } else lastTap.current = now;
    }
  };

  const onPointerCancel = (e: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    gesture.current = null;
    swipe.cancel();
  };

  // Клик по фону закрывает (не после свайпа и не сразу после листания)
  const onRootClick = (e: MouseEvent<HTMLDivElement>) => {
    if (movedRef.current) {
      movedRef.current = false;
      return;
    }
    if ((e.target as HTMLElement).closest("[data-keep]")) return;
    if (!downOnBgRef.current) return;
    if (Date.now() - lastNavRef.current < NAV_COOLDOWN_MS) return;
    close();
  };

  const onSlideClick = (e: MouseEvent<HTMLDivElement>, index: number, delta: number) => {
    if (movedRef.current) return;
    if (delta !== 0) {
      if (Math.abs(delta) === 1) navigateTo(index);
      return;
    }
    // Центральная картинка: клик мышью включает и выключает лупу (если она есть у картинки)
    const pointer = (e.nativeEvent as globalThis.PointerEvent).pointerType;
    if (pointer && pointer !== "mouse") return;
    if ((items[index]?.lens ?? 0) <= 0 || settledFor !== index) return;
    if (lensOn) setLensOn(false);
    else {
      placeLens(e.clientX, e.clientY);
      setLensOn(true);
    }
  };

  // «Приближение под курсором», как у карусели главной: только у картинок без лупы
  const onSlideMove = (e: PointerEvent<HTMLDivElement>, isCenter: boolean, hasLens: boolean) => {
    if (!isCenter || e.pointerType !== "mouse") return;
    if (hasLens) {
      if (lensOn) placeLens(e.clientX, e.clientY);
      return;
    }
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--cf-zx", `${clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100)}%`);
    el.style.setProperty("--cf-zy", `${clamp(((e.clientY - rect.top) / rect.height) * 100, 0, 100)}%`);
    if (!el.dataset.lens) {
      el.dataset.lens = "in";
      window.setTimeout(() => {
        if (el.dataset.lens === "in") el.dataset.lens = "on";
      }, 700);
    }
  };

  const onSlideLeave = (e: PointerEvent<HTMLDivElement>, isCenter: boolean) => {
    delete e.currentTarget.dataset.lens;
    if (isCenter && e.pointerType === "mouse") setLensOn(false);
  };

  if (!item) return null;

  return createPortal(
    <div
      ref={rootRef}
      className={`cf-root pg-root ${leaving ? "is-leaving" : ""} ${flying ? "is-flying" : ""} ${flown ? "is-flown" : ""} ${lensOn ? "is-lens" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={labels.dialog}
      tabIndex={-1}
      onClick={onRootClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <header className="cf-bar">
        <div className="cf-bar-info">
          {title && <span className="cf-bar-title">{title}</span>}
          {realCount > 1 && (
            <span className="cf-bar-count">
              {pad((active % realCount) + 1)} / {pad(realCount)}
            </span>
          )}
        </div>
        <button type="button" className="cf-close" data-keep aria-label={labels.close} onClick={close}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
            <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div className="cf-stage">
        {items.map((it, i) => {
          const isCenter = i === active;
          const delta = circularDelta(i, active, count);
          const near = Math.abs(delta) <= 2;
          const hasLens = it.lens > 0;
          const ar = it.w && it.h ? it.w / it.h : (ratios[it.id] ?? 1.5);
          const zoomed = isCenter && zoom.k > 1;
          const usePageCopy = !zoomed && !!pageThumbs[it.id] && (pageWidths[pageThumbs[it.id]] ?? 0) >= viewerNeedPx;
          return (
            <div
              key={`${it.id}-${i}`}
              ref={(el) => {
                slideRefs.current[i] = el;
              }}
              className={[
                "cf-slide",
                isCenter ? "is-active" : "",
                isCenter && settledFor === active ? "is-settled" : "",
                !isCenter && Math.abs(delta) === 1 ? "is-clickable" : "",
                !isCenter && hoverSide !== 0 && delta === hoverSide ? "is-hinted" : "",
                hasLens ? "pg-has-lens" : "",
                isCenter && hasLens && lensOn ? "is-lens-on" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              style={{ ...slideStyle(slots[i] ?? { v: 2, instant: true }, xOf(i)), ["--pg-ar" as string]: ar }}
              data-keep
              aria-hidden={isCenter ? undefined : true}
              onClick={(e) => onSlideClick(e, i, isCenter ? 0 : delta)}
              onPointerMove={(e) => onSlideMove(e, isCenter, hasLens)}
              onPointerLeave={(e) => onSlideLeave(e, isCenter)}
            >
              {/* Пока копия для окна грузится, видна картинка со страницы (она уже скачана): не пустой тёмный квадрат */}
              {near && pageThumbs[it.id] && !usePageCopy && (
                <span
                  className="cf-ph"
                  aria-hidden="true"
                  style={{ backgroundImage: `url("${pageThumbs[it.id].replace(/["\\]/g, "\\$&")}")` }}
                />
              )}
              {near && (
                <img
                  // Картинка со страницы уже скачана и её хватает по размеру: окно показывает её же, без новой загрузки.
                  // Иначе своя копия; приближение пальцами — крупная копия (пока она грузится, видна прежняя)
                  {...(usePageCopy ? { src: pageThumbs[it.id] } : imgProps(it.src, zoomed ? "300vw" : SIZES.viewer))}
                  ref={markLoaded}
                  className="cf-img"
                  alt={it.alt}
                  draggable={false}
                  decoding="async"
                  onLoad={(e) => {
                    onImageLoad(e);
                    // размеры неизвестны заранее: рамка подстраивается под картинку, когда та загрузилась
                    const im = e.currentTarget;
                    if (!(it.w && it.h) && im.naturalWidth && !ratios[it.id]) {
                      setRatios((r) => ({ ...r, [it.id]: im.naturalWidth / im.naturalHeight }));
                    }
                  }}
                  style={
                    zoomed
                      ? {
                          transform: `translate(${zoom.tx}px, ${zoom.ty}px) scale(${zoom.k})`,
                          transition: zoom.smooth ? "transform 0.45s cubic-bezier(0.22, 0.9, 0.3, 1)" : "none",
                        }
                      : undefined
                  }
                />
              )}
              {hasLens && (
                <span className="pg-lens-badge" title={labels.lens} aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none">
                    <circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M15.5 15.5L20 20" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    <path d="M8 10.5h5M10.5 8v5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </span>
              )}
            </div>
          );
        })}

        {/* Зоны листания: всё место слева и справа от центральной картинки, во всю высоту сцены.
            По узкой (вертикальной) боковой картинке трудно попасть, а по зоне легко. Стрелки показывают, что там */}
        {count > 1 && geo && (
          <>
            {([-1, 1] as const).map((side) => (
              <div
                key={side}
                className={`pg-zone pg-zone--${side < 0 ? "prev" : "next"} ${hoverSide === side ? "is-hover" : ""}`}
                style={{ width: `max(0px, calc(50% - ${Math.round(Math.min(geo.cfw, geo.hmax * ratioOf(active)) / 2 + 6)}px))` }}
                data-keep
                role="button"
                aria-label={side < 0 ? labels.prev : labels.next}
                onClick={() => {
                  if (!movedRef.current) go(side);
                }}
                onPointerEnter={(e) => e.pointerType === "mouse" && setHoverSide(side)}
                onPointerLeave={() => setHoverSide(0)}
              >
                <span className="pg-arrow" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none">
                    <path
                      d={side < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </div>
            ))}
          </>
        )}
      </div>

      <div ref={probeRef} className="pg-probe" aria-hidden="true" />

      <div className="cf-foot pg-foot">
        {(item.title || item.caption || item.credit) && (
          <div className="pg-caption" aria-live="polite">
            {item.title && <span className="pg-caption-title">{item.title}</span>}
            {item.caption && <span className="pg-caption-text">{item.caption}</span>}
            {item.credit && <small className="pg-caption-credit">{item.credit}</small>}
          </div>
        )}
        {count > 1 && (
          <div className="pg-nav" data-keep>
            {/* Стрелки у точек видны только на узком экране (≤760px): по бокам картинки им там не хватает места */}
            <button type="button" className="pg-nav-arrow" aria-label={labels.prev} onClick={() => go(-1)}>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <div className="cf-dots" role="tablist" aria-label="Images">
              {realItems.map((it, i) => (
                <button
                  key={`dot-${it.id}-${i}`}
                  type="button"
                  role="tab"
                  aria-selected={i === active % realCount}
                  aria-label={`${i + 1} / ${realCount}`}
                  className={`cf-dot ${i === active % realCount ? "is-active" : ""}`}
                  onClick={() => navigateTo(nearestCopy(i))}
                />
              ))}
            </div>
            <button type="button" className="pg-nav-arrow" aria-label={labels.next} onClick={() => go(1)}>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M9 5l7 7-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        )}
      </div>

      <div ref={lensRef} className={`pp-lens ${lensOn ? "is-on" : ""}`} aria-hidden="true">
        {/* Сила лупы после прокрутки колеса: видна около секунды */}
        <span className={`pp-lens-k ${lensLabel ? "is-shown" : ""}`}>{lensLabel}</span>
      </div>
    </div>,
    document.body,
  );
}
