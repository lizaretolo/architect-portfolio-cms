// Данные только для режима администратора (на публичном сайте не приходят)
export interface ProjectAdminMeta {
  languages: string[];     // на каких языках проект переведён
  shownLang: string;       // язык, который показывается сейчас
  requestedLang: string;   // язык, который выбран в шапке
}

export interface Project {
  id?: string;
  number: string;
  title: string;
  type: string;
  year: string;
  location: string;
  image: string;
  alt: string;
  credit: string;
  subImages: string[];

  // Точка фокуса картинок, например "35% 60%" (CSS object-position)
  imagePosition?: string;
  subImagePositions?: string[];

  /** Языки, на которые переведён проект (показываются под названием) */
  languages?: string[];

  /** Раскладка миниатюр в шторке: aligned | even | fill */
  galleryLayout?: "aligned" | "even" | "fill";

  hidden?: boolean;

  /** Адрес страницы проекта (/project/<slug>) и есть ли она вообще */
  slug?: string;
  hasPage?: boolean;

  admin?: ProjectAdminMeta;
}
