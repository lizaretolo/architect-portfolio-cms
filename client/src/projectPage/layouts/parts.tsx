import type { CSSProperties } from "react";
import { COVER_TRANSITION_NAME } from "../../utils/navigation";
import { imgProps, SIZES } from "../../utils/images";
import type { BlockView, ImageView } from "../types";

/** Текст с абзацами: пустая строка делит абзацы, одиночный перенос остаётся переносом */
export function Paragraphs({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return null;
  return (
    <div className={className}>
      {parts.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </div>
  );
}

export const firstBlock = (blocks: BlockView[], role: BlockView["role"]) => blocks.find((b) => b.role === role);
export const allBlocks = (blocks: BlockView[], role: BlockView["role"]) => blocks.filter((b) => b.role === role);

/** Заголовок и абзацы слайда (если заполнены) */
export function HeadingAndTexts({ blocks, className }: { blocks: BlockView[]; className?: string }) {
  const heading = firstBlock(blocks, "heading");
  const texts = allBlocks(blocks, "text").filter((b) => b.body);
  if (!heading?.title && texts.length === 0) return null;
  return (
    <div className={className}>
      {heading?.title && <h2>{heading.title}</h2>}
      {texts.map((b) => (
        <Paragraphs key={b.id} text={b.body} />
      ))}
    </div>
  );
}

/** Есть ли у слайда заголовок или текст */
export const hasHeadingOrText = (blocks: BlockView[]) =>
  !!firstBlock(blocks, "heading")?.title || allBlocks(blocks, "text").some((b) => b.body);

/** Число из опции раскладки с допустимыми значениями */
export function numberOption(options: Record<string, string | number | boolean>, key: string, allowed: number[], fallback: number): number {
  const v = Number(options[key]);
  return allowed.includes(v) ? v : fallback;
}

export function stringOption<T extends string>(options: Record<string, string | number | boolean>, key: string, allowed: readonly T[], fallback: T): T {
  const v = options[key];
  return typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

const RATIOS = { "4:3": "4 / 3", "3:2": "3 / 2", "1:1": "1 / 1", "16:9": "16 / 9" } as const;
export type RatioOption = keyof typeof RATIOS | "natural";

/** CSS aspect-ratio картинки: заданный в раскладке или натуральный (если размеры оригинала известны) */
export function ratioFor(img: ImageView, ratio: RatioOption): string | undefined {
  if (ratio !== "natural") return RATIOS[ratio];
  return img.w && img.h ? `${img.w} / ${img.h}` : "16 / 10";
}

interface FigureProps {
  img: ImageView;
  ratio: RatioOption;
  showTitle: boolean;
  showCaption: boolean;
  /** Первые картинки страницы грузятся сразу, остальные по мере прокрутки */
  eager?: boolean;
}

/**
 * Сама картинка (без подписи). Окно-карусель (и лупа в нём) работает через data-атрибуты:
 * события ловит projectPage/useZoom.tsx
 */
export function FigureMedia({
  img,
  ratio,
  eager,
  className = "",
  sizes = SIZES.page,
}: {
  img: ImageView;
  ratio: RatioOption;
  eager?: boolean;
  className?: string;
  /** Сколько места картинка занимает на экране: по нему браузер выбирает уменьшенную копию */
  sizes?: string;
}) {
  const zoomable = img.viewer || img.lens > 0;
  // Выключено в редакторе (вкладка Zoom): приближение при наведении / касании и кружок «развернуть»
  const quiet = `${img.hoverZoom === false ? "pp-no-hover" : ""} ${img.expandIcon === false ? "pp-no-icon" : ""}`;
  return (
    <div
      className={`pp-figure-media ${zoomable ? "pp-zoomable" : ""} ${quiet} ${className}`}
      style={{ aspectRatio: ratioFor(img, ratio) }}
      data-img-id={zoomable ? img.id : undefined}
      data-viewer={img.viewer ? "" : undefined}
      data-lens={img.lens > 0 ? img.lens : undefined}
      role={zoomable ? "button" : undefined}
      tabIndex={zoomable ? 0 : undefined}
      aria-label={zoomable ? img.alt || img.title || "Open image" : undefined}
    >
      <img
        {...imgProps(img.src, sizes)}
        alt={img.alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        style={img.position ? { objectPosition: img.position } : undefined}
      />
    </div>
  );
}

/** Заголовок, подпись и автор картинки (если включены у слайда и заполнены) */
export function FigureCaption({ img, showTitle, showCaption }: { img: ImageView; showTitle: boolean; showCaption: boolean }) {
  const title = showTitle ? img.title : "";
  const caption = showCaption ? img.caption : "";
  const credit = showCaption ? img.credit : "";
  if (!title && !caption && !credit) return null;
  return (
    <figcaption>
      {title && <span className="pp-figure-title">{title}</span>}
      {caption && <span className="pp-figure-caption">{caption}</span>}
      {credit && <small className="pp-figure-credit">{credit}</small>}
    </figcaption>
  );
}

/** Картинка с заголовком и подписью (их можно включать и выключать у слайда) */
export function Figure({ img, ratio, showTitle, showCaption, eager }: FigureProps) {
  return (
    <figure className="pp-figure">
      <FigureMedia img={img} ratio={ratio} eager={eager} />
      <FigureCaption img={img} showTitle={showTitle} showCaption={showCaption} />
    </figure>
  );
}

/** Картинка, которая при переходе с главной «вырастает» из картинки проекта */
export const coverImageStyle = (img: ImageView): CSSProperties => ({
  objectPosition: img.position,
  ...({ viewTransitionName: COVER_TRANSITION_NAME } as CSSProperties),
});
