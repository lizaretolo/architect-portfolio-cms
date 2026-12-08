import { useCallback, useRef, type RefObject } from "react";

/**
 * Закрытие окна картинок жестом вверх или вниз (пальцем или мышью с зажатой кнопкой).
 * Окно на главной (ProjectLightbox) и окно страницы проекта (PageGallery).
 *
 * Пока тянут, центральная картинка едет за указателем и чуть уменьшается, боковые расходятся в стороны,
 * фон светлеет, панель и подпись гаснут (CSS-переменные --cf-pull и --cf-pull-k на .cf-root, стили в lightbox.css).
 * Отпустили дальше PULL_CLOSE от высоты окна или резко смахнули — картинка улетает в ту сторону, боковые уезжают
 * вбок, окно закрывается (onClose: обычное закрытие окна). Иначе всё плавно возвращается.
 * Жест начинается, только если движение явно вертикальное; горизонтальное остаётся листанием.
 */
const START_PX = 12;
const PULL_CLOSE = 0.15;
/** На какой доле высоты окна «прогресс» (затухание фона, разлёт боковых) доходит до конца */
const PULL_FULL = 0.4;
const FLICK_V = 0.6;

interface Pull {
  x: number;
  y: number;
  id: number;
  on: boolean;
  dy: number;
  v: number;
  lt: number;
}

export function useSwipeClose(rootRef: RefObject<HTMLElement | null>, onClose: () => void) {
  const pull = useRef<Pull | null>(null);

  const setVars = (dy: number) => {
    const root = rootRef.current;
    if (!root) return;
    const k = Math.min(1, Math.abs(dy) / (window.innerHeight * PULL_FULL));
    root.style.setProperty("--cf-pull", `${dy.toFixed(1)}px`);
    root.style.setProperty("--cf-pull-k", k.toFixed(3));
  };

  /** Нажали (палец или мышь): жест ещё не начался, ждём направления */
  const begin = useCallback((x: number, y: number, id: number) => {
    if (rootRef.current?.dataset.swipeOut !== undefined) return;
    pull.current = { x, y, id, on: false, dy: 0, v: 0, lt: performance.now() };
  }, [rootRef]);

  /**
   * Движение. Возвращает true, если идёт жест закрытия (тогда окно не листает и не считает это кликом).
   * capture — захватить указатель (мышь), чтобы жест продолжался и за пределами картинки
   */
  const move = useCallback((x: number, y: number, id: number, capture?: () => void): boolean => {
    const p = pull.current;
    if (!p || p.id !== id) return false;
    const dx = x - p.x;
    const dy = y - p.y;
    if (!p.on) {
      if (Math.abs(dy) < START_PX || Math.abs(dy) < Math.abs(dx) * 1.2) {
        // Явно вбок: это листание, жест закрытия для этого нажатия больше не ждём
        if (Math.abs(dx) > START_PX) pull.current = null;
        return false;
      }
      p.on = true;
      rootRef.current?.setAttribute("data-pull", "");
      capture?.();
    }
    const now = performance.now();
    const dt = now - p.lt;
    if (dt > 0) p.v = 0.7 * ((dy - p.dy) / dt) + 0.3 * p.v;
    p.lt = now;
    p.dy = dy;
    setVars(dy);
    return true;
  }, [rootRef]);

  /** Отпустили. Возвращает true, если это был жест закрытия (закрыли или вернули на место) */
  const end = useCallback((): boolean => {
    const p = pull.current;
    pull.current = null;
    const root = rootRef.current;
    if (!p?.on || !root) return false;
    root.removeAttribute("data-pull");
    const recent = performance.now() - p.lt < 90;
    const flick = recent && Math.abs(p.v) > FLICK_V && Math.sign(p.v) === Math.sign(p.dy) && Math.abs(p.dy) > 30;
    if (Math.abs(p.dy) > window.innerHeight * PULL_CLOSE || flick) {
      // Картинка улетает за край в ту сторону, куда тянули; переходы включены (data-pull снят)
      root.dataset.swipeOut = p.dy < 0 ? "up" : "down";
      const h = window.innerHeight;
      root.style.setProperty("--cf-pull", `${p.dy < 0 ? -h : h}px`);
      root.style.setProperty("--cf-pull-k", "1");
      onClose();
    } else {
      setVars(0);
    }
    return true;
  }, [rootRef, onClose]);

  /** Браузер отменил указатель: всё на место */
  const cancel = useCallback(() => {
    const p = pull.current;
    pull.current = null;
    if (!p?.on || !rootRef.current) return;
    rootRef.current.removeAttribute("data-pull");
    setVars(0);
  }, [rootRef]);

  const pulling = useCallback(() => !!pull.current?.on, []);

  return { begin, move, end, cancel, pulling };
}
