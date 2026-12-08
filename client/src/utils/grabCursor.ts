import { useEffect, type RefObject } from "react";

/**
 * Курсор «тянет» (grabbing), пока кнопка мыши зажата на карусели: окно картинок на главной (ProjectLightbox),
 * окно картинок страницы проекта (PageGallery) и карусель-слайд (layouts/carousel.tsx).
 *
 * Обычный клик курсор не меняет: только если кнопку держат дольше 0,25 с или начали тянуть.
 *
 * Ставит атрибут data-grabbing на элемент (CSS в lightbox.css и project-page.css). Атрибут, а не класс:
 * className элемента ставит React и стёр бы класс при перерисовке. Нажатия на кнопки и ссылки (стрелки, точки,
 * крестик) курсор не меняют. Снимается при отпускании кнопки где угодно, при отмене, потере фокуса окна
 * (Alt+Tab, свёрнутый браузер). Только мышь: у пальца курсора нет.
 */
export function useGrabCursor(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Обычный клик курсор не меняет: «тянет» появляется, только если кнопку держат дольше HOLD_MS
    // или начали тянуть (сдвиг больше MOVE_PX)
    const HOLD_MS = 250;
    const MOVE_PX = 4;
    let down: { x: number; y: number } | null = null;
    let timer = 0;
    const on = () => el.setAttribute("data-grabbing", "");
    const off = () => {
      down = null;
      window.clearTimeout(timer);
      el.removeAttribute("data-grabbing");
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      if ((e.target as Element | null)?.closest?.("button, a, input, [role='slider']")) return;
      down = { x: e.clientX, y: e.clientY };
      window.clearTimeout(timer);
      timer = window.setTimeout(on, HOLD_MS);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      // Кнопку отпустили там, где страница этого не видела (за окном браузера)
      if (e.buttons === 0) {
        if (down || el.hasAttribute("data-grabbing")) off();
        return;
      }
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > MOVE_PX) {
        window.clearTimeout(timer);
        on();
      }
    };
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", off);
    window.addEventListener("pointercancel", off);
    window.addEventListener("blur", off);
    return () => {
      off();
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", off);
      window.removeEventListener("pointercancel", off);
      window.removeEventListener("blur", off);
    };
  }, [ref]);
}
