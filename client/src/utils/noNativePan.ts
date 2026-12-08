import { useEffect, type RefObject } from "react";

/** Сдвиг пальца (px), после которого движение точно не касание, а жест */
const SLOP_PX = 10;

/**
 * Окна картинок (ProjectLightbox на главной, PageGallery на странице проекта): все жесты пальцем
 * (свайп, закрытие вверх/вниз, щипок, перетаскивание приближенной картинки) обрабатываются своими pointer-обработчиками.
 * Браузер не должен считать их прокруткой: иначе Chrome на Android после свайпа запускает невидимую «инерцию»
 * на 2–3 с, и первое касание в это время только останавливает её (крестик и стрелки нажимаются со второго раза).
 *
 * Главная защита — CSS (`.cf-root *  { touch-action: none }` в lightbox.css). Это страховка для браузеров,
 * которые CSS не послушались: как только палец сдвинулся дальше SLOP_PX, touchmove отменяется.
 * Мелкое дрожание при обычном касании не трогаем, чтобы клик по кнопкам и картинкам не пропадал.
 * Pointer-события это не останавливает: свайпы окна работают как раньше.
 */
export function useNoNativePan(rootRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let start: { x: number; y: number } | null = null;
    let moved = false;

    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      start = t ? { x: t.clientX, y: t.clientY } : null;
      // Второй палец (щипок): это точно жест
      moved = e.touches.length > 1;
    };
    const onMove = (e: TouchEvent) => {
      if (!moved && start) {
        const t = e.touches[0];
        if (t && Math.hypot(t.clientX - start.x, t.clientY - start.y) > SLOP_PX) moved = true;
      }
      if (moved && e.cancelable) e.preventDefault();
    };
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length === 0) {
        start = null;
        moved = false;
      }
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
  }, [rootRef]);
}
