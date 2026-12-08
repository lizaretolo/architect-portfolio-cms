import { useRef, type CSSProperties, type ReactNode } from "react";
import { getLayout } from "./layouts/registry";
import type { ProjectPageView, SlideView } from "./types";
import { useDecorFade } from "./useDecorFade";
import { useDecorFit } from "./useDecorFit";

interface PageSlideProps {
  slide: SlideView;
  page: ProjectPageView;
  index: number;
  /** Только в админке: кнопки редактирования слайда */
  controls?: ReactNode;
}

/**
 * Один слайд страницы: общая обёртка (якорь для меню, фон, тон текста, разделители, рисунок-декор,
 * анимация появления), внутри раскладка из реестра (.pp-slide-body)
 */
export function PageSlide({ slide, page, index, controls }: PageSlideProps) {
  const layout = getLayout(slide.layout);
  const decorRef = useRef<HTMLSpanElement>(null);
  const decor = slide.decor;
  const sides = decor ? clipSides(slide.options) : "";
  // «Cut»: края обрезает clip-path обёртки; «Shrink»: рисунок сдвигается внутрь и уменьшается (useDecorFit)
  const fit = !!decor && !decor.boxStyle.clipPath && slide.options?.decorEdge === "fit";
  const clip = decor?.boxStyle.clipPath ? sides : "";
  useDecorFit(decorRef, sides, fit, [decor?.src, decor?.phone, JSON.stringify(decor?.style)]);
  useDecorFade(decorRef, decor && decor.phone !== "hide" ? decor.fade : 0, [decor?.src, clip, decor?.phone, JSON.stringify(decor?.style)]);

  const classes = [
    "pp-slide",
    `pp-layout-${layout.id}`,
    slide.tone ? `pp-tone-${slide.tone}` : "",
    ...slide.look.classes,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section
      id={slide.id}
      className={classes}
      data-layout={slide.layout}
      data-anim={slide.anim !== "none" ? slide.anim : undefined}
      style={{ ...slide.background, ...slide.look.style }}
    >
      {decor && (
        // Обёртка во весь слайд: слой рисунка и обрезка по краям слайда (clip-path), сама картинка внутри
        <span
          ref={decorRef}
          className={`pp-decor-box pp-decor--${decor.layer} pp-decor--phone-${decor.phone}`}
          style={{ ...decor.boxStyle, "--d-fade": String(decor.fade) } as CSSProperties}
          data-clip={clip || undefined}
          aria-hidden="true"
        >
          <img
            className="pp-decor"
            src={decor.src}
            alt=""
            draggable={false}
            loading={index < 2 ? "eager" : "lazy"}
            decoding="async"
            style={decor.style}
          />
        </span>
      )}
      <div className="pp-slide-body">{layout.render({ slide, page, eager: index < 2, isFirst: index === 0 })}</div>
      {slide.dividers.map((d) => (
        <span key={d.key} className={`pp-dv pp-dv--${d.side} pp-dv--${d.style}`} style={d.css} aria-hidden="true" />
      ))}
      {controls}
    </section>
  );
}

const clipSides = (options: SlideView["options"]) => {
  const v = options?.decorClip;
  return typeof v === "string" ? v.replace(/[^tblr]/g, "") : "";
};
