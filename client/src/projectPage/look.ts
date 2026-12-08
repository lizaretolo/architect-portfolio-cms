import type { CSSProperties } from "react";
import { assetUrl } from "../utils/assets";
import type { Background, Divider } from "./types";

/**
 * Вид страницы проекта: фон, узоры, разделители, тон текста.
 * Только чистые функции, без React: их же использует превью в редакторе.
 */

// ---------- Цвета ----------

type Rgb = [number, number, number];

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Цвет сайта по умолчанию: тёмный текст и светлый фон (как в globals.css) */
export const TEXT_DARK = "#242621";
export const TEXT_LIGHT = "#f3eee7";

/** Цвета сайта для палитры в редакторе */
export const SITE_COLORS = [
  "#f2f0ea",
  "#e7e2d8",
  "#d9d2c5",
  "#ffffff",
  "#8e5b3f",
  "#71736c",
  "#20221e",
  "#181916",
];

function hslToRgb(h: number, s: number, l: number): Rgb {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

const NAMED: Record<string, Rgb> = {
  black: [0, 0, 0],
  white: [255, 255, 255],
  gray: [128, 128, 128],
  grey: [128, 128, 128],
  silver: [192, 192, 192],
  red: [255, 0, 0],
  green: [0, 128, 0],
  blue: [0, 0, 255],
  navy: [0, 0, 128],
  beige: [245, 245, 220],
  ivory: [255, 255, 240],
  linen: [250, 240, 230],
};

/** Цвет в RGB (0..255) и прозрачность. Не удалось разобрать: null */
export function parseColor(raw: string): { rgb: Rgb; alpha: number } | null {
  const c = raw.trim().toLowerCase();
  if (!c) return null;
  if (c === "transparent") return { rgb: [0, 0, 0], alpha: 0 };
  let m = /^#([0-9a-f]{3,8})$/.exec(c);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join("");
    if (h.length !== 6 && h.length !== 8) return null;
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return { rgb: [n(0), n(2), n(4)], alpha: h.length === 8 ? n(6) / 255 : 1 };
  }
  m = /^(rgba?|hsla?)\(([^)]*)\)$/.exec(c);
  if (m) {
    const parts = m[2].split(/[\s,/]+/).filter(Boolean);
    if (parts.length < 3) return null;
    const val = (s: string, scale: number) => (s.endsWith("%") ? (parseFloat(s) / 100) * scale : parseFloat(s));
    const alpha = parts[3] !== undefined ? clamp01(val(parts[3], 1)) : 1;
    if (m[1].startsWith("rgb")) {
      const rgb = [val(parts[0], 255), val(parts[1], 255), val(parts[2], 255)] as Rgb;
      return rgb.some(Number.isNaN) ? null : { rgb, alpha };
    }
    const h = parseFloat(parts[0]);
    const s = clamp01(parseFloat(parts[1]) / 100);
    const l = clamp01(parseFloat(parts[2]) / 100);
    if ([h, s, l].some(Number.isNaN)) return null;
    return { rgb: hslToRgb(((h % 360) + 360) % 360, s, l), alpha };
  }
  if (NAMED[c]) return { rgb: NAMED[c], alpha: 1 };
  // Остальные слова (tan, darkslategray…) переводит в #rrggbb сам браузер
  if (typeof document !== "undefined" && /^[a-z]+$/.test(c)) {
    const ctx = document.createElement("canvas").getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#010203";
      ctx.fillStyle = c;
      const out = String(ctx.fillStyle);
      if (out !== "#010203") return parseColor(out);
    }
  }
  return null;
}

/** Относительная яркость по WCAG (0 чёрный … 1 белый) */
function luminance([r, g, b]: Rgb): number {
  const ch = (v: number) => {
    const s = clamp01(v / 255);
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const LUM_DARK_TEXT = luminance([0x24, 0x26, 0x21]);
const LUM_LIGHT_TEXT = luminance([0xf3, 0xee, 0xe7]);

/** Тёмный ли фон такой яркости: светлый текст на нём читается лучше тёмного */
const isDarkLum = (lum: number) => contrast(lum, LUM_LIGHT_TEXT) > contrast(lum, LUM_DARK_TEXT);

/** Наложение цвета с прозрачностью на другой цвет */
const mix = (top: Rgb, alpha: number, under: Rgb): Rgb =>
  [0, 1, 2].map((i) => top[i] * alpha + under[i] * (1 - alpha)) as Rgb;

/** Тон фона: dark (нужен светлый текст), light (тёмный текст) или null (не известно: как у страницы) */
export type Tone = "dark" | "light" | null;

export function backgroundTone(bg: Background | null | undefined): Tone {
  if (!bg) return null;
  const tone = (c: string | undefined): Tone => {
    const p = c ? parseColor(c) : null;
    if (!p || p.alpha < 0.5) return null;
    return isDarkLum(luminance(p.rgb)) ? "dark" : "light";
  };
  switch (bg.type) {
    case "color":
      return tone(bg.color);
    case "pattern":
      return tone(bg.bg);
    case "gradient": {
      const lums = bg.stops.map((s) => parseColor(s.color)).filter((p) => p && p.alpha >= 0.5).map((p) => luminance(p!.rgb));
      if (lums.length === 0) return null;
      return isDarkLum(lums.reduce((a, b) => a + b, 0) / lums.length) ? "dark" : "light";
    }
    case "image": {
      // Картинка без затемнения: тон не известен. Сильное затемнение (или осветление) решает само
      const p = bg.overlay ? parseColor(bg.overlay) : null;
      const a = clamp01(bg.overlayOpacity) * (p?.alpha ?? 0);
      if (!p || a < 0.45) return null;
      // картинку считаем средне-серой
      return isDarkLum(luminance(mix(p.rgb, a, [128, 128, 128]))) ? "dark" : "light";
    }
    default:
      return null;
  }
}

// ---------- Узоры ----------

export interface PatternDef {
  id: string;
  label: string;
  /** Размер плитки узора при масштабе 1, px */
  w: number;
  h: number;
  /** SVG-фигуры плитки. C: цвет линий, O: прозрачность */
  svg: (C: string, O: number) => string;
}

const line = (d: string, C: string, O: number, width = 1) =>
  `<path d="${d}" fill="none" stroke="${C}" stroke-opacity="${O}" stroke-width="${width}"/>`;

const ISO_W = 32;
const ISO_H = Math.round(ISO_W * Math.sqrt(3) * 100) / 100;

export const PATTERNS: PatternDef[] = [
  { id: "dots", label: "Dots", w: 18, h: 18, svg: (C, O) => `<circle cx="9" cy="9" r="1.4" fill="${C}" fill-opacity="${O}"/>` },
  { id: "grid", label: "Grid", w: 28, h: 28, svg: (C, O) => line("M0 0.5H28M0.5 0V28", C, O) },
  {
    id: "blueprint",
    label: "Blueprint",
    w: 100,
    h: 100,
    svg: (C, O) =>
      line("M20 0V100M40 0V100M60 0V100M80 0V100M0 20H100M0 40H100M0 60H100M0 80H100", C, O * 0.45, 0.6) +
      line("M0 0.5H100M0.5 0V100", C, O, 1),
  },
  { id: "diagonal", label: "Diagonal", w: 14, h: 14, svg: (C, O) => line("M-3.5 3.5L3.5 -3.5M0 14L14 0M10.5 17.5L17.5 10.5", C, O) },
  {
    id: "crosshatch",
    label: "Crosshatch",
    w: 16,
    h: 16,
    svg: (C, O) => line("M-4 4L4 -4M0 16L16 0M12 20L20 12M-4 12L4 20M0 0L16 16M12 -4L20 4", C, O, 0.8),
  },
  {
    id: "isometric",
    label: "Isometric",
    w: ISO_W,
    h: ISO_H,
    svg: (C, O) => line(`M0 0.5H${ISO_W}M0 ${ISO_H / 2}H${ISO_W}M0 0L${ISO_W} ${ISO_H}M${ISO_W} 0L0 ${ISO_H}`, C, O, 0.8),
  },
  { id: "lines", label: "Lines", w: 16, h: 16, svg: (C, O) => line("M0 0.5H16", C, O) },
  { id: "plus", label: "Crosses", w: 30, h: 30, svg: (C, O) => line("M15 11V19M11 15H19", C, O) },
];

export const PATTERN_IDS = PATTERNS.map((p) => p.id);
export const patternById = (id: string) => PATTERNS.find((p) => p.id === id) ?? PATTERNS[0];

const svgUrl = (w: number, h: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`,
  )}")`;

/** Безопасный цвет для вставки в SVG и CSS: только цвета того вида, что пропускает сервер */
function safeColor(c: string | undefined, fallback: string): string {
  const v = (c ?? "").trim();
  return /^(#[0-9a-fA-F]{3,8}|(rgb|rgba|hsl|hsla)\([0-9.,%\s/+-]*\)|[a-zA-Z]+)$/.test(v) ? v : fallback;
}

const num = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

// ---------- Фон ----------

/** CSS фона страницы или слайда. none / не задан: undefined (фон по умолчанию или прозрачный) */
export function backgroundStyle(bg: Background | null | undefined): CSSProperties | undefined {
  if (!bg) return undefined;
  switch (bg.type) {
    case "color":
      return { background: safeColor(bg.color, "transparent") };
    case "gradient": {
      const stops = [...(bg.stops ?? [])]
        .sort((a, b) => a.pos - b.pos)
        .map((s) => `${safeColor(s.color, "transparent")} ${num(s.pos, 0, 0, 100)}%`);
      if (stops.length < 2) return undefined;
      return { background: `linear-gradient(${num(bg.angle, 180, -360, 360)}deg, ${stops.join(", ")})` };
    }
    case "pattern": {
      const def = patternById(bg.id);
      const scale = num(bg.scale, 1, 0.05, 20);
      const C = safeColor(bg.color, TEXT_DARK);
      const O = num(bg.opacity, 1, 0, 1);
      return {
        backgroundColor: safeColor(bg.bg, "transparent"),
        backgroundImage: svgUrl(def.w, def.h, def.svg(C, O)),
        backgroundSize: `${Math.round(def.w * scale * 100) / 100}px ${Math.round(def.h * scale * 100) / 100}px`,
        backgroundRepeat: "repeat",
      };
    }
    case "image": {
      if (!bg.image?.url) return undefined;
      const url = `url("${assetUrl(bg.image.url).replace(/["\\]/g, "\\$&")}")`;
      const fit = bg.fit === "contain" || bg.fit === "tile" ? bg.fit : "cover";
      const a = num(bg.overlayOpacity, 0, 0, 1);
      const overlay = bg.overlay && a > 0 ? safeColor(bg.overlay, "") : "";
      const layers = overlay
        ? [`linear-gradient(color-mix(in srgb, ${overlay} ${Math.round(a * 100)}%, transparent), color-mix(in srgb, ${overlay} ${Math.round(a * 100)}%, transparent))`]
        : [];
      const position = `${num(bg.image.x, 50, 0, 100)}% ${num(bg.image.y, 50, 0, 100)}%`;
      return {
        backgroundImage: [...layers, url].join(", "),
        backgroundSize: [...layers.map(() => "100% 100%"), fit === "tile" ? "min(32rem, 60%) auto" : fit].join(", "),
        backgroundRepeat: [...layers.map(() => "no-repeat"), fit === "tile" ? "repeat" : "no-repeat"].join(", "),
        backgroundPosition: [...layers.map(() => "0 0"), position].join(", "),
      };
    }
    default:
      return undefined;
  }
}

// ---------- Анимации появления (CSS в project-page.css, запуск в useReveal.ts) ----------

export const ANIMATIONS: { id: string; label: string; hint: string }[] = [
  { id: "none", label: "None", hint: "The slide is simply there." },
  { id: "fade", label: "Fade", hint: "The slide fades in." },
  { id: "rise", label: "Rise", hint: "The slide fades in and rises a little." },
  { id: "stagger", label: "One by one", hint: "Images and text blocks rise one after another." },
  { id: "zoom", label: "Zoom", hint: "Images slowly settle from a slight close-up, the rest fades in." },
  { id: "reveal", label: "Curtain", hint: "Images open like a curtain from the bottom, then the texts appear." },
  { id: "draw", label: "Draw lines", hint: "The slide dividers are drawn, the content fades in. Use it with dividers." },
];

// ---------- Разделители ----------

export interface DividerStyleDef {
  id: string;
  label: string;
}

export const DIVIDER_STYLES: DividerStyleDef[] = [
  { id: "line", label: "Line" },
  { id: "dashed", label: "Dashed" },
  { id: "dotted", label: "Dotted" },
  { id: "double", label: "Double" },
  { id: "wave", label: "Wave" },
  { id: "zigzag", label: "Zigzag" },
  { id: "dimension", label: "Dimension line" },
];

export const DIVIDER_IDS = DIVIDER_STYLES.map((d) => d.id);

export interface DividerView {
  key: string;
  style: string;
  side: Divider["side"];
  css: CSSProperties;
}

/** Волна и зигзаг рисуются SVG-плиткой (горизонтальной или повёрнутой для боковых сторон) */
function waveTile(kind: "wave" | "zigzag", C: string, width: number, vertical: boolean): { image: string; size: string; thick: number } {
  // amp: размах от гребня до впадины, len: длина одной волны
  const amp = Math.max(8, width * 4);
  const len = Math.max(24, amp * 3);
  const h = amp + width * 2;
  const mid = h / 2;
  const d =
    kind === "wave"
      ? // у квадратичной кривой вершина на полпути к управляющей точке: точка на amp даёт гребень amp / 2
        `M0 ${mid}Q${len / 4} ${mid - amp} ${len / 2} ${mid}T${len} ${mid}`
      : `M0 ${mid + amp / 2}L${len / 2} ${mid - amp / 2}L${len} ${mid + amp / 2}`;
  const path = `<path d="${d}" fill="none" stroke="${C}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
  // боковой разделитель: та же плитка, повёрнутая на 90°, ширина и высота меняются местами
  const image = vertical ? svgUrl(h, len, `<g transform="translate(${h} 0) rotate(90)">${path}</g>`) : svgUrl(len, h, path);
  return { image, size: vertical ? `${h}px ${len}px` : `${len}px ${h}px`, thick: h };
}

export function dividerView(d: Divider, i: number): DividerView {
  const side = d.side === "top" || d.side === "left" || d.side === "right" ? d.side : "bottom";
  const style = DIVIDER_IDS.includes(d.style) ? d.style : "line";
  const C = safeColor(d.color, TEXT_DARK);
  const width = num(d.width, 1, 0.5, 40);
  const vertical = side === "left" || side === "right";
  const css: CSSProperties = { ["--dv-color" as string]: C, ["--dv-w" as string]: `${width}px` };
  if (style === "wave" || style === "zigzag") {
    const t = waveTile(style, C, width, vertical);
    css.backgroundImage = t.image;
    css.backgroundSize = t.size;
    css.backgroundRepeat = vertical ? "repeat-y" : "repeat-x";
    css.backgroundPosition = "center";
    css[vertical ? "width" : "height"] = `${t.thick}px`;
  }
  return { key: `${i}-${side}-${style}`, style, side, css };
}
