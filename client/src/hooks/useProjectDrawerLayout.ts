import { useEffect } from "react";

// ---------------------------------------------------------------------------
// Раскладка миниатюр в шторке проекта
// ---------------------------------------------------------------------------
// Пропорции миниатюр ВСЕГДА 3:2: те же, что в окне "Adjust image position",
// поэтому предпросмотр точно совпадает с тем, что видит посетитель.
const ASPECT = 1.5;
const GAP = 8;            // 0.5rem между миниатюрами
const PAD = 12;           // 0.75rem внутренний отступ шторки
const MAX_THUMB_W = 460;  // слишком огромные миниатюры не нужны
const MAX_DRAWER_H = 460; // максимальная высота шторки

interface Grid {
  cols: number;
  rows: number;
  w: number;
  h: number;
}

/** Перебирает 1, 2, 3… ряда и выбирает раскладку с САМЫМИ КРУПНЫМИ миниатюрами */
function bestGrid(count: number, availW: number, availH: number, fullRowsForEven: boolean): Grid {
  const W = Math.max(availW, 80);
  const H = Math.max(availH, 60);
  let best: Grid | null = null;

  for (let rows = 1; rows <= count; rows++) {
    const cols = Math.ceil(count / rows);
    if (Math.ceil(count / cols) !== rows) continue; // такая раскладка уже проверена
    // при чётном количестве ряды всегда полные (как ровная сетка)
    if (fullRowsForEven && count % 2 === 0 && count % cols !== 0) continue;

    const wByWidth = (W - (cols - 1) * GAP) / cols;
    const hByHeight = (H - (rows - 1) * GAP) / rows;
    const w = Math.floor(Math.min(wByWidth, hByHeight * ASPECT, MAX_THUMB_W) * 10) / 10;
    if (w <= 0) continue;

    // при равном размере предпочитаем меньше рядов (цикл идёт по возрастанию)
    if (!best || w > best.w + 0.5) best = { cols, rows, w, h: w / ASPECT };
  }

  return best ?? { cols: count, rows: 1, w: 60, h: 40 };
}

/** Положение элемента на странице БЕЗ учёта transform (наведение и анимации его сдвигают) */
function docPos(el: HTMLElement) {
  let x = 0;
  let y = 0;
  let n: HTMLElement | null = el;
  while (n) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

/** Расстояние между миниатюрами в ряду: полные ряды растягиваются на всю ширину шторки */
function spreadGap(cols: number, w: number, availW: number): number {
  if (cols < 2) return GAP;
  return Math.max(GAP, Math.floor((availW - cols * w) / (cols - 1)) - 1);
}

type Layout = "aligned" | "even" | "fill";

/** Равные отступы: от края шторки до миниатюры = между миниатюрами */
function evenEdge(cols: number, w: number, totalW: number): number {
  return Math.max(GAP, Math.floor(((totalW - cols * w) / (cols + 1)) * 10) / 10 - 0.2);
}

const CARD_VARS = [
  "--drawer-h",
  "--drawer-max-h",
  "--dr-cols",
  "--dr-w",
  "--dr-h",
  "--dr-gap",
  "--dr-edge",
  "--last-drawer-top",
  "--last-drawer-width",
  "--last-drawer-max-height",
];

export function useProjectDrawerLayout(dep?: unknown, extraDep?: unknown) {
  useEffect(() => {
    // ---- Появление блоков при прокрутке ----
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.4, rootMargin: "0px 0px -50px 0px" }
    );

    document
      .querySelectorAll(".project-card, .about-section, .experience-section")
      .forEach((element) => observer.observe(element));

    const cards = document.querySelectorAll<HTMLElement>(".project-card");
    if (!cards.length) {
      return () => observer.disconnect();
    }

    // ---- Размеры и положение шторок ----
    const calculateDrawerLayout = () => {
      // Сначала стираем всё, что осталось от прошлого расчёта:
      // карточка могла перестать быть последней или поменяться местами
      cards.forEach((card) => {
        delete card.dataset.lastSide;
        CARD_VARS.forEach((v) => card.style.removeProperty(v));
      });

      if (window.innerWidth <= 800) return;

      const projectsSection = document.querySelector<HTMLElement>(".projects-section");
      const sectionBottom = projectsSection
        ? docPos(projectsSection).y + projectsSection.offsetHeight
        : document.documentElement.scrollHeight;

      cards.forEach((card, index) => {
        const mediaWrap = card.querySelector<HTMLElement>(".project-media-wrap");
        const meta = card.querySelector<HTMLElement>(".project-meta");
        if (!mediaWrap || !meta) return;

        const count = mediaWrap.querySelectorAll(".drawer-item").length;
        if (count === 0) return;

        // Все размеры берутся из вёрстки, а не из getBoundingClientRect:
        // при наведении подписи и карточки сдвигаются (transform), и расчёт «уезжал» бы
        const media = docPos(mediaWrap);
        const mediaBottom = media.y + mediaWrap.offsetHeight;

        // ===== Последняя карточка: шторка выезжает вбок =====
        if (card.dataset.last === "true") {
          const prevCard = cards[index - 1];
          const prevMeta = prevCard?.querySelector<HTMLElement>(".project-meta");
          if (!prevCard || !prevMeta) return;

          const prev = docPos(prevCard);
          const prevMetaBottom = docPos(prevMeta).y + prevMeta.offsetHeight;

          const opensLeft = media.x > prev.x;
          card.dataset.lastSide = opensLeft ? "to-left" : "to-right";

          // Верх шторки: строго под описанием предыдущей карточки
          const drawerTop = prevMetaBottom - media.y + 16;

          let availH = Math.min(
            MAX_DRAWER_H,
            Math.max(120, sectionBottom - (media.y + drawerTop) - 40)
          );

          // Ссылка на старые проекты стоит внизу в этом же пустом месте: шторка её не закрывает
          const moreEl = opensLeft ? document.querySelector<HTMLElement>(".projects-more--beside") : null;
          if (moreEl) {
            availH = Math.min(availH, Math.max(120, docPos(moreEl).y - (media.y + drawerTop) - 16));
          }
          // Так же шторка не заходит на кнопку «View more» под сеткой
          const loadEl = document.querySelector<HTMLElement>(".projects-loadmore");
          if (loadEl) {
            availH = Math.min(availH, Math.max(120, docPos(loadEl).y - (media.y + drawerTop) - 16));
          }

          const edgeGap = 24;
          const availWRaw = opensLeft
            ? media.x - prev.x - edgeGap
            : prev.x + prevCard.offsetWidth - (media.x + mediaWrap.offsetWidth) - edgeGap;
          const availW = Math.max(240, availWRaw);

          const layout = (card.dataset.galleryLayout as Layout) || "aligned";
          const g = bestGrid(count, availW - PAD * 2, availH - PAD * 2, layout !== "fill");
          const compactW = g.cols * g.w + (g.cols - 1) * GAP + PAD * 2 + 2;
          // "Equal spacing" и "Stretch" занимают всё свободное место сбоку
          const drawerW = layout === "aligned" ? compactW : Math.round(availW);
          const drawerH = g.rows * g.h + (g.rows - 1) * GAP + PAD * 2;

          let gap = GAP;
          if (layout === "even") {
            gap = evenEdge(g.cols, g.w, drawerW);
            card.style.setProperty("--dr-edge", `${gap}px`);
          }

          card.style.setProperty("--dr-cols", `${g.cols}`);
          card.style.setProperty("--dr-w", `${g.w}px`);
          card.style.setProperty("--dr-h", `${g.h.toFixed(1)}px`);
          card.style.setProperty("--dr-gap", `${gap}px`);
          card.style.setProperty("--last-drawer-top", `${Math.max(0, Math.round(drawerTop))}px`);
          card.style.setProperty("--last-drawer-width", `${Math.round(drawerW)}px`);
          card.style.setProperty("--last-drawer-max-height", `${Math.round(drawerH)}px`);
          return;
        }

        // ===== Остальные карточки: шторка выезжает вниз =====
        // Вместе со шторкой вниз сдвигается и подпись проекта (project-meta).
        // Они не должны задеть карточку, которая стоит ниже в этой же колонке.
        const metaShift = meta.offsetHeight + 14 + 12; // подпись + зазор + её верхний отступ
        const safeGap = 32;

        let limit: number;
        const nextInColumn = cards[index + 2];
        if (nextInColumn) {
          limit = docPos(nextInColumn).y - mediaBottom - metaShift - safeGap;
        } else {
          const nextSection = document.querySelector<HTMLElement>(".about-section");
          limit = nextSection
            ? docPos(nextSection).y - mediaBottom - metaShift - safeGap
            : MAX_DRAWER_H;
        }
        limit = Math.min(MAX_DRAWER_H, Math.max(140, limit));

        const layout = (card.dataset.galleryLayout as Layout) || "aligned";
        const totalW = mediaWrap.offsetWidth - 1;
        const availW = totalW - PAD * 2;
        const g = bestGrid(count, availW, limit - PAD * 2, layout !== "fill");
        const drawerH = g.rows * g.h + (g.rows - 1) * GAP + PAD * 2;

        let gap = GAP;
        if (layout === "aligned") {
          gap = spreadGap(g.cols, g.w, availW);
        } else if (layout === "even") {
          gap = evenEdge(g.cols, g.w, totalW);
          card.style.setProperty("--dr-edge", `${gap}px`);
        }

        card.style.setProperty("--dr-cols", `${g.cols}`);
        card.style.setProperty("--dr-w", `${g.w}px`);
        card.style.setProperty("--dr-h", `${g.h.toFixed(1)}px`);
        card.style.setProperty("--dr-gap", `${gap}px`);
        card.style.setProperty("--drawer-h", `${Math.round(drawerH)}px`);
        card.style.setProperty("--drawer-max-h", `${Math.round(drawerH)}px`);
      });
    };

    // ---- Плавное появление карточек при прокрутке ----
    const updateCardPositions = () => {
      const windowHeight = window.innerHeight;
      const isMobile = window.innerWidth <= 800;

      // Сначала замеряем все карточки, потом двигаем. Если чередовать замер и сдвиг, браузер пересчитывает
      // раскладку страницы для каждой карточки, на каждом кадре прокрутки (подлагивание)
      const tops = Array.from(cards, (card) => card.getBoundingClientRect().top);
      cards.forEach((card, index) => {
        const start = isMobile ? windowHeight * 1.05 : windowHeight * 0.95;
        const end = isMobile ? windowHeight * 0.88 : windowHeight * 0.55;

        let progress = (start - tops[index]) / (start - end);
        progress = Math.min(Math.max(progress, 0), 1);

        const direction = index % 2 === 0 ? -1 : 1;
        const translateX = (1 - progress) * (isMobile ? 35 : 70) * direction;

        // Уже стоит на месте (или ещё за экраном) с тем же значением: стиль не трогаем — браузеру нечего пересчитывать
        const key = `${progress.toFixed(4)}|${isMobile}`;
        if (lastProgress.get(card) === key) return;
        lastProgress.set(card, key);
        card.style.opacity = progress.toString();
        card.style.transform = `translateX(${translateX}px)`;
      });
    };
    const lastProgress = new WeakMap<HTMLElement, string>();

    const handleResize = () => {
      calculateDrawerLayout();
      updateCardPositions();
    };

    // Прокрутка: пересчёт не чаще одного раза за кадр (событий scroll бывает больше, чем кадров)
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        updateCardPositions();
      });
    };

    calculateDrawerLayout();
    updateCardPositions();

    // Картинки догружаются и меняют высоту карточек: пересчитаем ещё раз
    const settle = window.setTimeout(calculateDrawerLayout, 600);

    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      window.clearTimeout(settle);
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [dep, extraDep]);
}
