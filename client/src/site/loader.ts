import { useEffect } from "react";

/**
 * Страница загрузки («чертёж») из index.html: видна при первом открытии любого публичного адреса,
 * пока не пришли данные сайта и не загрузилась картинка первого экрана.
 * При переходах внутри сайта её нет (данные уже в кэше), поэтому «полёт» картинок она не задевает.
 *
 * Пока она на экране, у <html> стоит data-site-loading: вступление главного экрана стоит на паузе
 * (styles/status.css) и начинается, когда лист уезжает вверх.
 */

/** Рисунок начинает появляться через 0,3 с (index.html): если всё пришло раньше, лист просто растворяется */
const SHOW_DELAY = 300;
/** Если рисунок уже начал появляться, он виден хотя бы столько, иначе выглядит как мелькание */
const MIN_VISIBLE = 900;
/** Дольше ждать картинку первого экрана не будем */
const IMAGE_WAIT = 2500;

let hidden = false;

/** Готовый рисунок держится столько перед тем, как лист уедет: «чертёж закончен» */
const HOLD_DRAWN = 320;

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/**
 * Рисунок на листе идёт по кругу (рисуется, держится, стирается). Чтобы лист не уезжал с недорисованным
 * или наполовину стёртым зданием, каждая линия плавно доводится до конца с того места, где она сейчас,
 * и проявляются инициалы. Стёртая часть линии «возвращается» назад тем же штрихом.
 */
async function finishDrawing(el: HTMLElement) {
  const anims: Animation[] = [];
  el.querySelectorAll<SVGPathElement>(".sl-l, .sl-a").forEach((p, i) => {
    const cur = parseFloat(getComputedStyle(p).strokeDashoffset) || 0;
    for (const a of p.getAnimations()) a.cancel();
    if (Math.abs(cur) < 0.002) {
      p.style.strokeDashoffset = "0";
      return;
    }
    anims.push(
      p.animate([{ strokeDashoffset: cur }, { strokeDashoffset: 0 }], {
        duration: 420 + Math.abs(cur) * 260 + i * 25,
        easing: "cubic-bezier(0.33, 1, 0.68, 1)",
        fill: "forwards",
      })
    );
  });
  const name = el.querySelector<HTMLElement>(".sl-name");
  if (name && name.textContent) {
    const op = parseFloat(getComputedStyle(name).opacity);
    if (op < 1) {
      for (const a of name.getAnimations()) a.cancel();
      anims.push(name.animate([{ opacity: op }, { opacity: 1 }], { duration: 450, easing: "ease-out", fill: "forwards" }));
    }
  }
  if (anims.length === 0) return;
  // Во вкладке в фоне анимации могут стоять: дольше не ждём
  await Promise.race([Promise.allSettled(anims.map((a) => a.finished)), sleep(1400)]);
}

function leave(el: HTMLElement, cls: "is-quick" | "is-leaving") {
  el.classList.add(cls);
  document.documentElement.removeAttribute("data-site-loading");
  let removed = false;
  const remove = () => {
    if (removed) return;
    removed = true;
    el.remove();
  };
  el.addEventListener("transitionend", (e) => {
    if (e.target === el && (e.propertyName === "transform" || e.propertyName === "opacity")) remove();
  });
  window.setTimeout(remove, 1500);
}

export function hideLoader() {
  if (hidden) return;
  hidden = true;
  const el = document.getElementById("site-loader");
  if (!el) {
    document.documentElement.removeAttribute("data-site-loading");
    return;
  }
  // Всё пришло раньше, чем начался рисунок: лист просто растворяется
  if (performance.now() < SHOW_DELAY) {
    leave(el, "is-quick");
    return;
  }
  void (async () => {
    await sleep(Math.max(0, SHOW_DELAY + MIN_VISIBLE - performance.now()));
    await finishDrawing(el);
    await sleep(HOLD_DRAWN);
    leave(el, "is-leaving");
  })();
}

/** Ждём картинку первого экрана (главный экран или первый экран проекта), но не дольше IMAGE_WAIT */
function firstScreenReady(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const img = document.querySelector<HTMLImageElement>(".hero-slide.is-first img, .pp-cover-img");
        if (!img || (img.complete && img.naturalWidth > 0)) return resolve();
        const timer = window.setTimeout(resolve, IMAGE_WAIT);
        const done = () => {
          window.clearTimeout(timer);
          resolve();
        };
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", done, { once: true });
      })
    );
  });
}

/**
 * Страница сообщает, что готова (данные пришли или показана ошибка): лист загрузки уходит.
 * Инициалы для листа запоминает шапка (site/profileCache.ts).
 */
export function useLoaderDone(ready: boolean) {
  useEffect(() => {
    if (!ready || hidden) return;
    let alive = true;
    void firstScreenReady().then(() => {
      if (alive) hideLoader();
    });
    return () => {
      alive = false;
    };
  }, [ready]);
}
