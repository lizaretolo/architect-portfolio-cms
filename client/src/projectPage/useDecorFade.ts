import { useEffect, type RefObject } from "react";

/** Телефон (как в CSS: брейкпоинт 900px) */
const PHONE = "(max-width: 900px)";
/** Текст, на который не должен ложиться рисунок */
const TEXT = ".pp-slide-body :is(h2, h3, p, dd, dt, blockquote, figcaption, li)";

type Box = { left: number; top: number; right: number; bottom: number };

const overlaps = (a: Box, b: Box) =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;

/**
 * Рисунок-декор на телефоне заходит на текст — становится прозрачнее (сила задана у слайда, decorFade).
 * Ставит data-over-text на обёртку .pp-decor-box, прозрачность и её плавность — в CSS.
 * Текст ищется в своём слайде и соседних (рисунок может выходить за край слайда); берутся строки текста
 * (Range.getClientRects), а не весь блок абзаца, поэтому пустое место справа от короткой строки не считается.
 * Видимая часть рисунка учитывает обрезку по краям слайда (data-clip).
 */
export function useDecorFade(boxRef: RefObject<HTMLElement | null>, fade: number, deps: unknown[]) {
  useEffect(() => {
    const box = boxRef.current;
    if (!box || fade <= 0) return;
    const mq = window.matchMedia(PHONE);
    let timer = 0;
    let frame = 0;

    const check = () => {
      frame = 0;
      const img = box.querySelector("img");
      const slide = box.closest(".pp-slide");
      if (!img || !slide || !mq.matches || getComputedStyle(box).display === "none") {
        delete box.dataset.overText;
        return;
      }
      const r = img.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      // Видимая часть: по отмеченным краям обрезана слайдом
      const clip = box.dataset.clip ?? "";
      const s = box.getBoundingClientRect();
      const vis: Box = {
        left: clip.includes("l") ? Math.max(r.left, s.left) : r.left,
        right: clip.includes("r") ? Math.min(r.right, s.right) : r.right,
        top: clip.includes("t") ? Math.max(r.top, s.top) : r.top,
        bottom: clip.includes("b") ? Math.min(r.bottom, s.bottom) : r.bottom,
      };
      let over = false;
      const range = document.createRange();
      const scope = [slide.previousElementSibling, slide, slide.nextElementSibling].filter(
        (e): e is Element => !!e && e.classList.contains("pp-slide"),
      );
      outer: for (const sl of scope) {
        for (const el of sl.querySelectorAll(TEXT)) {
          const er = el.getBoundingClientRect();
          if (!overlaps(vis, er)) continue;
          range.selectNodeContents(el);
          for (const line of range.getClientRects()) {
            if (overlaps(vis, line)) {
              over = true;
              break outer;
            }
          }
        }
      }
      if (over) box.dataset.overText = "";
      else delete box.dataset.overText;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    // Анимации появления сдвигают текст: проверяем ещё раз, когда они закончились
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(schedule, 1300);
    };

    schedule();
    const img = box.querySelector("img");
    img?.addEventListener("load", schedule);
    window.addEventListener("resize", schedule);
    mq.addEventListener("change", schedule);
    document.fonts?.ready.then(schedule).catch(() => {});
    const page = box.closest(".pp-page") ?? box.parentElement;
    const ro = new ResizeObserver(schedule);
    if (page) ro.observe(page);
    const io = new IntersectionObserver((en) => {
      if (en.some((e) => e.isIntersecting)) {
        schedule();
        later();
      }
    });
    io.observe(box.parentElement ?? box);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      img?.removeEventListener("load", schedule);
      window.removeEventListener("resize", schedule);
      mq.removeEventListener("change", schedule);
      ro.disconnect();
      io.disconnect();
      delete box.dataset.overText;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fade, ...deps]);
}
