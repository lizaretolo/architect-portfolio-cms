import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { Lang } from "../../admin/types";
import type { ImageView } from "../types";
import { useGrabCursor } from "../../utils/grabCursor";
import { imgProps } from "../../utils/images";
import { FigureCaption, FigureMedia } from "./parts";
import type { OptionDef } from "./registry";

/**
 * Карусель картинок прямо на странице проекта (раскладка «Carousel»).
 *
 * Виды: coverflow (в центре крупная, по бокам приглушённые соседние), slide (одна во всю рамку, соседние въезжают),
 * fade (смена растворением).
 * Управление: стрелки, точки (5 видов), колесо мыши над каруселью (на первой и последней картинке колесо отпускает
 * страницу дальше), тачпад вбок, клавиши ← → (у самой заметной карусели на экране), свайп пальцем и перетаскивание
 * мышью (картинка идёт за пальцем), клик по боковой картинке. Клик по центральной открывает окно картинок (useZoom).
 * Автопрокрутка идёт всегда, кроме: открыто окно картинок, палец держит картинку (долгое нажатие), картинку тянут.
 * После них, после перелистывания и после возвращения во вкладку отсчёт начинается заново. При reduced-motion выключена.
 * Все настройки в Slide.options (сервер не меняется).
 */

// ---------- Настройки ----------

const STYLES = ["coverflow", "slide", "fade"] as const;
const SIZES = ["small", "medium", "large"] as const;
const RATIOS = ["3:2", "16:9", "4:3", "1:1", "4:5"] as const;
const FITS = ["cover", "contain"] as const;
const AUTOPLAY = [0, 3, 5, 8];
const ONOFF = ["on", "off"] as const;
const ARROWS = ["sides", "bottom", "none"] as const;
const INDICATORS = ["pills", "lines", "numbers", "thumbs", "none"] as const;
const PLACES = ["below", "over"] as const;
const SPEEDS = ["slow", "normal", "fast"] as const;
const UI = ["auto", "light", "dark", "accent"] as const;
const WHEEL = ["flip", "page"] as const;
/** Затемнение боковых картинок (только Coverflow): сила и цвет */
const DIMS = ["off", "light", "normal", "strong", "max"] as const;
const DIM_COLORS = ["dark", "light", "accent"] as const;
/** Когда начинать автопрокрутку: когда посетитель докрутил до карусели (по умолчанию) или сразу */
const STARTS = ["view", "now"] as const;
const DIM_ALPHA: Record<(typeof DIMS)[number], number> = { off: 0, light: 0.16, normal: 0.32, strong: 0.5, max: 0.7 };

/** Цвет затемнения боковых (CSS-переменная --pc-dim-bg) */
export function dimBackground(dim: (typeof DIMS)[number], color: (typeof DIM_COLORS)[number]): string {
  const a = DIM_ALPHA[dim];
  if (a === 0) return "transparent";
  if (color === "light") return `rgba(243, 238, 231, ${Math.min(0.85, a * 1.25)})`;
  if (color === "accent") return `color-mix(in srgb, var(--color-accent) ${Math.round(Math.min(0.85, a * 1.3) * 100)}%, transparent)`;
  return `rgba(12, 12, 11, ${a})`;
}

export interface CarouselSettings {
  style: (typeof STYLES)[number];
  size: (typeof SIZES)[number];
  ratio: (typeof RATIOS)[number];
  fit: (typeof FITS)[number];
  autoplay: number;
  loop: boolean;
  arrows: (typeof ARROWS)[number];
  indicator: (typeof INDICATORS)[number];
  indicatorPlace: (typeof PLACES)[number];
  captions: (typeof PLACES)[number];
  counter: boolean;
  speed: (typeof SPEEDS)[number];
  ui: (typeof UI)[number];
  wheel: (typeof WHEEL)[number];
  dim: (typeof DIMS)[number];
  dimColor: (typeof DIM_COLORS)[number];
  start: (typeof STARTS)[number];
}

const e = <T extends string>(key: string, label: string, values: readonly T[], def: T, labels?: Record<string, string>): OptionDef => ({
  key,
  label,
  type: "enum",
  values: [...values],
  default: def,
  labels,
});

/** Настройки карусели в редакторе (в этом порядке) */
export const CAROUSEL_OPTIONS: OptionDef[] = [
  e("cStyle", "Style", STYLES, "coverflow", { coverflow: "Coverflow", slide: "Slide", fade: "Fade" }),
  e("cSize", "Width", SIZES, "medium", { small: "Narrow", medium: "Medium", large: "Wide" }),
  e("cRatio", "Image shape", RATIOS, "3:2"),
  e("cFit", "Images", FITS, "cover", { cover: "Fill the frame (crop)", contain: "Whole image" }),
  {
    key: "cAutoplay",
    label: "Autoplay",
    type: "number",
    values: AUTOPLAY,
    default: 0,
    labels: { 0: "Off", 3: "3 s", 5: "5 s", 8: "8 s" },
  },
  e("cStart", "Autoplay starts", STARTS, "view", { view: "When the slide is reached", now: "Right away" }),
  e("cLoop", "Endless loop", ONOFF, "on", { on: "On", off: "Off" }),
  e("cArrows", "Arrows", ARROWS, "sides", { sides: "At the sides", bottom: "At the indicator", none: "None" }),
  e("cIndicator", "Indicator", INDICATORS, "pills", {
    pills: "Pills",
    lines: "Lines",
    numbers: "Numbers 01 — 06",
    thumbs: "Thumbnails",
    none: "None",
  }),
  e("cIndicatorPlace", "Indicator place", PLACES, "below", { below: "Under the images", over: "Over the image" }),
  e("cCaptions", "Titles and captions", PLACES, "below", { below: "Under the images", over: "Over the image" }),
  e("cCounter", "Counter 02 / 06", ONOFF, "off", { on: "On", off: "Off" }),
  e("cSpeed", "Speed", SPEEDS, "normal", { slow: "Slow", normal: "Normal", fast: "Fast" }),
  e("cUi", "Controls colour", UI, "auto", { auto: "As the text", light: "Light", dark: "Dark", accent: "Accent" }),
  e("cWheel", "Mouse wheel", WHEEL, "flip", { flip: "Flips images", page: "Scrolls the page" }),
  e("cDim", "Side images dim (Coverflow)", DIMS, "normal", {
    off: "Off",
    light: "Light",
    normal: "Normal",
    strong: "Strong",
    max: "Very strong",
  }),
  e("cDimColor", "Dim colour", DIM_COLORS, "dark", { dark: "Dark", light: "Light haze", accent: "Accent" }),
];

const pick = <T extends string>(o: Record<string, string | number | boolean>, key: string, values: readonly T[], def: T): T => {
  const v = o[key];
  return typeof v === "string" && (values as readonly string[]).includes(v) ? (v as T) : def;
};

export function carouselSettings(o: Record<string, string | number | boolean>): CarouselSettings {
  const autoplay = Number(o.cAutoplay);
  return {
    style: pick(o, "cStyle", STYLES, "coverflow"),
    size: pick(o, "cSize", SIZES, "medium"),
    ratio: pick(o, "cRatio", RATIOS, "3:2"),
    fit: pick(o, "cFit", FITS, "cover"),
    autoplay: AUTOPLAY.includes(autoplay) ? autoplay : 0,
    loop: pick(o, "cLoop", ONOFF, "on") === "on",
    arrows: pick(o, "cArrows", ARROWS, "sides"),
    indicator: pick(o, "cIndicator", INDICATORS, "pills"),
    indicatorPlace: pick(o, "cIndicatorPlace", PLACES, "below"),
    captions: pick(o, "cCaptions", PLACES, "below"),
    counter: pick(o, "cCounter", ONOFF, "off") === "on",
    speed: pick(o, "cSpeed", SPEEDS, "normal"),
    ui: pick(o, "cUi", UI, "auto"),
    wheel: pick(o, "cWheel", WHEEL, "flip"),
    dim: pick(o, "cDim", DIMS, "normal"),
    dimColor: pick(o, "cDimColor", DIM_COLORS, "dark"),
    start: pick(o, "cStart", STARTS, "view"),
  };
}

// ---------- Подписи ----------

const STRINGS: Record<Lang, { prev: string; next: string; label: string; go: string }> = {
  pl: { prev: "Poprzednie zdjęcie", next: "Następne zdjęcie", label: "Karuzela zdjęć", go: "Zdjęcie" },
  en: { prev: "Previous image", next: "Next image", label: "Image carousel", go: "Image" },
  uk: { prev: "Попереднє фото", next: "Наступне фото", label: "Карусель фото", go: "Фото" },
};

// ---------- Клавиши ← →: листает самая заметная карусель на экране ----------

interface Registered {
  el: HTMLElement;
  /** Какая доля карусели видна (от её высоты, но не больше высоты окна) */
  ratio: number;
  step: (dir: 1 | -1) => void;
}
const registry = new Set<Registered>();
let keyListener = false;

function onGlobalKey(ev: KeyboardEvent) {
  if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey) return;
  if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
  const t = ev.target as HTMLElement | null;
  if (t?.closest?.("input, textarea, select, [contenteditable='true'], [role='slider']")) return;
  // Открыто окно картинок, окно админки или меню: клавиши их
  if (document.querySelector(".cf-root, .adm-backdrop, .contact-drawer.is-open")) return;
  let best: Registered | null = null;
  for (const r of registry) if (r.ratio >= 0.6 && (!best || r.ratio > best.ratio)) best = r;
  if (!best) return;
  ev.preventDefault();
  best.step(ev.key === "ArrowRight" ? 1 : -1);
}

// ---------- Положение картинок (как у окна картинок: кратчайший путь, переброс через край без пролёта) ----------

interface Slot {
  v: number;
  instant: boolean;
}

function circularDelta(i: number, active: number, n: number) {
  let d = (((i - active) % n) + n) % n;
  if (d > n / 2) d -= n;
  return d;
}

const clampSlot = (d: number) => Math.max(-2, Math.min(2, d));
const SPEED_MS = { slow: 900, normal: 600, fast: 380 };
/** Пауза наведения после перелистывания (мс): только против мигания при быстром листании */
const SETTLE_MS = 200;
const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

interface Props {
  images: ImageView[];
  settings: CarouselSettings;
  showTitle: boolean;
  showCaption: boolean;
  eager: boolean;
  lang: Lang;
}

export function Carousel({ images, settings: s, showTitle, showCaption, eager, lang }: Props) {
  const n = images.length;
  const t = STRINGS[lang] ?? STRINGS.en;
  // «По кругу» при 2–4 картинках ряд внутри повторяется (vn ≥ 5 мест): слева и справа от центральной всегда есть
  // по две картинки. Раньше при трёх картинках, если потянуть до упора, с той стороны было пустое поле.
  // Индексы ниже «виртуальные» (0…vn−1), настоящая картинка: v % n
  const copies = s.loop && n >= 2 && n < 5 ? Math.ceil(5 / n) : 1;
  const vn = n * copies;
  const circular = s.loop && vn >= 3;
  const deltaOf = useCallback((i: number, a: number) => (circular ? circularDelta(i, a, vn) : i - a), [circular, vn]);

  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  /** Настоящая картинка (для точек, подписи, счётчика) */
  const real = n ? active % n : 0;
  const [slots, setSlots] = useState<Slot[]>(() => Array.from({ length: vn }, (_, i) => ({ v: clampSlot(i), instant: true })));
  const slotsRef = useRef(slots);
  const tokenRef = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const settleTimer = useRef(0);
  // Курсор «тянет», пока кнопка мыши зажата на картинках (как в окнах картинок)
  const frameRef = useRef<HTMLDivElement>(null);
  useGrabCursor(frameRef);

  // Пропорции картинок для «Whole image»: записанные размеры, иначе узнаём при загрузке
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const arOf = (img: ImageView) => (img.w && img.h ? img.w / img.h : (ratios[img.id] ?? 1.5));
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || s.fit !== "contain") return;
    const read = (im: HTMLImageElement) => {
      const id = im.closest<HTMLElement>("[data-pc-img]")?.dataset.pcImg;
      if (!id || !im.naturalWidth || !im.naturalHeight) return;
      const r = im.naturalWidth / im.naturalHeight;
      setRatios((m) => (m[id] ? m : { ...m, [id]: r }));
    };
    const onLoad = (e: Event) => {
      if (e.target instanceof HTMLImageElement) read(e.target);
    };
    stage.querySelectorAll("img").forEach((im) => im.complete && read(im));
    stage.addEventListener("load", onLoad, true);
    return () => stage.removeEventListener("load", onLoad, true);
  }, [s.fit, images.length]);
  // Автопрокрутка стоит только пока открыто окно картинок, пока палец держит картинку (долгое нажатие)
  // и пока картинку тянут. После этого отсчёт до следующей картинки начинается заново (cycle)
  const [touchHold, setTouchHold] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [cycle, setCycle] = useState(0);
  const restartCountdown = useCallback(() => setCycle((c) => c + 1), []);

  // Число картинок или вид поменялись (в редакторе): раскладываем заново
  useEffect(() => {
    const a = Math.min(activeRef.current, Math.max(0, vn - 1));
    activeRef.current = a;
    setActive(a);
    const next = Array.from({ length: vn }, (_, i) => ({ v: clampSlot(deltaOf(i, a)), instant: true }));
    slotsRef.current = next;
    setSlots(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vn, circular]);

  /** Перейти к виртуальному месту next (со сдвигом по кругу) */
  const goTo = useCallback(
    (next: number) => {
      if (n < 2) return false;
      const target = s.loop ? ((next % vn) + vn) % vn : Math.max(0, Math.min(vn - 1, next));
      if (target === activeRef.current) return false;
      const prev = slotsRef.current;
      const from: Slot[] = [];
      const to: Slot[] = [];
      let prepare = false;
      for (let i = 0; i < vn; i++) {
        const d = clampSlot(deltaOf(i, target));
        const p = prev[i]?.v ?? 2;
        // Картинка перепрыгивает с одной стороны на другую: сначала мгновенно за край, потом на место
        if (d !== 0 && p !== 0 && Math.sign(p) !== Math.sign(d)) {
          from.push({ v: Math.sign(d) * 2, instant: true });
          prepare = true;
        } else {
          // Остальные сразу едут к своей цели. Раньше на эти два кадра им ставилось прежнее место, и после
          // перетаскивания картинки на миг дёргались назад
          from.push({ v: d, instant: false });
        }
        to.push({ v: d, instant: false });
      }
      activeRef.current = target;
      slotsRef.current = to;
      // Короткая пауза наведения (SETTLE_MS) после каждого перелистывания: при быстром листании каждое переключение
      // её продлевает, и картинка, которая сама приехала под курсор, не приближается и кружок «развернуть» не мигает.
      // При обычном перелистывании картинка под курсором приближается почти сразу.
      // Атрибут, а не класс: className корня ставит React и стёр бы класс при перерисовке
      const root = rootRef.current;
      if (root) {
        root.setAttribute("data-settling", "");
        window.clearTimeout(settleTimer.current);
        settleTimer.current = window.setTimeout(() => root.removeAttribute("data-settling"), SETTLE_MS);
      }
      setActive(target);
      const token = ++tokenRef.current;
      if (prepare) {
        setSlots(from);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (token === tokenRef.current) setSlots(to);
          }),
        );
      } else setSlots(to);
      return true;
    },
    [n, vn, s.loop, deltaOf],
  );

  /** Перейти к настоящей картинке r (точки): из её повторов берём ближайший к текущему месту */
  const goToReal = (r: number) => {
    let best = r;
    let bestD = Infinity;
    for (let v = r; v < vn; v += n) {
      const d = Math.abs(deltaOf(v, activeRef.current));
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    goTo(best);
  };

  const canStep = (dir: number) => s.loop || (dir > 0 ? activeRef.current < n - 1 : activeRef.current > 0);
  const step = useCallback((dir: 1 | -1) => goTo(activeRef.current + dir), [goTo]);

  // ---------- клавиши и видимость ----------
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const me: Registered = { el, ratio: 0, step };
    registry.add(me);
    if (!keyListener) {
      window.addEventListener("keydown", onGlobalKey);
      keyListener = true;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          const h = Math.min(en.boundingClientRect.height, window.innerHeight) || 1;
          me.ratio = en.isIntersecting ? en.intersectionRect.height / h : 0;
        }
      },
      { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      registry.delete(me);
    };
  }, [step]);

  // ---------- колесо и тачпад ----------
  useEffect(() => {
    const el = stageRef.current?.parentElement;
    if (!el) return;
    let acc = 0;
    let last = 0;
    const onWheel = (ev: WheelEvent) => {
      if (n < 2 || ev.ctrlKey) return;
      const horizontal = Math.abs(ev.deltaX) > Math.abs(ev.deltaY);
      if (!horizontal && s.wheel !== "flip") return;
      const delta = horizontal ? ev.deltaX : ev.deltaY;
      if (!delta) return;
      const dir = delta > 0 ? 1 : -1;
      // Колесом вниз на последней (вверх на первой) картинке страница прокручивается дальше,
      // даже если карусель по кругу: иначе посетитель застрял бы на карусели
      const at = activeRef.current % n;
      if (!horizontal && (dir > 0 ? at >= n - 1 : at <= 0)) return;
      if (horizontal && !canStep(dir)) return;
      ev.preventDefault();
      const now = performance.now();
      if (now - last < 450) {
        acc = 0;
        return;
      }
      acc += delta * (ev.deltaMode === 1 ? 33 : 1);
      if (Math.abs(acc) < 30) return;
      acc = 0;
      last = now;
      step(dir);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, s.wheel, s.loop, step]);

  // ---------- автопрокрутка ----------
  const reduced = typeof window !== "undefined" && prefersReducedMotion();
  const autoplay = s.autoplay > 0 && n > 1 && !reduced;
  // «Когда докрутили до слайда»: отсчёт ждёт, пока карусель впервые видна хотя бы наполовину; дальше — как всегда
  const [reached, setReached] = useState(s.start === "now");
  useEffect(() => {
    if (s.start === "now") {
      setReached(true);
      return;
    }
    const el = rootRef.current;
    if (!autoplay || reached || !el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          const h = Math.min(en.boundingClientRect.height, window.innerHeight) || 1;
          if (en.isIntersecting && en.intersectionRect.height / h >= 0.5) {
            setReached(true);
            restartCountdown();
            io.disconnect();
          }
        }
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [autoplay, reached, s.start, restartCountdown]);
  const playing = autoplay && reached && !viewerOpen && !touchHold && !dragging;

  // Окно картинок открыто (PageGallery ставит body.cf-lightbox-open): карусель стоит на своей картинке.
  // Окно закрыли: отсчёт до следующей картинки начинается заново
  useEffect(() => {
    if (!autoplay) return;
    const read = () => document.body.classList.contains("cf-lightbox-open");
    setViewerOpen(read());
    const mo = new MutationObserver(() => {
      const open = read();
      setViewerOpen((was) => {
        if (was && !open) restartCountdown();
        return open;
      });
    });
    mo.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    // Вкладку свернули и вернули: отсчёт заново (пока вкладка скрыта, браузер всё равно тормозит таймеры)
    const onVis = () => {
      if (!document.hidden) restartCountdown();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      mo.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [autoplay, restartCountdown]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => {
      // Вкладка скрыта: не листаем, при возвращении отсчёт начнётся заново (visibilitychange)
      if (document.hidden) return;
      if (!step(1)) goTo(0);
    }, s.autoplay * 1000);
    return () => window.clearTimeout(id);
  }, [playing, active, cycle, s.autoplay, step, goTo]);

  // ---------- перетаскивание: картинка идёт за пальцем (мышью тоже) ----------
  const drag = useRef<{
    x: number;
    y: number;
    id: number;
    moved: boolean;
    w: number;
    /** На сколько картинки сдвинуты сейчас (px, с сопротивлением на краю) */
    px: number;
    /** Путь до соседнего места (px) */
    dist: number;
    /** Скорость пальца или мыши (px/мс, сглаженная) и время последнего движения */
    v: number;
    lt: number;
    /** Где была центральная картинка в момент захвата (px от своего места): перелистывание ещё шло */
    carry: number;
  } | null>(null);

  /**
   * Насколько центральная картинка сейчас сдвинута от своего места (px). Если её схватили во время перелистывания,
   * перетаскивание продолжается из этого видимого положения. Раньше класс is-dragging выключал переход, и картинки
   * мгновенно «телепортировались» на конечные места
   */
  const visualCarry = () => {
    const st = stageRef.current;
    const item = st?.querySelector<HTMLElement>(".pc-item.is-active");
    if (!st || !item || s.style === "fade") return 0;
    const a = item.getBoundingClientRect();
    const b = st.getBoundingClientRect();
    const off = a.left + a.width / 2 - (b.left + b.width / 2);
    return Math.abs(off) < 2 ? 0 : off;
  };
  const suppressClick = useRef(false);
  const holdTimer = useRef(0);
  const speedTimer = useRef(0);

  const setDragPx = (px: number) => stageRef.current?.style.setProperty("--pc-drag", `${px}px`);

  /**
   * Начало перетаскивания. Мышь и перо приходят как pointer-события, палец — как touch-события (см. ниже):
   * в Chrome на телефоне pointer-события пальца при touch-action: pan-y не доходили, и карусель не тянулась.
   */
  const startDrag = (x: number, y: number, id: number, type: string, target: EventTarget | null) => {
    if (n < 2) return;
    if ((target as HTMLElement | null)?.closest?.("button")) return;
    const w = stageRef.current?.offsetWidth || 1;
    const scale = parseFloat(rootRef.current ? getComputedStyle(rootRef.current).getPropertyValue("--pc-s") : "") || 0.8;
    const dist = s.style === "coverflow" ? w * (0.5 + 0.5 * scale) + 16 : w + 16;
    drag.current = { x, y, id, moved: false, w, px: 0, dist, v: 0, lt: performance.now(), carry: 0 };
    // Палец держит картинку (долгое нажатие, а не касание при прокрутке страницы): автопрокрутка ждёт
    if (type !== "mouse") {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = window.setTimeout(() => setTouchHold(true), 350);
    }
  };
  const onPointerDown = (ev: PointerEvent<HTMLDivElement>) => {
    if (ev.pointerType === "touch") return; // палец — через touch-события
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    startDrag(ev.clientX, ev.clientY, ev.pointerId, ev.pointerType, ev.target);
  };
  /** Палец отпустили: если он держал картинку, отсчёт до следующей начинается заново */
  const releaseHold = () => {
    window.clearTimeout(holdTimer.current);
    setTouchHold((held) => {
      if (held) restartCountdown();
      return false;
    });
  };
  const onPointerMove = (ev: PointerEvent<HTMLDivElement>) => {
    if (ev.pointerType === "touch") return;
    const d = drag.current;
    if (!d || d.id !== ev.pointerId) return;
    // Кнопка мыши уже не нажата (отпустили вне окна или за свёрнутым браузером): заканчиваем, а не тянем дальше
    if (ev.pointerType === "mouse" && ev.buttons === 0) {
      finishDrag("mouse", d.x + d.px);
      return;
    }
    const el = ev.currentTarget as HTMLElement;
    moveDrag(ev.clientX, ev.clientY, ev.pointerType, () => el.setPointerCapture(ev.pointerId));
  };

  /** Движение указателя. Возвращает true, если карусель взяла жест себе (тянут вбок) */
  const moveDrag = (x: number, y: number, type: string, capture?: () => void): boolean => {
    const d = drag.current;
    if (!d) return false;
    const dx = x - d.x;
    const dy = y - d.y;
    if (!d.moved) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) {
        // Вертикальное движение пальцем: это прокрутка страницы, карусель не трогаем
        if (Math.abs(dy) > 10 && type !== "mouse") {
          drag.current = null;
          releaseHold();
        }
        return false;
      }
      window.clearTimeout(holdTimer.current);
      d.moved = true;
      // Перелистывание ещё идёт: запоминаем видимое положение до того, как is-dragging выключит переход
      d.carry = visualCarry();
      d.px = d.carry;
      d.lt = performance.now();
      const root = rootRef.current;
      if (root) {
        // is-dragging сразу (не ждём React), в том же кадре, что и --pc-drag: без кадра «на конечном месте»
        root.classList.add("is-dragging");
        root.style.setProperty("--pc-speed", `${SPEED_MS[s.speed]}ms`);
        root.style.removeProperty("--pc-ease");
        window.clearTimeout(speedTimer.current);
      }
      setDragPx(d.carry);
      setDragging(true);
      capture?.();
    }
    // На краю без круга картинка тянется с сопротивлением
    const edge = !canStep(dx < 0 ? 1 : -1);
    const px = s.style === "fade" ? 0 : d.carry + (edge ? dx * 0.3 : dx);
    // Скорость (сглаженная): после отпускания картинки продолжат движение с ней, без рывка
    const now = performance.now();
    const dt = now - d.lt;
    if (dt > 0) d.v = 0.65 * ((px - d.px) / dt) + 0.35 * d.v;
    d.lt = now;
    d.px = px;
    if (s.style === "fade") return true;
    setDragPx(px);
    // Картинка из-за края с той стороны, куда тянут, проявляется по мере перетаскивания
    const st = stageRef.current;
    if (st) {
      st.dataset.drag = px < 0 ? "next" : "prev";
      st.style.setProperty("--pc-reveal", String(Math.min(1, Math.abs(px) / d.dist)));
    }
    return true;
  };
  const endDrag = (ev: PointerEvent<HTMLDivElement>) => {
    if (ev.pointerType === "touch") return;
    finishDrag(ev.pointerType, ev.clientX);
  };

  // Палец: touch-события. Как только видно, что тянут вбок, прокрутку страницы этим касанием отменяем
  // (preventDefault в touchmove), вертикальное движение остаётся прокруткой страницы
  const touchRef = useRef({ start: startDrag, move: moveDrag, finish: (x: number) => finishDrag("touch", x) });
  touchRef.current = { start: startDrag, move: moveDrag, finish: (x: number) => finishDrag("touch", x) };
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    let id: number | null = null;
    let lastX = 0;
    const find = (list: TouchList) => Array.from(list).find((t) => t.identifier === id);
    const onStart = (e: TouchEvent) => {
      // Второй палец (щипок) — не наше: отпускаем
      if (e.touches.length > 1) {
        if (id !== null) touchRef.current.finish(lastX);
        id = null;
        return;
      }
      const t = e.changedTouches[0];
      id = t.identifier;
      lastX = t.clientX;
      touchRef.current.start(t.clientX, t.clientY, t.identifier, "touch", e.target);
    };
    const onMove = (e: TouchEvent) => {
      const t = id === null ? undefined : find(e.changedTouches);
      if (!t) return;
      lastX = t.clientX;
      if (touchRef.current.move(t.clientX, t.clientY, "touch") && e.cancelable) e.preventDefault();
    };
    const onEnd = (e: TouchEvent) => {
      const t = id === null ? undefined : find(e.changedTouches);
      if (!t) return;
      id = null;
      touchRef.current.finish(t.clientX);
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  /**
   * Перетаскивание закончилось: отпустили кнопку или палец, либо браузер потерял указатель (свернули окно,
   * Alt+Tab, Win: тогда «отпустили» до страницы не доходит). Картинки доезжают до ближайшего места
   */
  const finishDrag = (pointerType: string, clientX: number) => {
    const d = drag.current;
    drag.current = null;
    if (pointerType !== "mouse") releaseHold();
    if (!d?.moved) return;
    const dx = clientX - d.x;
    const root = rootRef.current;
    const pulled = Math.abs(d.px);
    // Быстрый короткий взмах тоже листает
    const flick = Math.abs(d.v) > 0.5 && performance.now() - d.lt < 80 && Math.sign(d.v) === Math.sign(dx);
    const go = Math.abs(dx) > Math.min(90, d.w * 0.12) || (flick && Math.abs(dx) > 20);
    // Анимация продолжается с того места, куда картинку дотянули, и с той скоростью, с какой её вели.
    // Класс is-dragging снимается прямо здесь, в том же кадре, что и сброс сдвига и смена положения:
    // браузер ведёт картинки из текущей точки (раньше они прыгали на место — «щелчок»).
    // Кривая: начальный наклон подобран под скорость указателя, конец мягкий (ease-out), длительность
    // по оставшемуся пути, но не короче 380 мс — так «вставание на место» не выглядит резким
    const base = SPEED_MS[s.speed];
    const left = Math.max(1, go ? d.dist - pulled : pulled);
    const ms = Math.round(Math.min(base * 1.15, Math.max(380, base * (0.55 + 0.6 * (left / d.dist)))));
    const recent = performance.now() - d.lt < 80;
    const toward = go ? Math.sign(d.v) === Math.sign(d.px) : Math.sign(d.v) !== Math.sign(d.px);
    const v = recent && toward ? Math.abs(d.v) : 0;
    const x1 = 0.3;
    const y1 = Math.min(1, Math.max(0.12, (v * ms * x1) / left));
    if (root) {
      root.classList.remove("is-dragging");
      root.style.setProperty("--pc-speed", `${ms}ms`);
      root.style.setProperty("--pc-ease", `cubic-bezier(${x1}, ${y1.toFixed(3)}, 0.22, 1)`);
      window.clearTimeout(speedTimer.current);
      speedTimer.current = window.setTimeout(() => {
        root.style.setProperty("--pc-speed", `${base}ms`);
        root.style.removeProperty("--pc-ease");
      }, ms + 80);
    }
    const st = stageRef.current;
    if (st) {
      delete st.dataset.drag;
      st.style.removeProperty("--pc-reveal");
    }
    setDragPx(0);
    setDragging(false);
    suppressClick.current = true;
    window.setTimeout(() => (suppressClick.current = false), 0);
    if (go) step(dx < 0 ? 1 : -1);
  };

  // Окно потеряло фокус или вкладку скрыли посреди перетаскивания: заканчиваем его сразу
  const finishRef = useRef(finishDrag);
  finishRef.current = finishDrag;
  useEffect(() => {
    const stop = () => {
      const d = drag.current;
      if (d) finishRef.current("blur", d.x + d.px);
    };
    const onVis = () => {
      if (document.hidden) stop();
    };
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  // Клик после перетаскивания не открывает окно картинок (useZoom слушает клики на всей странице)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onClick = (ev: MouseEvent) => {
      if (!suppressClick.current) return;
      suppressClick.current = false;
      ev.stopPropagation();
      ev.preventDefault();
    };
    el.addEventListener("click", onClick, true);
    return () => el.removeEventListener("click", onClick, true);
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(holdTimer.current);
      window.clearTimeout(speedTimer.current);
      window.clearTimeout(settleTimer.current);
    },
    [],
  );

  // Превью активной картинки всегда в поле зрения (на телефоне строка превью прокручивается)
  useEffect(() => {
    if (s.indicator !== "thumbs") return;
    const row = rootRef.current?.querySelector<HTMLElement>(".pc-ind--thumbs");
    const dot = row?.querySelector<HTMLElement>(".pc-dot.is-active");
    if (!row || !dot || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: dot.offsetLeft - row.clientWidth / 2 + dot.offsetWidth / 2, behavior: "smooth" });
  }, [real, s.indicator]);

  if (n === 0) return null;
  const cur = images[real] ?? images[0];
  const pad = (k: number) => String(k).padStart(2, "0");
  const ui = s.ui;
  const atStart = !s.loop && active === 0;
  const atEnd = !s.loop && active === n - 1;

  const arrow = (dir: -1 | 1, cls: string) => (
    <button
      type="button"
      className={`pc-arrow ${cls}`}
      aria-label={dir < 0 ? t.prev : t.next}
      disabled={dir < 0 ? atStart : atEnd}
      onClick={() => step(dir)}
    >
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d={dir < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );

  // Индикатор: у активной точки (линии) полоска заполняется, пока идёт автопрокрутка
  const fill = autoplay ? <span key={`f${active}-${cycle}`} className="pc-fill" aria-hidden="true" /> : null;
  let indicator = null;
  if (n > 1 && s.indicator !== "none") {
    if (s.indicator === "numbers") {
      indicator = (
        <div className="pc-ind pc-ind--numbers" aria-hidden="true">
          <span>{pad(real + 1)}</span>
          <span className="pc-num-line">
            <span className="pc-num-done" style={{ transform: `scaleX(${(real + (autoplay ? 0 : 1)) / n})` }} />
            {autoplay && <span key={`f${active}-${cycle}`} className="pc-num-fill" style={{ left: `${(real / n) * 100}%`, width: `${100 / n}%` }} />}
          </span>
          <span>{pad(n)}</span>
        </div>
      );
    } else {
      indicator = (
        <div className={`pc-ind pc-ind--${s.indicator}`} role="tablist" aria-label={t.label}>
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              role="tab"
              aria-selected={i === real}
              aria-label={`${t.go} ${i + 1} / ${n}`}
              className={`pc-dot ${i === real ? "is-active" : ""}`}
              onClick={() => goToReal(i)}
            >
              {s.indicator === "thumbs" && (
                <img {...imgProps(img.src, "120px")} alt="" loading="lazy" decoding="async" draggable={false} style={{ objectPosition: img.position }} />
              )}
              {s.indicator === "pills" ? (
                // Точка — настоящий элемент с обрезкой: заливка (сколько осталось до перелистывания) идёт строго внутри неё,
                // в том числе пока точка вытягивается
                <span className="pc-pill" aria-hidden="true">
                  {i === real && fill}
                </span>
              ) : (
                i === real && fill
              )}
            </button>
          ))}
        </div>
      );
    }
  }
  const counter = s.counter && n > 1 ? <span className="pc-counter">{`${pad(real + 1)} / ${pad(n)}`}</span> : null;
  const bottomArrows = s.arrows !== "none" && n > 1;

  const nav = (
    <div className="pc-nav">
      {bottomArrows && arrow(-1, `pc-arrow--bottom ${s.arrows === "sides" ? "pc-phone-only" : ""}`)}
      {indicator}
      {bottomArrows && arrow(1, `pc-arrow--bottom ${s.arrows === "sides" ? "pc-phone-only" : ""}`)}
    </div>
  );
  const navHasContent = !!indicator || (bottomArrows && s.arrows === "bottom") || bottomArrows;

  return (
    <div
      ref={rootRef}
      className={[
        "pc",
        `pc--${s.style}`,
        `pc--${s.size}`,
        `pc-ui-${ui}`,
        `pc--ind-${s.indicatorPlace}`,
        `pc--cap-${s.captions}`,
        `pc-fit-${s.fit}`,
        playing ? "is-playing" : "",
        dragging ? "is-dragging" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={
        {
          "--pc-ratio": s.ratio.replace(":", " / "),
          "--pc-speed": `${SPEED_MS[s.speed]}ms`,
          "--pc-autoplay": `${s.autoplay}s`,
          "--pc-dim-bg": dimBackground(s.dim, s.dimColor),
        } as CSSProperties
      }
      role="region"
      aria-roledescription="carousel"
      aria-label={t.label}
    >
      <div
        ref={frameRef}
        className="pc-frame"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={(ev) => {
          // Браузер отпустил указатель сам (окно свернули): заканчиваем там, где картинку оставили
          // (палец ведут touch-события, у них свой конец)
          const d = drag.current;
          if (ev.pointerType !== "touch" && d && d.id === ev.pointerId) finishDrag(ev.pointerType, d.x + d.px);
        }}
      >
        <div ref={stageRef} className="pc-stage">
          {Array.from({ length: vn }, (_, i) => {
            const img = images[i % n];
            const slot = slots[i] ?? { v: 2, instant: true };
            const isActive = i === active;
            const abs = Math.abs(slot.v);
            // Окно картинок открывает только центральная: клик по боковой листает к ней
            const shown = isActive ? img : { ...img, viewer: false, lens: 0 };
            // Спрятанные за краем: «до» (слева) и «после» (справа). При перетаскивании картинка с той стороны,
            // куда тянут, проявляется (CSS: --pc-reveal, data-drag)
            // Проявляется только ближайшая спрятанная (ровно через одну от центральной); дальние лежат там же, под ней
            const trueD = deltaOf(i, active);
            const hidden = abs >= 2 ? (trueD === -2 ? "is-hidden is-before" : trueD === 2 ? "is-hidden is-after" : "is-hidden") : "";
            return (
              <figure
                key={`${img.id}~${Math.floor(i / n)}`}
                className={`pc-item ${isActive ? "is-active" : ""} ${abs === 1 ? "is-side" : ""} ${hidden}`}
                data-pc-img={img.id}
                style={
                  {
                    "--pc-sign": Math.sign(slot.v),
                    "--pc-abs": abs,
                    "--pc-ar": arOf(img),
                    transition: slot.instant ? "none" : undefined,
                  } as CSSProperties
                }
                aria-hidden={isActive ? undefined : true}
                onClick={() => {
                  if (!isActive && abs === 1) goTo(i);
                }}
              >
                {/* Рамка картинки. При «Whole image» она по размеру самой картинки (а не всей рамки карусели),
                    поэтому затемнение боковых, подпись поверх и кружок «развернуть» не выходят за края картинки */}
                <div className="pc-box">
                  <FigureMedia img={shown} ratio="natural" eager={eager && abs <= 1} />
                  {s.captions === "over" && (
                    <div className="pc-cap-over">
                      <FigureCaption img={img} showTitle={showTitle} showCaption={showCaption} />
                    </div>
                  )}
                </div>
              </figure>
            );
          })}
          {s.indicatorPlace === "over" && (indicator || counter) && (
            <div className="pc-over">
              {counter}
              {indicator}
            </div>
          )}
        </div>
        {s.arrows === "sides" && n > 1 && (
          <>
            {arrow(-1, "pc-arrow--side pc-arrow--prev")}
            {arrow(1, "pc-arrow--side pc-arrow--next")}
          </>
        )}
      </div>

      {s.captions === "below" && (
        <div className="pc-caption" aria-live="polite">
          <FigureCaption img={cur} showTitle={showTitle} showCaption={showCaption} />
        </div>
      )}

      {(s.indicatorPlace === "below" || bottomArrows) && navHasContent && (
        <div className="pc-bottom">
          {s.indicatorPlace === "below" && counter}
          {s.indicatorPlace === "below" ? (
            nav
          ) : (
            <div className="pc-nav">
              {bottomArrows && arrow(-1, `pc-arrow--bottom ${s.arrows === "sides" ? "pc-phone-only" : ""}`)}
              {bottomArrows && arrow(1, `pc-arrow--bottom ${s.arrows === "sides" ? "pc-phone-only" : ""}`)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
