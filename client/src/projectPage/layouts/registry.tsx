import { Fragment, type CSSProperties, type ReactNode } from "react";
import type { BlockRole, ProjectPageView, SlideView } from "../types";
import { Compare, ImageStrip, LoopRow } from "./interactive";
import { carousel, chapter, credits, masonry, offset, panorama, plan, quoteImage } from "./more";
import { imgProps, SIZES } from "../../utils/images";
import {
  Figure,
  FigureCaption,
  FigureMedia,
  HeadingAndTexts,
  Paragraphs,
  allBlocks,
  coverImageStyle,
  firstBlock,
  numberOption,
  stringOption,
  type RatioOption,
} from "./parts";

/**
 * Реестр раскладок: каждая раскладка описана данными (сколько картинок, какие текстовые блоки,
 * какие опции) и одним компонентом показа. Из этого же описания строится форма редактора.
 * Новая раскладка = одна запись здесь + стили в project-page.css. Сервер менять не нужно.
 */

export interface OptionDef {
  key: string;
  label: string;
  type: "enum" | "number";
  values: (string | number)[];
  default: string | number;
  /** Подписи значений в редакторе (без них: значение с большой буквы) */
  labels?: Record<string, string>;
}

export interface LayoutProps {
  slide: SlideView;
  page: ProjectPageView;
  /** Первые слайды страницы: их картинки грузятся сразу */
  eager: boolean;
  /** Это самый первый слайд страницы */
  isFirst: boolean;
}

/** Поле текстового блока в форме редактора */
export interface BlockField {
  label: string;
  multiline: boolean;
  placeholder?: string;
}

/** Как текстовый блок каждой роли выглядит в форме редактора: какие поля есть и как они подписаны */
export interface BlockRoleDef {
  label: string;
  /** Для кнопки «+ Add …» */
  addLabel: string;
  title?: BlockField;
  body?: BlockField;
}

export const BLOCK_ROLES: Record<BlockRole, BlockRoleDef> = {
  heading: { label: "Heading", addLabel: "heading", title: { label: "Heading", multiline: false } },
  text: {
    label: "Text",
    addLabel: "text block",
    body: { label: "Text", multiline: true, placeholder: "Enter starts a new line, a blank line starts a new paragraph" },
  },
  column: {
    label: "Column",
    addLabel: "column",
    title: { label: "Column heading (optional)", multiline: false },
    body: { label: "Text", multiline: true, placeholder: "Enter starts a new line, a blank line starts a new paragraph" },
  },
  fact: {
    label: "Row",
    addLabel: "row",
    title: { label: "Label", multiline: false, placeholder: "e.g. Area" },
    body: { label: "Value", multiline: true, placeholder: "e.g. 240 m² (Enter starts a new line)" },
  },
  quote: {
    label: "Quote",
    addLabel: "quote",
    body: { label: "Quote", multiline: true, placeholder: "Enter starts a new line" },
    title: { label: "Author (optional)", multiline: false },
  },
};

/** Текстовые блоки раскладки: роль и можно ли добавить несколько таких блоков */
export interface LayoutBlockDef {
  role: BlockRole;
  multiple: boolean;
  /** Своя подпись блока в этой раскладке (например, «Step» для column в «Steps») */
  label?: string;
  addLabel?: string;
}

export interface LayoutDef {
  id: string;
  label: string;
  /** Подсказка в редакторе: что показывает раскладка */
  hint: string;
  /** Сколько картинок показывает раскладка (лишние остаются в слайде, но не показываются) */
  images: { min: number; max: number };
  /** Какие текстовые блоки нужны (из этого строится форма редактора) */
  blocks: LayoutBlockDef[];
  options: OptionDef[];
  /** Картинки раскладки не открываются в окне-карусели (например, «до / после»: их двигают мышью) */
  noZoom?: boolean;
  render: (props: LayoutProps) => ReactNode;
}

/** Разделы окна выбора раскладки в редакторе (admin/LayoutPicker.tsx) */
export const LAYOUT_GROUPS = [
  { id: "images", label: "Images" },
  { id: "mixed", label: "Images + text" },
  { id: "text", label: "Text" },
  { id: "facts", label: "Facts & process" },
  { id: "separators", label: "Separators" },
] as const;
export type LayoutGroup = (typeof LAYOUT_GROUPS)[number]["id"];

const GROUP_OF: Record<string, LayoutGroup> = {
  row: "images",
  mosaic: "images",
  full: "images",
  strip: "images",
  carousel: "images",
  masonry: "images",
  offset: "images",
  panorama: "images",
  "media-text": "mixed",
  sticky: "mixed",
  compare: "mixed",
  plan: "mixed",
  "quote-image": "mixed",
  chapter: "text",
  text: "text",
  columns: "text",
  quote: "text",
  facts: "facts",
  numbers: "facts",
  steps: "facts",
  credits: "facts",
  divider: "separators",
};

/** Раздел раскладки в окне выбора (неизвестные — в «Images + text») */
export const layoutGroup = (id: string): LayoutGroup => GROUP_OF[id] ?? "mixed";

const RATIO_VALUES = ["natural", "4:3", "3:2", "1:1", "16:9"] as const;
/** Выравнивание текста слайда (класс pp-align-*) */
const ALIGN_VALUES = ["left", "center", "right"] as const;

/** Как картинки идут на телефоне (класс pp-phone-*): столбиком, по две в ряд или лентой, которая листается пальцем */
const PHONE_VALUES = ["strip", "stack", "two"] as const;
const MOSAIC_PHONE = ["strip", "stack"] as const;
const PHONE_LABELS ={ strip: "Swipe strip", stack: "One under another", two: "Two per row" };
const phoneOption = (values: readonly string[]): OptionDef => ({
  key: "phone",
  label: "On phones",
  type: "enum",
  values: [...values],
  default: "strip",
  labels: PHONE_LABELS,
});

// ---------- Раскладки ----------

/** Первый экран: большая картинка, название проекта, тип, город и год */
const cover: LayoutDef = {
  id: "cover",
  label: "Cover",
  hint: "Full-screen image with the project name, type, city and year (taken from the project card).",
  images: { min: 0, max: 1 },
  blocks: [],
  options: [],
  render: ({ slide, page }) => {
    const img = slide.images[0];
    return (
      <div className="pp-cover">
        {img && (
          <img
            className="pp-cover-img"
            {...imgProps(img.src, SIZES.cover)}
            alt={page.title}
            loading="eager"
            decoding="async"
            draggable={false}
            style={coverImageStyle(img)}
          />
        )}
        <div className="pp-cover-shade" />
        <div className="pp-cover-text">
          <p className="eyebrow">{[page.type, page.year].filter(Boolean).join(" · ")}</p>
          <h1>{page.title}</h1>
          {page.location && <p className="pp-cover-place">{page.location}</p>}
        </div>
      </div>
    );
  },
};

/** 1, 2 или 3 картинки в ряд; лишние переносятся на следующий ряд */
const row: LayoutDef = {
  id: "row",
  label: "Images in a row",
  hint: "1, 2 or 3 images per row. More images continue on the next rows.",
  images: { min: 1, max: 24 },
  blocks: [],
  options: [
    { key: "columns", label: "Per row", type: "number", values: [1, 2, 3], default: 3 },
    { key: "ratio", label: "Image shape", type: "enum", values: [...RATIO_VALUES], default: "4:3" },
    phoneOption(PHONE_VALUES),
  ],
  render: ({ slide, eager, isFirst }) => {
    const columns = numberOption(slide.options, "columns", [1, 2, 3], 3);
    const ratio = stringOption<RatioOption>(slide.options, "ratio", RATIO_VALUES, columns === 1 ? "natural" : "4:3");
    // Одна картинка в ряд: на телефоне ей лента не нужна
    const phone = slide.images.length < 2 ? "stack" : stringOption(slide.options, "phone", PHONE_VALUES, "strip");
    const fig = (img: (typeof slide.images)[number], i: number) => (
      <Figure
        img={img}
        ratio={ratio}
        showTitle={slide.showTitles}
        showCaption={slide.showCaptions}
        eager={eager && (isFirst || i < columns)}
      />
    );
    const style = { ["--pp-cols" as string]: columns } as CSSProperties;
    // Лента на телефоне бесконечная: после последней снова первая (копии ряда видны только на телефоне)
    if (phone === "strip") {
      return (
        <LoopRow
          images={slide.images}
          className="pp-row pp-phone-strip"
          style={style}
          renderItem={(img, i, clone) =>
            clone ? (
              <div key={`c${i}-${img.id}`} className="pp-loop-clone" aria-hidden="true">
                {fig(img, 99)}
              </div>
            ) : (
              <Fragment key={img.id}>{fig(img, i)}</Fragment>
            )
          }
        />
      );
    }
    return (
      <div className={`pp-row pp-phone-${phone}`} style={style}>
        {slide.images.map((img, i) => (
          <Fragment key={img.id}>{fig(img, i)}</Fragment>
        ))}
      </div>
    );
  },
};

/** 1 или 2 картинки и текст справа или слева */
const mediaText: LayoutDef = {
  id: "media-text",
  label: "Images with text",
  hint: "One or two images with a heading and text on the right or on the left.",
  images: { min: 1, max: 2 },
  blocks: [{ role: "heading", multiple: false }, { role: "text", multiple: true }],
  options: [
    { key: "side", label: "Text side", type: "enum", values: ["right", "left"], default: "right" },
    { key: "ratio", label: "Image shape", type: "enum", values: [...RATIO_VALUES], default: "natural" },
    {
      key: "phoneOrder",
      label: "On phones",
      type: "enum",
      values: ["images", "text"],
      default: "images",
      labels: { images: "Images first", text: "Text first" },
    },
  ],
  render: ({ slide, eager }) => {
    const side = stringOption(slide.options, "side", ["right", "left"] as const, "right");
    const ratio = stringOption<RatioOption>(slide.options, "ratio", RATIO_VALUES, "natural");
    const phoneOrder = stringOption(slide.options, "phoneOrder", ["images", "text"] as const, "images");
    const images = slide.images.slice(0, 2);
    const heading = firstBlock(slide.blocks, "heading");
    const texts = allBlocks(slide.blocks, "text");
    return (
      <div className={`pp-media-text pp-side-${side} pp-phone-${phoneOrder}-first`}>
        <div className={`pp-media-text-media pp-count-${images.length}`}>
          {images.map((img) => (
            <Figure key={img.id} img={img} ratio={ratio} showTitle={slide.showTitles} showCaption={slide.showCaptions} eager={eager} />
          ))}
        </div>
        <div className="pp-media-text-body">
          {heading?.title && <h2>{heading.title}</h2>}
          {texts.map((b) => (
            <Paragraphs key={b.id} text={b.body} />
          ))}
        </div>
      </div>
    );
  },
};

/** Только текст в одну колонку */
const text: LayoutDef = {
  id: "text",
  label: "Text only",
  hint: "A heading and text in one column.",
  images: { min: 0, max: 0 },
  blocks: [{ role: "heading", multiple: false }, { role: "text", multiple: true }],
  options: [{ key: "align", label: "Alignment", type: "enum", values: [...ALIGN_VALUES], default: "left" }],
  render: ({ slide }) => {
    const align = stringOption(slide.options, "align", ALIGN_VALUES, "left");
    const heading = firstBlock(slide.blocks, "heading");
    return (
      <div className={`pp-text pp-align-${align}`}>
        {heading?.title && <h2>{heading.title}</h2>}
        {allBlocks(slide.blocks, "text").map((b) => (
          <Paragraphs key={b.id} text={b.body} />
        ))}
      </div>
    );
  },
};

/** 2–3 колонки текста, у каждой может быть свой заголовок */
const columns: LayoutDef = {
  id: "columns",
  label: "Text columns",
  hint: "2 or 3 columns of text, each with an optional heading. Extra columns continue on the next row.",
  images: { min: 0, max: 0 },
  blocks: [{ role: "heading", multiple: false }, { role: "column", multiple: true }],
  options: [
    { key: "columns", label: "Columns", type: "number", values: [2, 3], default: 3 },
    { key: "align", label: "Alignment", type: "enum", values: [...ALIGN_VALUES], default: "left" },
  ],
  render: ({ slide }) => {
    const count = numberOption(slide.options, "columns", [2, 3], 3);
    const align = stringOption(slide.options, "align", ALIGN_VALUES, "left");
    const heading = firstBlock(slide.blocks, "heading");
    const cols = allBlocks(slide.blocks, "column");
    return (
      <div className={`pp-columns-wrap pp-align-${align}`}>
        {heading?.title && <h2>{heading.title}</h2>}
        <div className="pp-columns" style={{ ["--pp-cols" as string]: count }}>
          {cols.map((b) => (
            <div className="pp-column" key={b.id}>
              {b.title && <h3>{b.title}</h3>}
              <Paragraphs text={b.body} />
            </div>
          ))}
        </div>
      </div>
    );
  },
};

/** «Паспорт» проекта: список «параметр — значение» */
const facts: LayoutDef = {
  id: "facts",
  label: "Key facts",
  hint: "A list of “label — value” rows: area, client, status and so on.",
  images: { min: 0, max: 0 },
  blocks: [{ role: "heading", multiple: false }, { role: "fact", multiple: true }],
  options: [],
  render: ({ slide }) => {
    const heading = firstBlock(slide.blocks, "heading");
    const rows = allBlocks(slide.blocks, "fact").filter((b) => b.title || b.body);
    return (
      <div className="pp-facts-wrap">
        {heading?.title && <h2>{heading.title}</h2>}
        <dl className="pp-facts">
          {rows.map((b) => (
            <div className="pp-fact" key={b.id}>
              <dt>{b.title}</dt>
              <dd>{b.body}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  },
};

/** Цитата или крупное утверждение */
const quote: LayoutDef = {
  id: "quote",
  label: "Quote",
  hint: "A quote or a short statement in large letters.",
  images: { min: 0, max: 0 },
  blocks: [{ role: "quote", multiple: false }],
  options: [{ key: "align", label: "Alignment", type: "enum", values: [...ALIGN_VALUES], default: "center" }],
  render: ({ slide }) => {
    const q = firstBlock(slide.blocks, "quote");
    const align = stringOption(slide.options, "align", ALIGN_VALUES, "center");
    return (
      <blockquote className={`pp-quote pp-align-${align}`}>
        <p>{q?.body}</p>
        {q?.title && <cite>{q.title}</cite>}
      </blockquote>
    );
  },
};

/** Одна большая картинка и две поменьше рядом с ней (большая слева или справа) */
const mosaic: LayoutDef = {
  id: "mosaic",
  label: "Large + two small",
  hint: "One large image and up to two smaller ones stacked next to it. On phones they go one under another.",
  images: { min: 1, max: 3 },
  blocks: [],
  options: [
    { key: "side", label: "Large image", type: "enum", values: ["left", "right"], default: "left" },
    phoneOption(MOSAIC_PHONE),
  ],
  render: ({ slide, eager }) => {
    const side = stringOption(slide.options, "side", ["left", "right"] as const, "left");
    const images = slide.images.slice(0, 3);
    const phone = images.length < 2 ? "stack" : stringOption(slide.options, "phone", MOSAIC_PHONE, "strip");
    return (
      <div className={`pp-mosaic pp-mosaic--${side} pp-count-${images.length} pp-phone-${phone}`}>
        {images.map((img, i) => (
          <Figure
            key={img.id}
            img={img}
            ratio={i === 0 ? "4:3" : "natural"}
            showTitle={slide.showTitles}
            showCaption={slide.showCaptions}
            eager={eager}
          />
        ))}
      </div>
    );
  },
};

// ---------- Остальные раскладки ----------

const FULL_HEIGHTS = ["screen", "16:9", "natural"] as const;
const FULL_TEXT = ["bottom-left", "bottom-right", "center", "below"] as const;

/** Одна картинка от края до края экрана; заголовок и текст поверх неё (в углу или по центру) или под ней */
const full: LayoutDef = {
  id: "full",
  label: "Full-width image",
  hint: "One image from edge to edge of the screen. The heading and text (optional) go over the image or below it.",
  images: { min: 1, max: 1 },
  blocks: [{ role: "heading", multiple: false }, { role: "text", multiple: true }],
  options: [
    {
      key: "height",
      label: "Height",
      type: "enum",
      values: [...FULL_HEIGHTS],
      default: "screen",
      labels: { screen: "Full screen", "16:9": "16:9", natural: "As the image" },
    },
    {
      key: "text",
      label: "Text",
      type: "enum",
      values: [...FULL_TEXT],
      default: "bottom-left",
      labels: { "bottom-left": "Bottom left", "bottom-right": "Bottom right", center: "Center", below: "Below the image" },
    },
  ],
  render: ({ slide, eager }) => {
    const img = slide.images[0];
    const height = stringOption(slide.options, "height", FULL_HEIGHTS, "screen");
    const where = stringOption(slide.options, "text", FULL_TEXT, "bottom-left");
    const over = where !== "below";
    const hasText = !!firstBlock(slide.blocks, "heading")?.title || allBlocks(slide.blocks, "text").some((b) => b.body);
    const text = hasText ? <HeadingAndTexts blocks={slide.blocks} className={`pp-full-text ${over ? "pp-tone-dark" : ""}`} /> : null;
    return (
      <div className={`pp-full pp-full--h-${height} pp-full--t-${where}`}>
        <figure className="pp-figure">
          <div className="pp-full-stage">
            {img && <FigureMedia img={img} ratio={height === "16:9" ? "16:9" : "natural"} eager={eager} sizes={height === "screen" ? SIZES.cover : SIZES.wide} />}
            {over && text && <div className="pp-full-shade" aria-hidden="true" />}
            {over && text}
          </div>
          {img && <FigureCaption img={img} showTitle={slide.showTitles} showCaption={slide.showCaptions} />}
        </figure>
        {!over && text}
      </div>
    );
  },
};

const STRIP_SIZES = ["small", "medium", "large"] as const;

/** Лента: картинки одной высоты в горизонтальный ряд, листается пальцем, мышью и стрелками */
const strip: LayoutDef = {
  id: "strip",
  label: "Image strip",
  hint: "Images of the same height in one horizontal row that scrolls sideways: by finger, by dragging with the mouse or with the arrows. The next image peeks from the edge.",
  images: { min: 2, max: 24 },
  blocks: [{ role: "heading", multiple: false }],
  options: [
    {
      key: "size",
      label: "Height",
      type: "enum",
      values: [...STRIP_SIZES],
      default: "medium",
      labels: { small: "Low", medium: "Medium", large: "High" },
    },
  ],
  render: ({ slide, eager, page }) => {
    const heading = firstBlock(slide.blocks, "heading");
    return (
      <div className="pp-strip-wrap">
        {heading?.title && <h2>{heading.title}</h2>}
        <ImageStrip
          images={slide.images}
          size={stringOption(slide.options, "size", STRIP_SIZES, "medium")}
          showTitle={slide.showTitles}
          showCaption={slide.showCaptions}
          eager={eager}
          lang={page.shownLang}
        />
      </div>
    );
  },
};

const COMPARE_DIRS = ["left-right", "top-bottom"] as const;

/** «До / после»: две картинки одна над другой, граница между ними двигается */
const compare: LayoutDef = {
  id: "compare",
  label: "Before / after",
  hint: "Two images of the same place, one over the other, with a handle between them: a drawing and a photo, before and after. Visitors drag the handle. Image titles (if shown) become labels in the corners. Same proportions for both images work best.",
  images: { min: 2, max: 2 },
  blocks: [{ role: "heading", multiple: false }, { role: "text", multiple: true }],
  noZoom: true,
  options: [
    {
      key: "direction",
      label: "Handle moves",
      type: "enum",
      values: [...COMPARE_DIRS],
      default: "left-right",
      labels: { "left-right": "Left ↔ right", "top-bottom": "Up ↕ down" },
    },
    { key: "start", label: "Handle at first", type: "number", values: [25, 50, 75], default: 50, labels: { 25: "25%", 50: "50%", 75: "75%" } },
  ],
  render: ({ slide, eager, page }) => {
    const [before, after] = slide.images;
    return (
      <div className="pp-compare-wrap">
        <HeadingAndTexts blocks={slide.blocks} className="pp-compare-text" />
        {before && after ? (
          <Compare
            before={before}
            after={after}
            direction={stringOption(slide.options, "direction", COMPARE_DIRS, "left-right")}
            start={numberOption(slide.options, "start", [25, 50, 75], 50)}
            showTitle={slide.showTitles}
            showCaption={slide.showCaptions}
            eager={eager}
            lang={page.shownLang}
          />
        ) : (
          before && <Figure img={before} ratio="natural" showTitle={slide.showTitles} showCaption={slide.showCaptions} eager={eager} />
        )}
      </div>
    );
  },
};

/** Крупные цифры с подписями: «240 м²», «2024», «3 этажа» */
const numbers: LayoutDef = {
  id: "numbers",
  label: "Big numbers",
  hint: "2–4 large numbers in a row, each with a small label: area, year, floors. More rows continue below. On phones two per row.",
  images: { min: 0, max: 0 },
  blocks: [{ role: "heading", multiple: false }, { role: "fact", multiple: true, label: "Number", addLabel: "number" }],
  options: [{ key: "align", label: "Alignment", type: "enum", values: ["left", "center"], default: "left" }],
  render: ({ slide }) => {
    const heading = firstBlock(slide.blocks, "heading");
    const rows = allBlocks(slide.blocks, "fact").filter((b) => b.title || b.body);
    const align = stringOption(slide.options, "align", ["left", "center"] as const, "left");
    return (
      <div className={`pp-numbers-wrap pp-align-${align}`}>
        {heading?.title && <h2>{heading.title}</h2>}
        <dl className="pp-numbers" style={{ ["--pp-cols" as string]: Math.min(4, Math.max(1, rows.length)) }}>
          {rows.map((b) => (
            <div className="pp-number" key={b.id}>
              <dt>{b.title}</dt>
              <dd>{b.body}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  },
};

/** Этапы работы, соединённые линией: номер, заголовок, текст */
const steps: LayoutDef = {
  id: "steps",
  label: "Steps",
  hint: "Stages of the work joined by a line: concept, design, construction… Each step has a heading and text. Up to 4 per row on computers, one under another on phones.",
  images: { min: 0, max: 0 },
  blocks: [{ role: "heading", multiple: false }, { role: "column", multiple: true, label: "Step", addLabel: "step" }],
  options: [
    {
      key: "numbers",
      label: "Markers",
      type: "enum",
      values: ["on", "off"],
      default: "on",
      labels: { on: "Numbers", off: "Dots" },
    },
  ],
  render: ({ slide }) => {
    const heading = firstBlock(slide.blocks, "heading");
    const list = allBlocks(slide.blocks, "column").filter((b) => b.title || b.body);
    const numbered = stringOption(slide.options, "numbers", ["on", "off"] as const, "on") === "on";
    return (
      <div className="pp-steps-wrap">
        {heading?.title && <h2>{heading.title}</h2>}
        <ol className={`pp-steps ${numbered ? "" : "pp-steps--dots"}`} style={{ ["--pp-cols" as string]: Math.min(4, Math.max(1, list.length)) }}>
          {list.map((b, i) => (
            <li className="pp-step" key={b.id}>
              <span className="pp-step-mark" aria-hidden="true">
                {numbered ? String(i + 1).padStart(2, "0") : ""}
              </span>
              {b.title && <h3>{b.title}</h3>}
              <Paragraphs text={b.body} />
            </li>
          ))}
        </ol>
      </div>
    );
  },
};

/** Текст стоит на месте, рядом прокручиваются картинки */
const sticky: LayoutDef = {
  id: "sticky",
  label: "Sticky text + images",
  hint: "The heading and text stay in place on one side while the images next to them scroll by. On phones the text comes first, then the images one under another.",
  images: { min: 1, max: 12 },
  blocks: [{ role: "heading", multiple: false }, { role: "text", multiple: true }],
  options: [
    { key: "side", label: "Text side", type: "enum", values: ["left", "right"], default: "left" },
    { key: "ratio", label: "Image shape", type: "enum", values: [...RATIO_VALUES], default: "natural" },
  ],
  render: ({ slide, eager }) => {
    const side = stringOption(slide.options, "side", ["left", "right"] as const, "left");
    const ratio = stringOption<RatioOption>(slide.options, "ratio", RATIO_VALUES, "natural");
    return (
      <div className={`pp-sticky pp-sticky--${side}`}>
        <div className="pp-sticky-text">
          <HeadingAndTexts blocks={slide.blocks} className="pp-sticky-inner" />
        </div>
        <div className="pp-sticky-media">
          {slide.images.map((img, i) => (
            <Figure
              key={img.id}
              img={img}
              ratio={ratio}
              showTitle={slide.showTitles}
              showCaption={slide.showCaptions}
              eager={eager && i < 2}
            />
          ))}
        </div>
      </div>
    );
  },
};

/** Перегородка отдельным слайдом */
const divider: LayoutDef = {
  id: "divider",
  label: "Divider",
  hint: "A thin line between slides. More line styles come later.",
  images: { min: 0, max: 0 },
  blocks: [],
  options: [],
  render: () => <hr className="pp-divider" />,
};

const LIST: LayoutDef[] = [
  cover,
  // Images
  row,
  mosaic,
  full,
  strip,
  carousel,
  masonry,
  offset,
  panorama,
  // Images + text
  mediaText,
  sticky,
  compare,
  plan,
  quoteImage,
  // Text
  chapter,
  text,
  columns,
  quote,
  // Facts & process
  facts,
  numbers,
  steps,
  credits,
  // Separators
  divider,
];

/** id первого экрана: он есть у каждой страницы, всегда первым слайдом и только один */
export const COVER_LAYOUT = "cover";

/**
 * Раскладки, которые редактор предлагает для слайдов, в этом порядке.
 * Первого экрана здесь нет: он создаётся вместе со страницей и не выбирается для других слайдов.
 */
export const LAYOUT_LIST: readonly LayoutDef[] = LIST.filter((l) => l.id !== COVER_LAYOUT);

export const LAYOUTS: Record<string, LayoutDef> = Object.fromEntries(LIST.map((l) => [l.id, l]));

/** Раскладка по id. Неизвестный id (например, из более новой версии) не ломает страницу */
export function getLayout(id: string): LayoutDef {
  return LAYOUTS[id] ?? fallback;
}

/** Запасная раскладка: все картинки подряд и весь текст, чтобы содержимое не пропало */
const fallback: LayoutDef = {
  id: "fallback",
  label: "Unknown layout",
  hint: "This layout comes from a newer version of the site. All images and texts are shown one after another.",
  images: { min: 0, max: 99 },
  blocks: [],
  options: [],
  render: (props) => (
    <>
      {row.render({ ...props, slide: { ...props.slide, options: { columns: 2 } } })}
      {text.render({
        ...props,
        slide: {
          ...props.slide,
          blocks: props.slide.blocks.map((b) => ({ ...b, role: b.role === "heading" ? "heading" : "text" })),
        },
      })}
    </>
  ),
};
