import type { ReactNode } from "react";

/** Все иконки, которые можно выбрать для блока слайда (админка и проверка на сервере используют тот же список) */
export const HERO_ICON_NAMES = [
  "sun",
  "cube",
  "eye",
  "leaf",
  "ruler",
  "layers",
  "home",
  "building",
  "compass",
  "pencil",
  "lightbulb",
  "key",
  "window",
  "stairs",
  "tree",
] as const;

export type HeroIconName = (typeof HERO_ICON_NAMES)[number];

/** Названия для подсказок в админке */
export const HERO_ICON_LABELS: Record<HeroIconName, string> = {
  sun: "Sun",
  cube: "Cube",
  eye: "Eye",
  leaf: "Leaf",
  ruler: "Ruler",
  layers: "Layers",
  home: "House",
  building: "Building",
  compass: "Compass",
  pencil: "Pencil",
  lightbulb: "Idea",
  key: "Key",
  window: "Window",
  stairs: "Stairs",
  tree: "Tree",
};

/** Рисунок каждой иконки на сетке 32×32 */
const SHAPES: Record<HeroIconName, ReactNode> = {
  sun: (
    <>
      <circle cx="16" cy="16" r="5" />
      <path d="M16 4v3M16 25v3M4 16h3M25 16h3M7.5 7.5l2.1 2.1M22.4 22.4l2.1 2.1M24.5 7.5l-2.1 2.1M9.6 22.4l-2.1 2.1" />
    </>
  ),
  cube: (
    <>
      <path d="M16 4l11 6v12l-11 6-11-6V10l11-6z" />
      <path d="M5 10l11 6 11-6M16 16v12" />
    </>
  ),
  eye: (
    <>
      <path d="M3 16s5-8 13-8 13 8 13 8-5 8-13 8S3 16 3 16z" />
      <circle cx="16" cy="16" r="3.6" />
    </>
  ),
  leaf: (
    <>
      <path d="M26 6C12 6 6 12 6 20c0 2 .6 3.6 1.4 5C9 26 11 26 12 26c8 0 14-6 14-20z" />
      <path d="M6 28c2-7 6-11 12-14" />
    </>
  ),
  ruler: (
    <>
      <path d="M4 22L22 4l6 6L10 28 4 22z" />
      <path d="M9 17l3 3M13 13l2 2M17 9l3 3" />
    </>
  ),
  layers: (
    <>
      <path d="M16 5l12 6-12 6L4 11l12-6z" />
      <path d="M4 17l12 6 12-6M4 22l12 6 12-6" />
    </>
  ),
  home: (
    <>
      <path d="M4 15L16 5l12 10" />
      <path d="M7 13v15h18V13" />
      <path d="M13 28v-8h6v8" />
    </>
  ),
  building: (
    <>
      <path d="M7 28V5h13v23" />
      <path d="M20 12h5v16" />
      <path d="M3 28h26" />
      <path d="M11 10h5M11 15h5M11 20h5" />
    </>
  ),
  compass: (
    <>
      <circle cx="16" cy="6.5" r="2.5" />
      <path d="M14.8 8.8L8 28M17.2 8.8L24 28" />
      <path d="M11.5 19h9" />
    </>
  ),
  pencil: (
    <>
      <path d="M5 27l1.6-6.4L21.5 5.7a2.8 2.8 0 014 4L10.6 24.6 5 27z" />
      <path d="M18.5 8.7l4.8 4.8" />
    </>
  ),
  lightbulb: (
    <>
      <path d="M12 22v-2.5C9 17.5 7.5 15 7.5 12a8.5 8.5 0 0117 0c0 3-1.5 5.5-4.5 7.5V22H12z" />
      <path d="M12.5 26h7M14 29h4" />
    </>
  ),
  key: (
    <>
      <circle cx="11" cy="21" r="5" />
      <path d="M14.6 17.4L27 5M22 10l3.5 3.5M18.5 13.5L21 16" />
    </>
  ),
  window: (
    <>
      <path d="M6 5h20v22H6z" />
      <path d="M16 5v22M6 16h20" />
    </>
  ),
  stairs: (
    <>
      <path d="M4 28v-6h7v-6h7v-6h7V4" />
      <path d="M4 28h24" />
    </>
  ),
  tree: (
    <>
      <circle cx="16" cy="12" r="8" />
      <path d="M16 20v8M11.5 28h9" />
    </>
  ),
};

/** Тонкие линейные иконки в стиле сайта. Цвет берут из currentColor */
export function HeroIcon({ name }: { name: HeroIconName }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {SHAPES[name]}
    </svg>
  );
}
