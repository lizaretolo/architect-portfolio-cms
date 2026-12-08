import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { useGrabCursor } from "../../../utils/grabCursor";
import { useNoNativePan } from "../../../utils/noNativePan";
import { useSwipeClose } from "../../../utils/swipeClose";
import { Arrow } from "../../ui/Arrow";
import { imgProps, markLoaded, onImageLoad, SIZES } from "../../../utils/images";
import "../../../styles/lightbox.css";

export interface LightboxImage {
  src: string;
  alt: string;
  /** Точка фокуса, как в редакторе проекта, например "35% 60%" */
  position?: string;
  /** Уже скачанная миниатюра (из шторки): видна, пока грузится большая копия */
  thumb?: string;
}

interface ProjectLightboxProps {
  images: LightboxImage[];
  /** С какой картинки открыть (по которой кликнули в шторке) */
  startIndex: number;
  /** Название проекта: показывается слева в верхней панели */
  title?: string;
  onClose: () => void;
  /**
   * Клик по центральной картинке (переход на страницу проекта).
   * Если не передан, центральная картинка не кликается и стрелки на ней нет.
   */
  onOpenProject?: () => void;
  /** Адрес страницы проекта: пока курсор над центральной картинкой, страница подгружается заранее */
  prefetchHref?: string;
  /** Окно открыто при возврате со страницы проекта: без анимации появления, чтобы в него сразу «влетела» картинка */
  restored?: boolean;
}

const SWIPE_DISTANCE = 48; // сколько пикселей нужно протянуть, чтобы листнуть
const CLOSE_MS = 420; // совпадает с длительностью анимаций закрытия в lightbox.css
// Колесо мыши: сколько нужно прокрутить для одной картинки и пауза после листания (мс)
const WHEEL_THRESHOLD = 30;
const WHEEL_COOLDOWN_MS = 450;
// Стрелки на клавиатуре: небольшая пауза между листаниями (и при удержании клавиши)
const KEY_COOLDOWN_MS = 350;
const NAV_COOLDOWN_MS = 450; // сразу после листания клик по фону не закрывает окно
const SETTLE_MS = 300; // через сколько после листания включаются лупа, стрелка и переход на проект (не ждём конца анимации)

/**
 * Место картинки на сцене. v: 0 центр, ±1 боковые, ±2 спрятаны за краем (знак = сторона).
 * instant: перенести без анимации (картинка при этом невидима).
 */
interface Slot {
  v: number;
  instant: boolean;
}

/** Расстояние от активной картинки до данной по кругу: ... -2, -1, 0, 1, 2 ... */
function circularDelta(index: number, active: number, count: number) {
  let d = (((index - active) % count) + count) % count;
  if (d > count / 2) d -= count;
  return d;
}

const clampSlot = (d: number) => Math.max(-2, Math.min(2, d));

/** Положение и вид картинки в зависимости от её места на сцене */
function slideStyle({ v, instant }: Slot): CSSProperties {
  const abs = Math.abs(v);
  const side = v < 0 ? -1 : 1;
  const noAnim: CSSProperties = instant ? { transition: "none" } : {};

  if (abs === 0) {
    return { ...noAnim, "--cf-x": 0, "--cf-side": 0, "--cf-scale": 1, "--cf-dim": 0, "--cf-opacity": 1, zIndex: 3 } as CSSProperties;
  }
  if (abs === 1) {
    return {
      ...noAnim,
      "--cf-side": side,
      "--cf-x": side,
      "--cf-scale": 0.58,
      "--cf-dim": 0.62,
      "--cf-opacity": 1,
      zIndex: 2,
    } as CSSProperties;
  }
  // Спрятанные: за краем экрана, невидимы и некликабельны
  return {
    ...noAnim,
    "--cf-side": side,
    "--cf-x": side * 1.8,
    "--cf-scale": 0.45,
    "--cf-dim": 0.8,
    "--cf-opacity": 0,
    zIndex: 1,
    pointerEvents: "none",
  } as CSSProperties;
}

export function ProjectLightbox({ images: realImages, startIndex, title, onClose, onOpenProject, prefetchHref, restored }: ProjectLightboxProps) {
  // При 3–4 картинках ряд внутри повторяется: по бокам всегда по две картинки, и боковая не исчезает посреди
  // анимации, чтобы тут же появиться с другой стороны. Индексы ниже «виртуальные», настоящая картинка: i % realCount.
  // Наружу номер не уходит; переходы на страницу проекта ищут .cf-slide.is-active, у копии он такой же
  const realCount = realImages.length;
  const images = useMemo(() => (realCount >= 3 && realCount < 5 ? [...realImages, ...realImages] : realImages), [realImages, realCount]);
  const count = images.length;
  const initial = Math.min(Math.max(startIndex, 0), Math.max(count - 1, 0));

  const [active, setActive] = useState(initial);
  const [slots, setSlots] = useState<Slot[]>(() =>
    images.map((_, i) => ({ v: clampSlot(circularDelta(i, initial, count)), instant: false }))
  );
  const [leaving, setLeaving] = useState(false);
  // Номер картинки, которая уже полностью встала в центр. Лупа и стрелка работают только у неё
  const [settledFor, setSettledFor] = useState<number | null>(null);

  // Копии состояния для обработчиков, которые срабатывают чаще, чем перерисовывается React
  const activeRef = useRef(initial);
  const slotsRef = useRef(slots);
  const tokenRef = useRef(0);
  const leavingRef = useRef(false);

  const rootRef = useRef<HTMLDivElement>(null);
  // Курсор «тянет», пока кнопка мыши зажата (перетаскивание листает картинки)
  useGrabCursor(rootRef);
  // Свайп пальцем браузер не считает прокруткой (иначе после свайпа первое касание пропадало: utils/noNativePan.ts)
  useNoNativePan(rootRef);
  const dragRef = useRef<{ x: number; id: number } | null>(null);
  const movedRef = useRef(false); // после свайпа браузер шлёт click: его нужно проигнорировать
  const downOnBgRef = useRef(false); // нажатие началось на фоне (а не на картинке, точке, крестике)
  const lastNavRef = useRef(0);

  /**
   * Переход на картинку next. Каждая картинка идёт по кратчайшему пути:
   *  - уходит за край с той стороны, где стояла (не пробегает через весь экран);
   *  - если ей нужно оказаться по другую сторону, она сначала невидимо переносится
   *    за тот край и выезжает уже оттуда.
   */
  const navigateTo = useCallback(
    (next: number) => {
      if (count < 2 || next === activeRef.current) return;
      lastNavRef.current = Date.now();

      const prev = slotsRef.current;
      const from: Slot[] = [];
      const to: Slot[] = [];
      let needPrepare = false;

      for (let i = 0; i < count; i++) {
        const d = circularDelta(i, next, count);
        const p = prev[i].v;

        let target: number;
        if (Math.abs(d) >= 2) {
          const side = p !== 0 ? Math.sign(p) : Math.sign(d) || 1;
          target = side * 2;
        } else {
          target = d;
        }

        if (target !== 0 && p !== 0 && Math.sign(p) !== Math.sign(target)) {
          from.push({ v: Math.sign(target) * 2, instant: true });
          needPrepare = true;
        } else {
          from.push({ v: p, instant: false });
        }
        to.push({ v: target, instant: false });
      }

      activeRef.current = next;
      slotsRef.current = to;
      setActive(next);

      const token = ++tokenRef.current;
      if (needPrepare) {
        setSlots(from);
        // Два кадра: браузер успевает поставить картинки на новые места без анимации
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (token === tokenRef.current) setSlots(to);
          })
        );
      } else {
        setSlots(to);
      }
    },
    [count]
  );

  const go = useCallback(
    (step: number) => navigateTo((((activeRef.current + step) % count) + count) % count),
    [count, navigateTo]
  );

  // Листание стрелками клавиатуры с паузой: любое листание запоминает время, пока пауза не прошла, стрелки игнорируются
  const lastNavAt = useRef(0);
  const goKey = useCallback(
    (step: number) => {
      const now = performance.now();
      if (now - lastNavAt.current < KEY_COOLDOWN_MS) return;
      lastNavAt.current = now;
      go(step);
    },
    [go]
  );

  const close = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    // Если картинка ещё «летит» в окно (возврат со страницы проекта), она гаснет вместе с ним
    window.dispatchEvent(new Event("cf-closing"));
    window.setTimeout(onClose, CLOSE_MS);
  }, [onClose]);

  // Клавиатура: Esc закрывает, стрелки листают. Остальные клавиши прокрутки страницы под окном блокируем
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      switch (e.key) {
        case "Escape":
          // Пока открыто меню-бургер, Esc закрывает сначала его (это делает страница)
          if (document.querySelector(".contact-drawer.is-open")) return;
          e.preventDefault();
          e.stopPropagation();
          close();
          break;
        case "ArrowLeft":
          e.preventDefault();
          goKey(-1);
          break;
        case "ArrowRight":
          e.preventDefault();
          goKey(1);
          break;
        case "ArrowUp":
        case "ArrowDown":
        case "PageUp":
        case "PageDown":
        case "Home":
        case "End":
        case " ":
          e.preventDefault();
          break;
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [close, goKey]);

  // После каждого листания ждём, пока картинка доедет до центра, и только потом включаем лупу и стрелку
  useEffect(() => {
    const t = window.setTimeout(() => setSettledFor(active), SETTLE_MS);
    return () => window.clearTimeout(t);
  }, [active]);

  // Пока окно открыто, у body стоит класс cf-lightbox-open: по нему lightbox.css делает шапку непрозрачной
  // и убирает затемнение у меню-бургера (само окно уже тёмное)
  // При закрытии класс снимается сразу, чтобы шапка плавно возвращалась вместе с затуханием окна
  useEffect(() => {
    if (leaving) return;
    document.body.classList.add("cf-lightbox-open");
    return () => document.body.classList.remove("cf-lightbox-open");
  }, [leaving]);

  // Переход по ссылке-якорю из шапки или из меню-бургера закрывает окно (страница при этом прокручивается)
  useEffect(() => {
    const onDocClick = (e: Event) => {
      const link = (e.target as Element | null)?.closest?.("a[href^='#']");
      if (!link || rootRef.current?.contains(link)) return;
      if (link.closest(".site-header, .contact-drawer")) close();
    };
    document.addEventListener("click", onDocClick, true);
    return () => document.removeEventListener("click", onDocClick, true);
  }, [close]);

  // Колесо мыши листает картинки: вниз (или вправо) вперёд, вверх (или влево) назад.
  // Страница под окном при этом не прокручивается, поэтому не пропадает полоса прокрутки и шапка не дёргается.
  // Один «щелчок» колеса или один жест на тачпаде листает на одну картинку: пока идёт пауза после листания,
  // остальные события игнорируются, иначе тачпад пролистал бы сразу всё
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let lastAt = 0;
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (leavingRef.current) return;
      const now = performance.now();
      if (now - lastAt < WHEEL_COOLDOWN_MS) {
        acc = 0;
        return;
      }
      // Берём ту ось, по которой жест сильнее. Копим небольшие сдвиги тачпада до порога
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      acc += delta;
      if (Math.abs(acc) < WHEEL_THRESHOLD) return;
      go(acc > 0 ? 1 : -1);
      acc = 0;
      lastAt = now;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [go]);

  // Фокус уходит в окно, а после закрытия возвращается туда, где был
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    rootRef.current?.focus({ preventScroll: true });
    return () => previous?.focus?.({ preventScroll: true });
  }, []);

  // Свайп и перетаскивание мышью. Вверх или вниз — закрыть окно (utils/swipeClose.ts)
  const swipe = useSwipeClose(rootRef, close);
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button")) return;
    dragRef.current = { x: e.clientX, id: e.pointerId };
    movedRef.current = false;
    downOnBgRef.current = !(e.target as HTMLElement).closest("[data-keep]");
    swipe.begin(e.clientX, e.clientY, e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    const root = e.currentTarget;
    if (swipe.move(e.clientX, e.clientY, e.pointerId, () => root.setPointerCapture(e.pointerId))) {
      movedRef.current = true;
      return;
    }
    if (Math.abs(e.clientX - drag.x) > 10) movedRef.current = true;
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    dragRef.current = null;
    if (swipe.end()) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) >= SWIPE_DISTANCE) go(dx < 0 ? 1 : -1);
  };

  const onPointerCancel = () => {
    dragRef.current = null;
    swipe.cancel();
  };

  // Клик по фону закрывает. Не закрывает, если: нажали на картинку/точку/крестик, это был свайп,
  // или картинки только что листали (при быстрых кликах картинка уезжает из-под курсора)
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

  const onSlideClick = (index: number, delta: number) => {
    if (movedRef.current) return;
    if (delta === 0) {
      onOpenProject?.();
    } else if (Math.abs(delta) === 1) {
      navigateTo(index);
    }
  };

  // «Лупа»: точка, к которой приближается центральная картинка, следует за курсором
  const onSlideMove = (e: PointerEvent<HTMLDivElement>, isCenter: boolean) => {
    if (!isCenter || e.pointerType !== "mouse") return;
    // Пока картинка летит обратно в окно после возврата со страницы проекта, лупа не двигается
    if (document.documentElement.dataset.fly !== undefined) return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty("--cf-zx", `${Math.max(0, Math.min(100, x))}%`);
    el.style.setProperty("--cf-zy", `${Math.max(0, Math.min(100, y))}%`);
    // Первое движение после того, как курсор оказался на картинке: лупа плавно «подплывает» к курсору, а не прыгает
    if (!el.dataset.lens) {
      el.dataset.lens = "in";
      window.setTimeout(() => {
        if (el.dataset.lens === "in") el.dataset.lens = "on";
      }, 700);
    }
  };
  const onSlideLeave = (e: PointerEvent<HTMLDivElement>) => {
    delete e.currentTarget.dataset.lens;
  };

  if (count === 0) return null;

  const pad = (n: number) => String(n).padStart(2, "0");

  return createPortal(
    <div
      ref={rootRef}
      className={`cf-root ${leaving ? "is-leaving" : ""} ${restored ? "is-restored" : ""}`}
      // По этому адресу «вперёд» в браузере узнаёт, что открыта карусель именно этого проекта (utils/navigation.ts)
      data-project-href={prefetchHref}
      role="dialog"
      aria-modal="true"
      aria-label={title ? `${title}: gallery` : "Project gallery"}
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
        <button type="button" className="cf-close" data-keep aria-label="Close" onClick={close}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
            <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div className="cf-stage">
        {images.map((img, i) => {
          const isCenter = i === active;
          const isSettled = isCenter && settledFor === active;
          const delta = circularDelta(i, active, count);
          const clickable = isCenter ? !!onOpenProject : Math.abs(delta) === 1;
          return (
            <div
              key={`${img.src}-${i}`}
              className={`cf-slide ${isCenter ? "is-active" : ""} ${isSettled ? "is-settled" : ""} ${clickable ? "is-clickable" : ""}`}
              style={slideStyle(slots[i])}
              data-keep
              data-prefetch={isCenter && onOpenProject ? prefetchHref : undefined}
              aria-hidden={isCenter ? undefined : true}
              onClick={() => onSlideClick(i, isCenter ? 0 : delta)}
              onPointerMove={(e) => onSlideMove(e, isCenter)}
              onPointerLeave={onSlideLeave}
            >
              {/* Пока большая копия грузится, под ней видна миниатюра из шторки (она уже скачана): не пустой тёмный квадрат */}
              {img.thumb && (
                <span
                  className="cf-ph"
                  aria-hidden="true"
                  style={{ backgroundImage: `url("${img.thumb.replace(/["\\]/g, "\\$&")}")`, backgroundPosition: img.position }}
                />
              )}
              <img
                {...imgProps(img.src, SIZES.viewer)}
                ref={markLoaded}
                className="cf-img"
                alt={img.alt}
                draggable={false}
                decoding="async"
                onLoad={onImageLoad}
                style={img.position ? { objectPosition: img.position } : undefined}
              />
              {isCenter && onOpenProject && (
                <span className="cf-open" aria-hidden="true">
                  <Arrow />
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="cf-foot">
        {realCount > 1 && (
          <div className="cf-dots" data-keep role="tablist" aria-label="Images">
            {realImages.map((img, i) => (
              <button
                key={`dot-${img.src}-${i}`}
                type="button"
                role="tab"
                aria-selected={i === active % realCount}
                aria-label={`Image ${i + 1} of ${realCount}`}
                className={`cf-dot ${i === active % realCount ? "is-active" : ""}`}
                onClick={() => {
                  // Из повторов картинки берём ближайший к текущему месту
                  let best = i;
                  for (let v = i; v < count; v += realCount) {
                    if (Math.abs(circularDelta(v, active, count)) < Math.abs(circularDelta(best, active, count))) best = v;
                  }
                  navigateTo(best);
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
