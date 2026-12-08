import { useEffect, type RefObject } from "react";

/**
 * Телефон (нет наведения мышью): картинка, которая сейчас посередине экрана, плавно чуть приближается,
 * уходит из середины — возвращается. Заменяет приближение «под курсором», которое на телефоне срабатывало только
 * у картинки, которой коснулись (залипший :hover), и выглядело случайным.
 *
 * Отмечает .pp-zoomable атрибутом data-centered (CSS в project-page.css). Атрибут ставится прямо в DOM:
 * React его не трогает, поэтому перерисовка его не сбрасывает. Середина экрана — полоса 20% высоты окна.
 * В ленте, которая листается вбок («Images in a row» на телефоне, «Image strip»), приближается только картинка
 * посередине экрана и по горизонтали (узкая полоса 10% ширины), а не все видимые сразу.
 * Не работает при «уменьшить движение» и на устройствах с мышью.
 */
export function useCenterZoom(pageRef: RefObject<HTMLElement | null>, key: string | undefined) {
  useEffect(() => {
    const page = pageRef.current;
    if (!page || !key || typeof IntersectionObserver === "undefined") return;
    const touch = window.matchMedia?.("(hover: none)");
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!touch?.matches) return;

    // На iPhone :active (кружок «развернуть», пока палец на картинке) работает, только если на странице
    // есть хоть один слушатель touchstart
    const noop = () => {};
    document.addEventListener("touchstart", noop, { passive: true });
    if (reduced?.matches) return () => document.removeEventListener("touchstart", noop);

    const mark = (entries: IntersectionObserverEntry[]) => {
      for (const e of entries) {
        if (e.isIntersecting) e.target.setAttribute("data-centered", "");
        else e.target.removeAttribute("data-centered");
      }
    };
    const io = new IntersectionObserver(mark, { rootMargin: "-40% 0px -40% 0px", threshold: 0 });
    const ioRow = new IntersectionObserver(mark, { rootMargin: "-40% -45% -40% -45%", threshold: 0 });

    /** Картинка внутри ленты, которая листается вбок */
    const inRow = (el: Element) => {
      for (let p = el.parentElement; p && p !== page; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if ((ox === "auto" || ox === "scroll") && p.scrollWidth > p.clientWidth + 1) return true;
      }
      return false;
    };

    const watched = new Set<Element>();
    const watch = () => {
      page.querySelectorAll(".pp-zoomable").forEach((el) => {
        if (watched.has(el)) return;
        watched.add(el);
        (inRow(el) ? ioRow : io).observe(el);
      });
    };
    watch();
    // Новые картинки (админка, карусель, бесконечная лента) тоже наблюдаем
    const mo = new MutationObserver(watch);
    mo.observe(page, { childList: true, subtree: true });

    return () => {
      document.removeEventListener("touchstart", noop);
      io.disconnect();
      ioRow.disconnect();
      mo.disconnect();
      watched.forEach((el) => el.removeAttribute("data-centered"));
    };
  }, [pageRef, key]);
}
