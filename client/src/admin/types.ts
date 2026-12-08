import type { Language } from "../data/translations";
import type { ContactKind } from "../utils/contacts";
import type { HeroIconName } from "../components/ui/HeroIcon";
import type { ProjectPage } from "../projectPage/types";

export type Lang = Language;
export const LANGS: Lang[] = ["pl", "en", "uk"];
export const LANG_NAMES: Record<Lang, string> = {
  pl: "Polski",
  en: "English",
  uk: "Українська",
};

/** Как миниатюры раскладываются в шторке проекта */
export type GalleryLayout = "aligned" | "even" | "fill";

export interface AdminImage {
  id: string;
  /** Адрес на сервере либо blob:-адрес файла, который ещё не загружен */
  url: string;
  /** Есть только у новых файлов: они загружаются на сервер при нажатии Save */
  file?: File;
  /** Точка фокуса в процентах (0..100) */
  x: number;
  y: number;
}

export interface ProjectText {
  title: string;
  type: string;
  location: string;
  alt: string;
}

/** Тексты главного экрана на одном языке */
export interface HeroText {
  /** Строка «Portfolio — 2025»: год на сайте подставляется автоматически */
  index: string;
  eyebrow: string;
  titleStart: string;
  titleEm: string;
  description: string;
  imageAlt: string;
}

/** Сколько блоков с иконками у каждого слайда (пустой блок на сайте не показывается) */
export const HERO_FEATURE_COUNT = 3;
/** Больше слайдов сервер не принимает */
export const HERO_MAX_SLIDES = 12;

/** Блок с иконкой под текстом слайда: подпись и короткое пояснение */
export interface HeroFeatureText {
  title: string;
  text: string;
}

/** Тексты одного слайда на одном языке */
export interface HeroSlideText {
  /** Маленькая метка над заголовком: направление работы */
  tag: string;
  /** Название проекта с картинки (надпись справа сверху) */
  project: string;
  title: string;
  description: string;
  /** Всегда HERO_FEATURE_COUNT блоков: i-й блок использует иконку icons[i] */
  features: HeroFeatureText[];
}

/** Слайд главного экрана: своя картинка и тексты на нужных языках */
export interface AdminHeroSlide {
  id: string;
  image: AdminImage | null;
  /** Иконки блоков, одни на все языки */
  icons: HeroIconName[];
  texts: Partial<Record<Lang, HeroSlideText>>;
  /** Проект, на страницу которого ведёт кнопка «Zobacz projekt». Нет поля: ищем проект по названию из слайда */
  projectId?: string;
}

export interface AdminHero {
  image: AdminImage | null;
  credit: string;
  texts: Partial<Record<Lang, HeroText>>;
  /** В старых версиях из истории этого поля нет: normalizeDocument превращает его в пустой список */
  slides: AdminHeroSlide[];
}

export interface AdminProject {
  id: string;
  hidden: boolean;
  year: string;
  credit: string;
  /** Главная картинка проекта: карточка (если нет своей картинки карточки), первый экран страницы, слайды главного экрана */
  image: AdminImage | null;
  /** Своя картинка карточки на главной. null или нет поля: карточка показывает главную картинку */
  cardImage?: AdminImage | null;
  gallery: AdminImage[];
  galleryLayout: GalleryLayout;
  /** Ключ есть, значит язык включён для проекта */
  texts: Partial<Record<Lang, ProjectText>>;
  /** Адрес страницы: /project/<slug>. Один на все языки. Нет поля: адрес берётся из названия */
  slug?: string;
  /** Прежние адреса: открываются и перенаправляют на текущий */
  previousSlugs?: string[];
  /** Страница проекта. null или нет поля: страницы нет, ссылок на неё нет */
  page?: ProjectPage | null;
}

/** none: просто текст; custom: своя ссылка; auto: mailto: / tel: из текста */
export type LinkMode = "none" | "custom" | "auto";

export interface AdminContactRow {
  id: string;
  kind: ContactKind;
  /** Подпись слева для типа "other" */
  customLabel: Partial<Record<Lang, string>>;
  /** Один текст на всех языках (хранится в texts.pl) */
  sameText: boolean;
  texts: Partial<Record<Lang, string>>;
  linkMode: LinkMode;
  url: string;
  inMenu: boolean;
  inFooter: boolean;
}

/** Шапка и верх меню контактов */
export interface AdminProfile {
  initials: string;
  avatar: AdminImage | null;
  names: Partial<Record<Lang, string>>;
  headerRole: Partial<Record<Lang, string>>;
  drawerLine: Partial<Record<Lang, string>>;
}

/** Блок «О мне» на одном языке */
export interface AboutText {
  quoteStart: string;
  quoteEm: string;
  bio: string;
}

/** email: ссылка на почту из меню контактов; custom: своя ссылка; none: кнопки нет */
export type AboutLinkMode = "email" | "custom" | "none";

export interface AdminAbout {
  texts: Partial<Record<Lang, AboutText>>;
  linkMode: AboutLinkMode;
  url: string;
}

/** Тексты футера на одном языке */
export interface FooterText {
  eyebrow: string;
  titleStart: string;
  titleEm: string;
}

/** Большая строка с почтой в футере: текст и, по желанию, ссылка */
export interface FooterMail {
  text: string;
  linkMode: LinkMode;
  url: string;
}

export interface AdminFooter {
  texts: Partial<Record<Lang, FooterText>>;
  mail: FooterMail;
}

/** Ссылка на сайт со старыми проектами (внизу секции проектов) */
export interface AdminOldProjects {
  /** Один текст на всех языках (хранится в texts.pl) */
  sameText: boolean;
  texts: Partial<Record<Lang, string>>;
  /** Пустой адрес: ссылка на сайте скрыта */
  url: string;
}

export type CvKind = "education" | "job";

export interface CvText {
  role: string;
  place: string;
}

/** Строка в образовании или опыте работы */
export interface AdminCvEntry {
  id: string;
  kind: CvKind;
  startYear: string;
  endYear: string;
  /** «по настоящее время»: слово подставляется на нужном языке само */
  present: boolean;
  texts: Partial<Record<Lang, CvText>>;
}

/** Название сайта (вкладка браузера) и значок рядом с ним */
export interface AdminSite {
  title: string;
  favicon: AdminImage | null;
}

export interface AdminDocument {
  site: AdminSite;
  footer: AdminFooter;
  about: AdminAbout | null;
  cv: AdminCvEntry[];
  hero: AdminHero | null;
  profile: AdminProfile;
  contacts: AdminContactRow[];
  projects: AdminProject[];
  oldProjects: AdminOldProjects;
}
