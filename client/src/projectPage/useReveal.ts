import { useEffect, type RefObject } from "react";

/** Сколько слайда должно быть видно, чтобы он появился */
const SHOW_RATIO = 0.2;

const reducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Анимации появления слайдов (Slide.anim). Слайд с data-anim появляется один раз, когда в окне видно
 * около 20% слайда (у очень высоких слайдов: четверть окна). Слайды выше окна (страницу открыли
 * по ссылке на слайд или вернулись назад) показываются сразу, без анимации.
 *
 * Пока у .pp-page нет data-reveal, CSS ничего не прячет: без скрипта и при «уменьшить движение» всё видно.
 * data-in ставится прямо в DOM: React этот атрибут не трогает, поэтому перерисовка его не сбрасывает.
 */
export function useReveal(pageRef: RefObject<HTMLElement | null>, key: string | undefined) {
  useEffect(() => {
    const page = pageRef.current;
    if (!page || !key || reducedMotion() || typeof IntersectionObserver === "undefined") return;

    const show = (el: Element) => el.setAttribute("data-in", "");

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const enough = e.intersectionRatio >= SHOW_RATIO || e.intersectionRect.height >= window.innerHeight * 0.25;
          if (enough) {
            show(e.target);
            io.unobserve(e.target);
          }
        }
      },
      { threshold: [0, 0.05, 0.1, SHOW_RATIO, 0.3] },
    );

    const watch = () => {
      page.querySelectorAll(".pp-slide[data-anim]:not([data-in])").forEach((el) => {
        // уже выше окна: показываем сразу, чтобы при прокрутке вверх не было «пустых» слайдов
        if (el.getBoundingClientRect().bottom <= 0) show(el);
        else io.observe(el);
      });
    };

    // Сначала отмечаем слайды выше окна, потом включаем прятанье: так они не мигают
    watch();
    page.setAttribute("data-reveal", "");

    // Новые слайды (админка: добавили слайд или сменили анимацию) тоже наблюдаем
    const mo = new MutationObserver(watch);
    mo.observe(page, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-anim"] });

    return () => {
      io.disconnect();
      mo.disconnect();
      page.removeAttribute("data-reveal");
    };
  }, [pageRef, key]);
}
