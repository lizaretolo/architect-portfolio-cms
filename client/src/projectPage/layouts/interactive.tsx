import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { Lang } from "../../admin/types";
import type { ImageView } from "../types";
import { FigureCaption, FigureMedia, ratioFor } from "./parts";

/** Подписи кнопок раскладок на языках сайта */
const STRINGS: Record<Lang, { prev: string; next: string; compare: string }> = {
  pl: { prev: "Poprzednie zdjęcia", next: "Następne zdjęcia", compare: "Przesuń, aby porównać" },
  en: { prev: "Previous images", next: "Next images", compare: "Drag to compare" },
  uk: { prev: "Попередні фото", next: "Наступні фото", compare: "Потягніть, щоб порівняти" },
};
const stringsFor = (lang: Lang) => STRINGS[lang] ?? STRINGS.en;

/**
 * Нажали на картинку ленты, пока она ещё ехала (докатывалась после пальца, прилипала к картинке, доезжала после
 * перетаскивания мышью): окно картинок открывается «полётом» из этой картинки, а лента под ним продолжала двигаться,
 * и полёт начинался не оттуда — «щелчок». Теперь лента замирает на месте, прилипание выключено (data-frozen,
 * CSS в project-page.css), пока посетитель снова не коснётся ленты.
 */
function freezeForViewer(el: HTMLElement, e: MouseEvent) {
  if (!(e.target as Element | null)?.closest?.(".pp-zoomable")) return;
  el.dataset.frozen = "";
  el.scrollTo({ left: el.scrollLeft, behavior: "instant" as ScrollBehavior });
  const thaw = () => {
    delete el.dataset.frozen;
    el.removeEventListener("pointerdown", thaw);
    el.removeEventListener("wheel", thaw);
  };
  el.addEventListener("pointerdown", thaw);
  el.addEventListener("wheel", thaw, { passive: true });
}

/** Пропорции картинки (ширина / высота); неизвестные: 3:2 */
const aspect = (img: ImageView) => (img.w && img.h ? img.w / img.h : 1.5);

function ArrowIcon({ left }: { left?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d={left ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Лента картинок: ряд одной высоты, который листается по горизонтали.
 * Палец и колесо прокручивают ленту как обычно (со «шагом» на картинку), мышью ленту можно тянуть,
 * стрелки сдвигают на ширину экрана. После перетаскивания клик не открывает окно-карусель.
 */
export function ImageStrip({
  images,
  size,
  showTitle,
  showCaption,
  eager,
  lang,
}: {
  images: ImageView[];
  size: "small" | "medium" | "large";
  showTitle: boolean;
  showCaption: boolean;
  eager: boolean;
  lang: Lang;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [dragging, setDragging] = useState(false);
  const t = stringsFor(lang);

  const update = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdges({ start: el.scrollLeft <= 2, end: el.scrollLeft >= max - 2 });
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    // Клик после перетаскивания не должен открывать окно-карусель: useZoom слушает клики на всей странице,
    // поэтому гасим его раньше, на самой ленте (фаза перехвата)
    const onClickCapture = (e: MouseEvent) => {
      if (!suppressClick.current) return freezeForViewer(el, e);
      suppressClick.current = false;
      e.stopPropagation();
      e.preventDefault();
    };
    el.addEventListener("click", onClickCapture, true);
    // Картинки догружаются: ширина ленты меняется
    const imgs = Array.from(el.querySelectorAll("img"));
    imgs.forEach((i) => i.addEventListener("load", update));
    return () => {
      ro.disconnect();
      el.removeEventListener("click", onClickCapture, true);
      imgs.forEach((i) => i.removeEventListener("load", update));
    };
  }, [update, images.length]);

  const scrollByPage = (dir: -1 | 1) => {
    const el = track.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || !track.current) return;
    drag.current = { x: e.clientX, left: track.current.scrollLeft, moved: false };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = track.current;
    if (!d || !el) return;
    // Кнопку отпустили вне окна (браузер свернули посреди перетаскивания): заканчиваем, а не тянем дальше
    if (e.buttons === 0) {
      endDrag();
      return;
    }
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 6) {
      d.moved = true;
      setDragging(true);
      el.setPointerCapture(e.pointerId);
    }
    if (d.moved) el.scrollLeft = d.left - dx;
  };
  const endDrag = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) {
      suppressClick.current = true;
      // если клика после отпускания не было (отпустили вне ленты), сбросить флаг
      window.setTimeout(() => (suppressClick.current = false), 0);
      setDragging(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") scrollByPage(1);
    else if (e.key === "ArrowLeft") scrollByPage(-1);
    else return;
    e.preventDefault();
  };

  const scrollable = !(edges.start && edges.end);

  return (
    <div className={`pp-strip pp-strip--${size}`}>
      <div
        ref={track}
        className={`pp-strip-track ${dragging ? "is-dragging" : ""}`}
        onScroll={update}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onKeyDown={onKeyDown}
      >
        {images.map((img, i) => (
          <figure key={img.id} className="pp-figure pp-strip-item" style={{ ["--pp-ar" as string]: aspect(img) } as CSSProperties}>
            <FigureMedia img={img} ratio="natural" eager={eager && i < 3} />
            <FigureCaption img={img} showTitle={showTitle} showCaption={showCaption} />
          </figure>
        ))}
      </div>
      {scrollable && (
        <div className="pp-strip-nav">
          <button type="button" className="pp-strip-arrow" aria-label={t.prev} disabled={edges.start} onClick={() => scrollByPage(-1)}>
            <ArrowIcon left />
          </button>
          <button type="button" className="pp-strip-arrow" aria-label={t.next} disabled={edges.end} onClick={() => scrollByPage(1)}>
            <ArrowIcon />
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * «Images in a row» с лентой на телефоне: лента бесконечная. После последней картинки снова идёт первая, а с первой
 * можно смахнуть вправо и попасть на последнюю.
 *
 * Как устроено: после настоящих картинок стоят две копии ряда (класс pp-loop-clone; на компьютере они скрыты, поэтому
 * сетка и анимации появления их не видят). На телефоне лента сразу встаёт на начало первой копии, а когда прокрутка
 * останавливается слишком близко к краю, незаметно перескакивает на ту же картинку в соседнем наборе (ровно на ширину
 * одного набора, поэтому кадр не меняется).
 */
export function LoopRow({
  images,
  className,
  style,
  renderItem,
}: {
  images: ImageView[];
  className: string;
  style: CSSProperties;
  renderItem: (img: ImageView, i: number, clone: boolean) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || images.length < 2) return;
    const mq = window.matchMedia("(max-width: 900px)");
    const setWidth = () => {
      const first = el.children[0] as HTMLElement | undefined;
      const copy = el.children[images.length] as HTMLElement | undefined;
      return first && copy ? copy.offsetLeft - first.offsetLeft : 0;
    };
    const toMiddle = () => {
      if (!mq.matches) return;
      const w = setWidth();
      if (w > 0) el.scrollLeft = w;
    };
    let t = 0;
    const settle = () => {
      // Пока ленту тянут мышью или она доезжает после этого, не перескакиваем (перескок сделает конец доводки)
      if (!mq.matches || grab || el.dataset.grab !== undefined || el.dataset.frozen !== undefined) return;
      const w = setWidth();
      if (w <= 0) return;
      const x = el.scrollLeft;
      if (x < w * 0.5) el.scrollLeft = x + w;
      else if (x >= w * 1.5) el.scrollLeft = x - w;
    };
    const onScroll = () => {
      window.clearTimeout(t);
      t = window.setTimeout(settle, 140);
    };
    toMiddle();
    // Картинки догружаются и меняют ширину набора: пока посетитель не листал, держим ленту на начале копии
    let touched = false;
    const ro = new ResizeObserver(() => {
      if (!touched) toMiddle();
    });
    ro.observe(el);
    const onTouch = () => (touched = true);
    el.addEventListener("pointerdown", onTouch);
    el.addEventListener("scroll", onScroll, { passive: true });
    mq.addEventListener("change", toMiddle);

    // ---- Мышь: ленту можно тянуть (узкое окно, вертикальный монитор: там лента, а пальца нет) ----
    // Пока тянут, прилипание к картинкам выключено (data-grab); после отпускания лента с учётом скорости
    // плавно доезжает до ближайшей картинки, потом прилипание включается снова. Клик после перетаскивания
    // не открывает окно картинок
    let grab: { x: number; left: number; moved: boolean; v: number; lt: number; lx: number; id: number } | null = null;
    let suppress = false;
    let snapTimer = 0;
    const snapTargets = () => {
      const r = el.getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
      return Array.from(el.children)
        .filter((c) => (c as HTMLElement).offsetWidth > 0)
        .map((c) => el.scrollLeft + c.getBoundingClientRect().left - r.left - pad);
    };
    const onDown = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || !mq.matches) return;
      window.clearTimeout(snapTimer);
      grab = { x: e.clientX, left: el.scrollLeft, moved: false, v: 0, lt: performance.now(), lx: e.clientX, id: e.pointerId };
    };
    const endGrab = () => {
      const g = grab;
      grab = null;
      if (!g?.moved) return;
      // Курсор «тянет» только пока кнопка зажата (как в карусели); доводка идёт уже с обычным курсором
      delete el.dataset.grabbing;
      suppress = true;
      window.setTimeout(() => (suppress = false), 0);
      // Куда лента доехала бы по инерции (скорость за последние кадры), и ближайшая к этому картинка
      const recent = performance.now() - g.lt < 80;
      const projected = el.scrollLeft - (recent ? g.v : 0) * 220;
      const targets = snapTargets().sort((a, b) => a - b);
      const nearest = (x: number) =>
        targets.reduce((bi, b, i) => (Math.abs(b - x) < Math.abs(targets[bi] - x) ? i : bi), 0);
      // Инерция уносит не дальше чем на одну картинку от той, где ленту отпустили
      const here = nearest(el.scrollLeft);
      const want = nearest(projected);
      const to = targets[Math.max(here - 1, Math.min(here + 1, want))] ?? el.scrollLeft;
      el.scrollTo({ left: to, behavior: "smooth" });
      snapTimer = window.setTimeout(() => {
        delete el.dataset.grab;
        settle();
      }, 650);
    };
    const onMove = (e: globalThis.PointerEvent) => {
      const g = grab;
      if (!g || e.pointerId !== g.id) return;
      // Кнопку отпустили вне окна (браузер свернули): заканчиваем
      if (e.buttons === 0) return endGrab();
      const dx = e.clientX - g.x;
      if (!g.moved) {
        if (Math.abs(dx) < 6) return;
        g.moved = true;
        touched = true;
        el.dataset.grab = "";
        el.dataset.grabbing = "";
        el.setPointerCapture(e.pointerId);
      }
      const now = performance.now();
      const dt = now - g.lt;
      if (dt > 0) g.v = 0.65 * ((e.clientX - g.lx) / dt) + 0.35 * g.v;
      g.lt = now;
      g.lx = e.clientX;
      el.scrollLeft = g.left - dx;
    };
    const onClickCapture = (e: MouseEvent) => {
      if (!suppress) {
        // Окно картинок открывается из этой картинки: лента замирает, доводка и перескок отменяются
        window.clearTimeout(t);
        window.clearTimeout(snapTimer);
        delete el.dataset.grab;
        return freezeForViewer(el, e);
      }
      suppress = false;
      e.stopPropagation();
      e.preventDefault();
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", endGrab);
    el.addEventListener("pointercancel", endGrab);
    el.addEventListener("lostpointercapture", endGrab);
    el.addEventListener("click", onClickCapture, true);
    window.addEventListener("blur", endGrab);

    return () => {
      window.clearTimeout(t);
      window.clearTimeout(snapTimer);
      ro.disconnect();
      delete el.dataset.grab;
      delete el.dataset.grabbing;
      el.removeEventListener("pointerdown", onTouch);
      el.removeEventListener("scroll", onScroll);
      mq.removeEventListener("change", toMiddle);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", endGrab);
      el.removeEventListener("pointercancel", endGrab);
      el.removeEventListener("lostpointercapture", endGrab);
      el.removeEventListener("click", onClickCapture, true);
      window.removeEventListener("blur", endGrab);
    };
  }, [images.length]);

  return (
    <div ref={ref} className={`${className} pp-loop`} style={style}>
      {images.map((img, i) => renderItem(img, i, false))}
      {images.length > 1 && [0, 1].flatMap((set) => images.map((img, i) => renderItem(img, i + (set + 1) * 1000, true)))}
    </div>
  );
}

/**
 * «До / после»: две картинки одна над другой, граница между ними двигается.
 * left-right: граница вертикальная, тянется влево-вправо; top-bottom: горизонтальная, вверх-вниз.
 * Клик (касание) по картинке переносит границу туда; тянуть можно за любое место (на телефоне при top-bottom
 * только за ручку, чтобы страница прокручивалась пальцем). Стрелки клавиатуры двигают ручку.
 */
export function Compare({
  before,
  after,
  direction,
  start,
  showTitle,
  showCaption,
  eager,
  lang,
}: {
  before: ImageView;
  after: ImageView;
  direction: "left-right" | "top-bottom";
  start: number;
  showTitle: boolean;
  showCaption: boolean;
  eager: boolean;
  lang: Lang;
}) {
  const [pos, setPos] = useState(start);
  const stage = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const horizontal = direction === "left-right";
  const t = stringsFor(lang);

  // В редакторе начальное положение меняется: показываем его сразу
  useEffect(() => setPos(start), [start]);

  const moveTo = (clientX: number, clientY: number) => {
    const r = stage.current?.getBoundingClientRect();
    if (!r) return;
    const v = horizontal ? ((clientX - r.left) / r.width) * 100 : ((clientY - r.top) / r.height) * 100;
    setPos(Math.round(Math.min(100, Math.max(0, v)) * 10) / 10);
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    moveTo(e.clientX, e.clientY);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    // Кнопку мыши отпустили вне окна (браузер свернули): ручка больше не идёт за курсором
    if (e.pointerType === "mouse" && e.buttons === 0) {
      dragging.current = false;
      return;
    }
    moveTo(e.clientX, e.clientY);
  };

  // Окно потеряло фокус посреди перетаскивания ручки: отпускаем
  useEffect(() => {
    const stop = () => (dragging.current = false);
    window.addEventListener("blur", stop);
    return () => window.removeEventListener("blur", stop);
  }, []);
  const onUp = () => (dragging.current = false);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    const back = horizontal ? "ArrowLeft" : "ArrowUp";
    const fwd = horizontal ? "ArrowRight" : "ArrowDown";
    if (e.key === back) setPos((p) => Math.max(0, p - step));
    else if (e.key === fwd) setPos((p) => Math.min(100, p + step));
    else if (e.key === "Home") setPos(0);
    else if (e.key === "End") setPos(100);
    else return;
    e.preventDefault();
  };

  // «До» лежит сверху и обрезается по границе
  const clip = horizontal ? `inset(0 ${100 - pos}% 0 0)` : `inset(0 0 ${100 - pos}% 0)`;
  const noZoom = { ...before, viewer: false, lens: 0 };
  const noZoomAfter = { ...after, viewer: false, lens: 0 };

  return (
    // --pp-ar и на figure: подпись под картинкой той же ширины, что и сама картинка (project-page.css)
    <figure className="pp-figure pp-compare-figure" style={{ ["--pp-ar" as string]: aspect(after) } as CSSProperties}>
      <div
        ref={stage}
        className={`pp-compare pp-compare--${direction}`}
        style={
          { aspectRatio: ratioFor(after, "natural"), ["--pp-pos" as string]: `${pos}%`, ["--pp-ar" as string]: aspect(after) } as CSSProperties
        }
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onLostPointerCapture={onUp}
      >
        <FigureMedia img={noZoomAfter} ratio="natural" eager={eager} className="pp-compare-after" />
        <div className="pp-compare-before" style={{ clipPath: clip }}>
          <FigureMedia img={noZoom} ratio="natural" eager={eager} />
        </div>
        {showTitle && before.title && <span className="pp-compare-tag pp-compare-tag--before">{before.title}</span>}
        {showTitle && after.title && <span className="pp-compare-tag pp-compare-tag--after">{after.title}</span>}
        <div
          className="pp-compare-handle"
          role="slider"
          tabIndex={0}
          aria-label={t.compare}
          aria-orientation={horizontal ? "horizontal" : "vertical"}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(pos)}
          onKeyDown={onKey}
        >
          <span className="pp-compare-knob" aria-hidden="true">
            <ArrowIcon left />
            <ArrowIcon />
          </span>
        </div>
      </div>
      {showCaption && (before.caption || after.caption || before.credit) && (
        <figcaption>
          {[before.caption, after.caption].filter(Boolean).map((c, i) => (
            <span key={i} className="pp-figure-caption">
              {c}
            </span>
          ))}
          {(before.credit || after.credit) && (
            <small className="pp-figure-credit">{[...new Set([before.credit, after.credit].filter(Boolean))].join(", ")}</small>
          )}
        </figcaption>
      )}
    </figure>
  );
}
