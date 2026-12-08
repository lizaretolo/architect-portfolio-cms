import type { CSSProperties } from "react";
import type { AdminImage, Lang } from "../admin/types";
import type { DividerView, Tone } from "./look";
import type { SlideLookView } from "./slideLook";

/**
 * Формат страницы проекта (ProjectDoc.page на сервере, AdminProject.page на фронтенде).
 *
 * Правила, чтобы старые версии из истории открывались без ошибок:
 *  - у любого поля есть значение по умолчанию, нормализация (admin/normalize.ts) подставляет его;
 *  - идентификаторы раскладок, анимаций, узоров и т. п. это строки: неизвестный id не ломает страницу.
 */

/** Как работает увеличение картинок слайда: none | viewer (окно просмотра) | lens (лупа) | both */
export type Magnify = "none" | "viewer" | "lens" | "both";

export interface SlideImageText {
  title: string;
  caption: string;
  alt: string;
}

export interface SlideImage extends AdminImage {
  /** Размеры оригинала: страница не прыгает, пока картинка грузится */
  w?: number;
  h?: number;
  lens: boolean;
  /** Во сколько раз лупа увеличивает картинку */
  lensStrength: number;
  viewer: { on: boolean; group: string };
  /** null или нет: автор по умолчанию со страницы проекта */
  credit?: string | null;
  texts: Partial<Record<Lang, SlideImageText>>;
}

export type BlockRole = "heading" | "text" | "column" | "fact" | "quote";

export interface BlockText {
  title: string;
  body: string;
}

export interface TextBlock {
  id: string;
  role: BlockRole;
  texts: Partial<Record<Lang, BlockText>>;
}

export interface SlideMenu {
  enabled: boolean;
  label: Partial<Record<Lang, string>>;
}

// Этап 4: фон, разделители, декор (показ: projectPage/look.ts и PageSlide)
export type Background =
  | { type: "none" }
  | { type: "color"; color: string }
  | { type: "gradient"; angle: number; stops: { color: string; pos: number }[] }
  | { type: "pattern"; id: string; color: string; bg: string; scale: number; opacity: number }
  | { type: "image"; image: AdminImage; fit: "cover" | "contain" | "tile"; overlay: string; overlayOpacity: number };

export interface Divider {
  style: string;
  side: "top" | "bottom" | "left" | "right";
  color: string;
  width: number;
}

export interface Decor {
  image: AdminImage;
  size: number;
  rotate: number;
  opacity: number;
  layer: "above" | "below";
  x: number;
  y: number;
}

export interface Slide {
  id: string;
  /** id из реестра раскладок (src/projectPage/layouts/registry.tsx) */
  layout: string;
  options: Record<string, string | number | boolean>;
  show: { titles: boolean; captions: boolean };
  images: SlideImage[];
  blocks: TextBlock[];
  menu?: SlideMenu;
  magnify: Magnify;
  lensSecondClick: "close" | "fullscreen";
  background?: Background | null;
  dividers?: Divider[];
  decor?: Decor | null;
  /** id анимации появления */
  anim: string;
}

export interface ProjectPage {
  /** Версия формата страницы */
  v: number;
  /** На каких языках есть страница */
  languages: Lang[];
  /** Автор картинок по умолчанию */
  defaultCredit: string;
  background?: Background | null;
  viewer: { scrollToSlide: boolean };
  /** Вид блока «предыдущий / следующий проект» внизу страницы. null: как обычно */
  switcher?: SwitcherLook | null;
  slides: Slide[];
}

/** Фон блока переключения проектов и цвет его текста и линий ("" : по тону фона) */
export interface SwitcherLook {
  background: Background | null;
  color: string;
}

// ---------- Данные для показа (уже на выбранном языке) ----------

export interface ImageView {
  id: string;
  src: string;
  position?: string;
  w?: number;
  h?: number;
  title: string;
  caption: string;
  alt: string;
  credit: string;
  /** Клик открывает окно просмотра */
  viewer: boolean;
  /** Группа окна просмотра: картинки одной группы листаются вместе */
  group: string;
  /** Сила лупы; 0: лупы нет */
  lens: number;
  /** Приближение при наведении мышью (на телефоне — у картинки посередине экрана). Нет поля: включено */
  hoverZoom?: boolean;
  /** Кружок «развернуть» на картинке, которая открывается в окне. Нет поля: включён */
  expandIcon?: boolean;
}

/** Рисунок-декор слайда в виде для показа */
export interface DecorView {
  src: string;
  /** Самой картинки: CSS-переменные места и размера (--d-x/--d-y/--d-w, на телефоне --d-px/--d-py/--d-pw), --d-op, поворот */
  style: CSSProperties;
  /** Обёртки во весь слайд: z-index слоя и clip-path по краям слайда */
  boxStyle: CSSProperties;
  layer: "above" | "below";
  /** На телефоне: автоматически, своё место и размер или скрыт */
  phone: "auto" | "custom" | "hide";
  /** На телефоне поверх текста прозрачнее на эту долю (0 — не менять) */
  fade: number;
}

export interface BlockView {
  id: string;
  role: BlockRole;
  title: string;
  body: string;
}

export interface SlideView {
  id: string;
  layout: string;
  options: Record<string, string | number | boolean>;
  showTitles: boolean;
  showCaptions: boolean;
  images: ImageView[];
  blocks: BlockView[];
  /** CSS фона слайда (цвет, градиент, узор или картинка) */
  background?: CSSProperties;
  /** Тёмный фон: светлый текст; светлый: тёмный; null: как у страницы */
  tone: Tone;
  dividers: DividerView[];
  decor: DecorView | null;
  /** Свой цвет текста, ширина текста, отступы (projectPage/slideLook.ts) */
  look: SlideLookView;
  /** id анимации появления ("none": без неё) */
  anim: string;
  /** Второй клик по картинке с включённой лупой */
  lensSecondClick: "close" | "fullscreen";
}

export interface MenuItemView {
  id: string;
  label: string;
}

export interface ProjectPageView {
  projectId: string;
  slug: string;
  title: string;
  type: string;
  year: string;
  location: string;
  /** Язык, на котором показана страница (может отличаться от выбранного) */
  shownLang: Lang;
  slides: SlideView[];
  menu: MenuItemView[];
  background?: CSSProperties;
  tone: Tone;
  /** После окна просмотра прокрутить страницу к слайду последней просмотренной картинки */
  scrollToSlide: boolean;
  /** Картинка первого экрана: её подгружаем заранее */
  cover?: string;
  /** Блок переключения проектов: свой фон и цвета. null: как обычно */
  switcher: SwitcherView | null;
}

export interface SwitcherView {
  /** Фон и CSS-переменные цветов (--color-text-main, --pp-line, --pp-switch-ink) */
  style: CSSProperties;
  /** Есть свой фон: блок во всю ширину */
  filled: boolean;
}
