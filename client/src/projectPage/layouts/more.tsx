import { useEffect, useRef, type CSSProperties } from "react";
import { Carousel, CAROUSEL_OPTIONS, carouselSettings } from "./carousel";
import {
  Figure,
  FigureCaption,
  FigureMedia,
  HeadingAndTexts,
  Paragraphs,
  allBlocks,
  firstBlock,
  hasHeadingOrText,
  numberOption,
  stringOption,
  type RatioOption,
} from "./parts";
import type { LayoutDef } from "./registry";

/**
 * Дополнительные раскладки: карусель на странице, мозаика, план с параметрами, пара со сдвигом,
 * начало раздела, цитата с картинкой, панорама, авторы. Сервер не меняется: только прежние роли блоков,
 * все настройки в Slide.options.
 */

const RATIO_VALUES = ["natural", "4:3", "3:2", "1:1", "16:9"] as const;

/** Карусель картинок прямо на странице: листается колесом, стрелками, клавишами и свайпом */
export const carousel: LayoutDef = {
  id: "carousel",
  label: "Carousel",
  hint: "Images in a carousel right on the page. Visitors flip them with the arrows, the mouse wheel (while the pointer is over it), the ← → keys (when it is on screen) and a swipe on phones. Style, indicator, autoplay, colours and more below.",
  images: { min: 2, max: 24 },
  blocks: [{ role: "heading", multiple: false }],
  options: CAROUSEL_OPTIONS,
  render: ({ slide, eager, page }) => {
    const heading = firstBlock(slide.blocks, "heading");
    return (
      <div className="pc-wrap">
        {heading?.title && <h2>{heading.title}</h2>}
        <Carousel
          images={slide.images}
          settings={carouselSettings(slide.options)}
          showTitle={slide.showTitles}
          showCaption={slide.showCaptions}
          eager={eager}
          lang={page.shownLang}
        />
      </div>
    );
  },
};

/** Мозаика: картинки разной высоты в колонках, без обрезки */
export const masonry: LayoutDef = {
  id: "masonry",
  label: "Masonry",
  hint: "Many images of different heights in 2–4 columns, nothing is cropped. Images fill the columns top to bottom.",
  images: { min: 2, max: 24 },
  blocks: [{ role: "heading", multiple: false }],
  options: [
    { key: "columns", label: "Columns", type: "number", values: [2, 3, 4], default: 3 },
    { key: "gap", label: "Gaps", type: "enum", values: ["tight", "normal", "wide"], default: "normal" },
    {
      key: "phoneCols",
      label: "On phones",
      type: "number",
      values: [1, 2],
      default: 2,
      labels: { 1: "One column", 2: "Two columns" },
    },
  ],
  render: ({ slide, eager }) => {
    const heading = firstBlock(slide.blocks, "heading");
    const cols = numberOption(slide.options, "columns", [2, 3, 4], 3);
    const gap = stringOption(slide.options, "gap", ["tight", "normal", "wide"] as const, "normal");
    const phone = numberOption(slide.options, "phoneCols", [1, 2], 2);
    return (
      <div className="pp-masonry-wrap">
        {heading?.title && <h2>{heading.title}</h2>}
        <div
          className={`pp-masonry pp-masonry--${gap}`}
          style={{ ["--pp-cols" as string]: cols, ["--pp-phone-cols" as string]: phone } as CSSProperties}
        >
          {slide.images.map((img, i) => (
            <Figure
              key={img.id}
              img={img}
              ratio="natural"
              showTitle={slide.showTitles}
              showCaption={slide.showCaptions}
              eager={eager && i < cols}
            />
          ))}
        </div>
      </div>
    );
  },
};

/** Чертёж или план и рядом параметры */
export const plan: LayoutDef = {
  id: "plan",
  label: "Plan with facts",
  hint: "A large drawing or plan with a list of “label — value” rows next to it: area, rooms, levels. On phones the list goes under the drawing.",
  images: { min: 1, max: 1 },
  blocks: [
    { role: "heading", multiple: false },
    { role: "fact", multiple: true },
  ],
  options: [
    { key: "side", label: "Drawing", type: "enum", values: ["left", "right"], default: "left" },
    { key: "ratio", label: "Image shape", type: "enum", values: [...RATIO_VALUES], default: "natural" },
  ],
  render: ({ slide, eager }) => {
    const img = slide.images[0];
    const side = stringOption(slide.options, "side", ["left", "right"] as const, "left");
    const ratio = stringOption<RatioOption>(slide.options, "ratio", RATIO_VALUES, "natural");
    const heading = firstBlock(slide.blocks, "heading");
    const rows = allBlocks(slide.blocks, "fact").filter((b) => b.title || b.body);
    return (
      <div className={`pp-plan pp-plan--${side}`}>
        <div className="pp-plan-media">
          {img && <Figure img={img} ratio={ratio} showTitle={slide.showTitles} showCaption={slide.showCaptions} eager={eager} />}
        </div>
        <div className="pp-plan-body">
          {heading?.title && <h2>{heading.title}</h2>}
          <dl className="pp-facts pp-plan-facts">
            {rows.map((b) => (
              <div className="pp-fact" key={b.id}>
                <dt>{b.title}</dt>
                <dd>{b.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    );
  },
};

/** Две картинки на разной высоте, как в журнале; текст в свободном месте над нижней */
export const offset: LayoutDef = {
  id: "offset",
  label: "Offset pair",
  hint: "Two images side by side at different heights, like in a magazine. The heading and text (optional) sit in the free space above the lower image.",
  images: { min: 2, max: 2 },
  blocks: [
    { role: "heading", multiple: false },
    { role: "text", multiple: true },
  ],
  options: [
    {
      key: "high",
      label: "Higher image",
      type: "enum",
      values: ["left", "right"],
      default: "left",
      labels: { left: "Left", right: "Right" },
    },
    {
      key: "sizes",
      label: "Sizes",
      type: "enum",
      values: ["equal", "large-small", "small-large"],
      default: "large-small",
      labels: { equal: "Equal", "large-small": "Large + small", "small-large": "Small + large" },
    },
    { key: "ratio", label: "Image shape", type: "enum", values: [...RATIO_VALUES], default: "natural" },
  ],
  render: ({ slide, eager }) => {
    const [a, b] = slide.images;
    const high = stringOption(slide.options, "high", ["left", "right"] as const, "left");
    const sizes = stringOption(slide.options, "sizes", ["equal", "large-small", "small-large"] as const, "large-small");
    const ratio = stringOption<RatioOption>(slide.options, "ratio", RATIO_VALUES, "natural");
    const text = hasHeadingOrText(slide.blocks);
    const fig = (img: typeof a) =>
      img && <Figure img={img} ratio={ratio} showTitle={slide.showTitles} showCaption={slide.showCaptions} eager={eager} />;
    // Текст стоит в колонке нижней картинки, на свободном месте над ней
    const textEl = text ? <HeadingAndTexts blocks={slide.blocks} className="pp-offset-text" /> : null;
    return (
      <div className={`pp-offset pp-offset--${sizes} pp-offset--high-${high} ${text ? "has-text" : ""}`}>
        <div className={`pp-offset-col ${high === "left" ? "is-high" : "is-low"}`}>
          {high === "right" && textEl}
          {fig(a)}
        </div>
        <div className={`pp-offset-col ${high === "left" ? "is-low" : "is-high"}`}>
          {high === "left" && textEl}
          {fig(b)}
        </div>
      </div>
    );
  },
};

/** Начало раздела: номер, крупный заголовок, вводный абзац */
export const chapter: LayoutDef = {
  id: "chapter",
  label: "Chapter title",
  hint: "The start of a section: a number (counted automatically among the chapter slides of the page) or a short line, a large heading and an introduction.",
  images: { min: 0, max: 0 },
  blocks: [
    { role: "heading", multiple: false },
    { role: "text", multiple: true },
  ],
  options: [
    {
      key: "mark",
      label: "Above the heading",
      type: "enum",
      values: ["number", "line", "none"],
      default: "number",
      labels: { number: "Number 01, 02…", line: "Short line", none: "Nothing" },
    },
    { key: "align", label: "Alignment", type: "enum", values: ["left", "center"], default: "left" },
    { key: "size", label: "Heading size", type: "enum", values: ["large", "huge"], default: "large" },
  ],
  render: ({ slide, page }) => {
    const mark = stringOption(slide.options, "mark", ["number", "line", "none"] as const, "number");
    const align = stringOption(slide.options, "align", ["left", "center"] as const, "left");
    const size = stringOption(slide.options, "size", ["large", "huge"] as const, "large");
    const heading = firstBlock(slide.blocks, "heading");
    const texts = allBlocks(slide.blocks, "text").filter((b) => b.body);
    const n = page.slides.filter((s) => s.layout === "chapter").findIndex((s) => s.id === slide.id) + 1;
    return (
      <div className={`pp-chapter pp-chapter--${size} pp-align-${align}`}>
        {mark === "number" && <span className="pp-chapter-num">{String(Math.max(1, n)).padStart(2, "0")}</span>}
        {mark === "line" && <span className="pp-chapter-line" aria-hidden="true" />}
        {heading?.title && <h2>{heading.title}</h2>}
        {texts.length > 0 && (
          <div className="pp-chapter-lead">
            {/* Пустая строка в тексте — новый абзац, как в остальных раскладках (раньше весь блок был одним <p>) */}
            {texts.map((b) => (
              <Paragraphs key={b.id} text={b.body} />
            ))}
          </div>
        )}
      </div>
    );
  },
};

/** Цитата рядом с картинкой */
export const quoteImage: LayoutDef = {
  id: "quote-image",
  label: "Quote + image",
  hint: "A quote or a short statement in large letters next to an image. On phones the image comes first.",
  images: { min: 1, max: 1 },
  blocks: [{ role: "quote", multiple: false }],
  options: [
    { key: "side", label: "Image", type: "enum", values: ["left", "right"], default: "left" },
    { key: "ratio", label: "Image shape", type: "enum", values: [...RATIO_VALUES], default: "4:3" },
  ],
  render: ({ slide, eager }) => {
    const img = slide.images[0];
    const side = stringOption(slide.options, "side", ["left", "right"] as const, "left");
    const ratio = stringOption<RatioOption>(slide.options, "ratio", RATIO_VALUES, "4:3");
    const q = firstBlock(slide.blocks, "quote");
    return (
      <div className={`pp-quote-image pp-quote-image--${side}`}>
        <div className="pp-quote-image-media">
          {img && <Figure img={img} ratio={ratio} showTitle={slide.showTitles} showCaption={slide.showCaptions} eager={eager} />}
        </div>
        <blockquote className="pp-quote pp-align-left">
          <p>{q?.body}</p>
          {q?.title && <cite>{q.title}</cite>}
        </blockquote>
      </div>
    );
  },
};

/** Панорама на всю ширину; на телефоне её двигают пальцем */
function PanoramaView({ slide, eager }: { slide: Parameters<LayoutDef["render"]>[0]["slide"]; eager: boolean }) {
  const img = slide.images[0];
  const scroller = useRef<HTMLDivElement>(null);
  // На телефоне панорама шире экрана: в начале показываем середину (или точку фокуса картинки)
  // Ширина меняется (поворот телефона, загрузка картинки): снова в середину, пока посетитель сам не двигал панораму
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let touched = false;
    const center = () => {
      if (touched || el.scrollWidth <= el.clientWidth) return;
      const fx = img?.position ? parseFloat(img.position) / 100 : 0.5;
      el.scrollLeft = (el.scrollWidth - el.clientWidth) * (Number.isFinite(fx) ? fx : 0.5);
    };
    const onUser = () => (touched = true);
    center();
    const ro = new ResizeObserver(center);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    el.addEventListener("pointerdown", onUser);
    el.addEventListener("wheel", onUser, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("pointerdown", onUser);
      el.removeEventListener("wheel", onUser);
    };
  }, [img?.id, img?.position]);
  const heading = firstBlock(slide.blocks, "heading");
  const height = stringOption(slide.options, "height", ["natural", "low", "high"] as const, "natural");
  const phone = stringOption(slide.options, "phone", ["scroll", "fit"] as const, "scroll");
  if (!img) return null;
  return (
    <div className={`pp-panorama pp-panorama--${height} pp-panorama--phone-${phone}`}>
      {heading?.title && <h2>{heading.title}</h2>}
      <figure className="pp-figure">
        <div ref={scroller} className="pp-panorama-scroll">
          <div className="pp-panorama-inner" style={{ ["--pp-ar" as string]: img.w && img.h ? img.w / img.h : 3 } as CSSProperties}>
            {/* На телефоне панорама шире экрана (двигается пальцем): нужна крупная копия */}
            <FigureMedia img={img} ratio="natural" eager={eager} sizes="(max-width: 900px) 300vw, 100vw" />
          </div>
        </div>
        <FigureCaption img={img} showTitle={slide.showTitles} showCaption={slide.showCaptions} />
      </figure>
    </div>
  );
}

export const panorama: LayoutDef = {
  id: "panorama",
  label: "Panorama",
  hint: "A very wide image from edge to edge of the screen. On phones it keeps its height and visitors move it sideways with a finger (or it shrinks to fit).",
  images: { min: 1, max: 1 },
  blocks: [{ role: "heading", multiple: false }],
  options: [
    {
      key: "height",
      label: "Height",
      type: "enum",
      values: ["natural", "low", "high"],
      default: "natural",
      labels: { natural: "As the image", low: "Low strip", high: "High (cropped)" },
    },
    {
      key: "phone",
      label: "On phones",
      type: "enum",
      values: ["scroll", "fit"],
      default: "scroll",
      labels: { scroll: "Move with a finger", fit: "Fit the width" },
    },
  ],
  render: ({ slide, eager }) => <PanoramaView slide={slide} eager={eager} />,
};

/** Авторы и участники проекта */
export const credits: LayoutDef = {
  id: "credits",
  label: "Credits",
  hint: "Who worked on the project, in 2–3 columns: “Architect — …”, “Structure — …”, “Photo — …”. Several names in one row: separate them with commas.",
  images: { min: 0, max: 0 },
  blocks: [
    { role: "heading", multiple: false },
    { role: "fact", multiple: true, label: "Credit", addLabel: "credit" },
  ],
  options: [
    { key: "columns", label: "Columns", type: "number", values: [2, 3], default: 3 },
    { key: "align", label: "Alignment", type: "enum", values: ["left", "center"], default: "left" },
  ],
  render: ({ slide }) => {
    const heading = firstBlock(slide.blocks, "heading");
    const rows = allBlocks(slide.blocks, "fact").filter((b) => b.title || b.body);
    const cols = numberOption(slide.options, "columns", [2, 3], 3);
    const align = stringOption(slide.options, "align", ["left", "center"] as const, "left");
    return (
      <div className={`pp-credits-wrap pp-align-${align}`}>
        {heading?.title && <h2>{heading.title}</h2>}
        <dl className="pp-credits" style={{ ["--pp-cols" as string]: cols } as CSSProperties}>
          {rows.map((b) => (
            <div className="pp-credit" key={b.id}>
              <dt>{b.title}</dt>
              <dd>
                {/* Имена через запятую или каждое с новой строки */}
                {b.body
                  .split(/[,\n]/)
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .map((name, i) => (
                    <span key={i}>{name}</span>
                  ))}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    );
  },
};
