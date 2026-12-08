import type { CSSProperties } from "react";
import { parseColor } from "./look";
import type { Slide } from "./types";

/**
 * Настройки вида слайда, которые хранятся в Slide.options (сервер принимает там строки/числа/да-нет, не больше 30 ключей,
 * поэтому новых полей в модели нет, а связанные значения упакованы в одну строку). Ключ пишется, только если значение
 * отличается от обычного: старые слайды выглядят как раньше.
 *
 *   decorPhone  "auto" | "custom" | "hide"  рисунок-декор на телефоне (старые "smaller" / "same" = "auto")
 *   decorP      "размер,x,y"                 свой размер (% ширины телефона) и место (центр, % слайда) при "custom"
 *   decorClip   "tblr" (любая часть)         стороны, за которые рисунок не выходит
 *   decorEdge   "cut" | "fit"               у отмеченных краёв: обрезать (по умолчанию) или сдвинуть внутрь и уменьшить
 *   decorFade   0…90                         на телефоне рисунок поверх текста прозрачнее на столько %; 0 = выключено
 *   tColor      "#текст|#заголовки"           свой цвет текста слайда (пусто = автоматически по фону)
 *   textW       10…100                       ширина текста в % (от слайда или от колонки текста), на телефоне не действует
 *   pad         "верх,низ"                   отступы слайда в % обычного (5rem на компьютере, 2.25rem на телефоне)
 */

type Options = Record<string, string | number | boolean>;
type WithOptions = Pick<Slide, "options">;

const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Новая копия опций: undefined удаляет ключ */
export function withOption(options: Options, key: string, value: string | number | undefined): Options {
  const next = { ...options };
  if (value === undefined || value === "") delete next[key];
  else next[key] = value;
  return next;
}

// ---------- рисунок-декор ----------

export const DECOR_PHONE_KEY = "decorPhone";
export const DECOR_P_KEY = "decorP";
export const DECOR_CLIP_KEY = "decorClip";
export const DECOR_FADE_KEY = "decorFade";
export const DECOR_EDGE_KEY = "decorEdge";
export const DECOR_KEYS = [DECOR_PHONE_KEY, DECOR_P_KEY, DECOR_CLIP_KEY, DECOR_FADE_KEY, DECOR_EDGE_KEY];

/** Что делать у отмеченных краёв: обрезать рисунок краем слайда или сдвинуть внутрь (и уменьшить, если он больше слайда) */
export type DecorEdge = "cut" | "fit";
export const decorEdge = (slide: WithOptions): DecorEdge => (slide.options?.[DECOR_EDGE_KEY] === "fit" ? "fit" : "cut");

type Rect = { left: number; top: number; right: number; bottom: number };

/**
 * «Сдвинуть и уменьшить»: r — рамка рисунка без поправок, s — рамка слайда. Уменьшаем, только если рисунок не помещается
 * между двумя отмеченными противоположными краями; потом сдвигаем внутрь отмеченных краёв. Центр уменьшения — центр рисунка.
 */
export function fitDecor(r: Rect, s: Rect, sides: Set<ClipSide>): { dx: number; dy: number; k: number } {
  const w = r.right - r.left;
  const h = r.bottom - r.top;
  let k = 1;
  if (sides.has("l") && sides.has("r") && w > s.right - s.left) k = Math.min(k, (s.right - s.left) / w);
  if (sides.has("t") && sides.has("b") && h > s.bottom - s.top) k = Math.min(k, (s.bottom - s.top) / h);
  const cx = (r.left + r.right) / 2;
  const cy = (r.top + r.bottom) / 2;
  const L = cx - (w * k) / 2, R = cx + (w * k) / 2, T = cy - (h * k) / 2, B = cy + (h * k) / 2;
  let dx = 0;
  let dy = 0;
  if (sides.has("l") && L < s.left) dx = s.left - L;
  if (sides.has("r") && R + dx > s.right) dx = s.right - R;
  if (sides.has("t") && T < s.top) dy = s.top - T;
  if (sides.has("b") && B + dy > s.bottom) dy = s.bottom - B;
  return { dx, dy, k };
}

/** transform рисунка: место (центр), поправки «сдвинуть и уменьшить» (--d-fx/--d-fy/--d-fs ставит useDecorFit), поворот */
export const decorTransform = (rotate: number) =>
  `translate(calc(-50% + var(--d-fx, 0px)), calc(-50% + var(--d-fy, 0px))) rotate(${rotate}deg) scale(var(--d-fs, 1))`;

export type DecorPhone = "auto" | "custom" | "hide";

export function decorPhone(slide: WithOptions): DecorPhone {
  const v = slide.options?.[DECOR_PHONE_KEY];
  return v === "custom" || v === "hide" ? v : "auto";
}

export interface DecorPhonePlace {
  size: number;
  x: number;
  y: number;
}

/** Размер на телефоне в режиме «Auto»: вдвое больше доли ширины, чем на компьютере (экран телефона в 3–4 раза уже), не больше 90% */
export const autoPhoneSize = (size: number) => clamp(Math.round(size * 2), 1, 90);

/** Свой размер и место на телефоне; если не заданы — как в «Auto» */
export function decorPhonePlace(slide: WithOptions & Pick<Slide, "decor">): DecorPhonePlace {
  const d = slide.decor;
  const base = { size: autoPhoneSize(d?.size ?? 30), x: d?.x ?? 50, y: d?.y ?? 50 };
  const raw = slide.options?.[DECOR_P_KEY];
  if (typeof raw !== "string") return base;
  const [s, x, y] = raw.split(",").map(num);
  return {
    size: Number.isFinite(s) ? clamp(s, 1, 200) : base.size,
    x: Number.isFinite(x) ? clamp(x, -100, 200) : base.x,
    y: Number.isFinite(y) ? clamp(y, -100, 200) : base.y,
  };
}

export const packDecorPlace = (p: DecorPhonePlace) => `${Math.round(p.size)},${Math.round(p.x)},${Math.round(p.y)}`;

export type ClipSide = "t" | "b" | "l" | "r";
export const CLIP_SIDES: ClipSide[] = ["t", "b", "l", "r"];

export function decorClip(slide: WithOptions): Set<ClipSide> {
  const v = slide.options?.[DECOR_CLIP_KEY];
  return new Set(typeof v === "string" ? CLIP_SIDES.filter((s) => v.includes(s)) : []);
}

/** clip-path обёртки рисунка (обёртка = прямоугольник слайда): у отмеченных сторон край слайда, у остальных далеко за ним */
export function clipPathOf(sides: Set<ClipSide>): string | undefined {
  if (sides.size === 0) return undefined;
  const far = "-2000vmax";
  const at = (s: ClipSide) => (sides.has(s) ? "0" : far);
  return `inset(${at("t")} ${at("r")} ${at("b")} ${at("l")})`;
}

export const DECOR_FADE_DEFAULT = 60;

/** На сколько % прозрачнее рисунок поверх текста на телефоне (0 — функция выключена) */
export function decorFade(slide: WithOptions): number {
  const v = num(slide.options?.[DECOR_FADE_KEY]);
  return Number.isFinite(v) ? clamp(Math.round(v), 0, 90) : DECOR_FADE_DEFAULT;
}

// ---------- цвет текста ----------

export const TEXT_COLOR_KEY = "tColor";

const cleanColor = (c: string | undefined) => {
  const t = (c ?? "").trim();
  return t && parseColor(t) ? t : "";
};

export function textColors(slide: WithOptions): { text: string; heading: string } {
  const v = slide.options?.[TEXT_COLOR_KEY];
  if (typeof v !== "string") return { text: "", heading: "" };
  const [text, heading] = v.split("|");
  return { text: cleanColor(text), heading: cleanColor(heading) };
}

export const packTextColors = (text: string, heading: string) => (text || heading ? `${text}|${heading}` : undefined);

// ---------- ширина текста ----------

export const TEXT_WIDTH_KEY = "textW";

/** Ширина текста в % или null («Auto», как задано раскладкой) */
export function textWidth(slide: WithOptions): number | null {
  const v = num(slide.options?.[TEXT_WIDTH_KEY]);
  return Number.isFinite(v) ? clamp(Math.round(v), 10, 100) : null;
}

// ---------- отступы ----------

export const PAD_KEY = "pad";

/** Отступы сверху и снизу в % обычного; null — «Auto» */
export function slidePadding(slide: WithOptions): { top: number | null; bottom: number | null } {
  const v = slide.options?.[PAD_KEY];
  if (typeof v !== "string") return { top: null, bottom: null };
  const [t, b] = v.split(",").map((s) => (s.trim() === "" ? NaN : Number(s)));
  return { top: Number.isFinite(t) ? clamp(t, 0, 300) : null, bottom: Number.isFinite(b) ? clamp(b, 0, 300) : null };
}

export const packPadding = (top: number | null, bottom: number | null) =>
  top === null && bottom === null ? undefined : `${top ?? ""},${bottom ?? ""}`;

// ---------- всё вместе для показа слайда ----------

export interface SlideLookView {
  /** CSS-переменные и цвет на элементе слайда */
  style: CSSProperties;
  /** Классы слайда: pp-has-color, pp-has-hcolor, pp-has-textw, pp-pad-t, pp-pad-b */
  classes: string[];
}

export function slideLook(slide: WithOptions): SlideLookView {
  const style: Record<string, string> = {};
  const classes: string[] = [];
  const { text, heading } = textColors(slide);
  if (text) {
    // Свой цвет сильнее автоматического тона (pp-tone-*): переменные стоят прямо на слайде
    style["--color-text-main"] = text;
    style["--color-text-muted"] = `color-mix(in srgb, ${text} 72%, transparent)`;
    style["--pp-line"] = `color-mix(in srgb, ${text} 28%, transparent)`;
    style["--pp-line-strong"] = `color-mix(in srgb, ${text} 40%, transparent)`;
    style.color = text;
    classes.push("pp-has-color");
  }
  if (heading) {
    style["--pp-head-color"] = heading;
    classes.push("pp-has-hcolor");
  }
  const w = textWidth(slide);
  if (w !== null) {
    style["--pp-text-w"] = `${w}%`;
    classes.push("pp-has-textw");
  }
  const pad = slidePadding(slide);
  if (pad.top !== null) {
    style["--pp-pad-tk"] = String(pad.top / 100);
    classes.push("pp-pad-t");
  }
  if (pad.bottom !== null) {
    style["--pp-pad-bk"] = String(pad.bottom / 100);
    classes.push("pp-pad-b");
  }
  return { style: style as CSSProperties, classes };
}
