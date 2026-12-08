/**
 * Уменьшенные копии картинок.
 *
 * Сервер для каждой загруженной картинки /uploads/<id>.(webp|jpg|png) отдаёт копии /uploads/sizes/<id>-480.webp,
 * -1200.webp и -2400.webp (делает при первом запросе). Браузер по srcset и sizes сам выбирает нужную: в шторке
 * маленькую, на телефоне среднюю, на большом экране крупную. Сам адрес картинки (src) остаётся оригиналом:
 * - запасной вариант, если сервер ещё старый и копий нет (см. initImageFallback);
 * - полное качество для лупы (схемы и чертежи в PNG хранятся без потерь).
 * Для картинок Unsplash копии получаются параметром w= в адресе.
 */

const UPLOAD_RE = /^(.*\/uploads\/)([0-9a-f]{32})\.(?:webp|jpg|png)$/;
const UNSPLASH_RE = /^https:\/\/images\.unsplash\.com\//;
const WIDTHS = [480, 1200, 2400] as const;

/** Копия нужной ширины или null, если у картинки копий нет */
function variantUrl(src: string, w: number): string | null {
  const m = UPLOAD_RE.exec(src);
  if (m) return `${m[1]}sizes/${m[2]}-${w}.webp`;
  if (UNSPLASH_RE.test(src)) {
    try {
      const u = new URL(src);
      // Если в адресе задана и высота (кадрирование fit=crop), она меняется в той же пропорции: кадр остаётся прежним
      const w0 = Number(u.searchParams.get("w"));
      const h0 = Number(u.searchParams.get("h"));
      if (h0) {
        if (!w0) return null;
        u.searchParams.set("h", String(Math.round((h0 * w) / w0)));
      }
      u.searchParams.set("w", String(w));
      return u.href;
    } catch {
      return null;
    }
  }
  return null;
}

/** srcset для картинки или undefined (blob: в админке, чужие адреса, SVG) */
export function srcSetOf(src: string | undefined | null): string | undefined {
  if (!src) return undefined;
  const parts: string[] = [];
  for (const w of WIDTHS) {
    const v = variantUrl(src, w);
    if (!v) return undefined;
    parts.push(`${v} ${w}w`);
  }
  return parts.join(", ");
}

/**
 * Полное качество для лупы. Загруженная картинка: сам оригинал (PNG-схема — без потерь, в полном размере).
 * Unsplash: в данных бывает узкий адрес (w=600), поэтому самая крупная копия
 */
export function fullSrcOf(src: string): string {
  return UNSPLASH_RE.test(src) ? (variantUrl(src, WIDTHS[WIDTHS.length - 1]) ?? src) : src;
}

/** Готовые подсказки размеров (sizes): сколько места картинка занимает на экране */
export const SIZES = {
  /** Во весь экран и по высоте экрана (главный экран, первый экран проекта): у узкого высокого экрана больше ширины */
  cover: "max(100vw, 150svh)",
  /** Карточка проекта на главной */
  card: "(max-width: 800px) 92vw, 50vw",
  /** Миниатюра в шторке (и заглушка в окне: тот же размер = та же уже скачанная копия) */
  thumb: "(min-width: 1800px) 320px, 240px",
  /** Окно картинок (карусель) */
  viewer: "(max-width: 760px) 84vw, min(64vw, 1300px)",
  /** Картинка на странице проекта */
  page: "(max-width: 900px) 100vw, 75vw",
  /** Картинка во всю ширину страницы проекта */
  wide: "100vw",
  /** Маленькие картинки: карточки на странице 404, аватар */
  small: "320px",
} as const;

/** Свойства для <img>: src (оригинал), srcSet и sizes. Без копий — только src */
export function imgProps(src: string, sizes: string): { src: string; srcSet?: string; sizes?: string } {
  const srcSet = srcSetOf(src);
  return srcSet ? { src, srcSet, sizes } : { src };
}

/** Заранее загружает картинку той же копией, которую потом выберет <img> с такими же srcset и sizes */
export function preloadImage(src: string, sizes: string): HTMLImageElement {
  const img = new Image();
  img.decoding = "async";
  const srcSet = srcSetOf(src);
  if (srcSet) {
    img.sizes = sizes;
    img.srcset = srcSet;
  }
  img.src = src;
  return img;
}

/** Адрес без размера копии: одна и та же картинка в любой копии даёт один ключ (для «полёта» картинок) */
export function imageKey(src: string): string {
  const v = /^(.*\/uploads\/)sizes\/([0-9a-f]{32})-\d+\.webp$/.exec(src);
  if (v) return `${v[1]}${v[2]}`;
  const m = UPLOAD_RE.exec(src);
  if (m) return `${m[1]}${m[2]}`;
  if (UNSPLASH_RE.test(src)) {
    try {
      const u = new URL(src);
      u.searchParams.delete("w");
      u.searchParams.delete("h");
      return u.href;
    } catch {
      return src;
    }
  }
  return src;
}

/**
 * Окна картинок: класс .cf-img.is-loaded (lightbox.css) прячет миниатюру-заглушку .cf-ph, когда большая копия
 * загрузилась. Проявления больше нет (картинка видна сразу); класс is-fresh остался только как метка.
 * markLoaded (ref): картинка уже в кэше — показываем сразу, без проявления.
 */
export function markLoaded(img: HTMLImageElement | null) {
  if (img && img.complete && img.naturalWidth > 0) img.classList.add("is-loaded");
}

/** onLoad: картинка догрузилась — плавно проявляется. Уже показанная (markLoaded) не мигает повторно */
export function onImageLoad(e: { currentTarget: HTMLImageElement }) {
  const img = e.currentTarget;
  if (!img.classList.contains("is-loaded")) img.classList.add("is-loaded", "is-fresh");
}

let fallbackReady = false;

/**
 * Запасной путь: если копия не загрузилась (сервер ещё старый, копии нет), картинка берёт оригинал.
 * Слушаем ошибки загрузки всех <img> на странице (событие error не всплывает, поэтому фаза перехвата).
 */
export function initImageFallback() {
  if (fallbackReady || typeof document === "undefined") return;
  fallbackReady = true;
  document.addEventListener(
    "error",
    (e) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement) || !img.srcset) return;
      if (!img.currentSrc || img.currentSrc === img.src) return;
      // Копия не пришла: без srcset браузер сам загрузит src (оригинал)
      img.removeAttribute("srcset");
      img.removeAttribute("sizes");
    },
    true
  );
}
