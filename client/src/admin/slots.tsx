import { createContext, useContext, type ReactNode } from "react";
import type { Language } from "../data/translations";
import type { About, ContactRow, Cv, CvEntry, FooterData, Hero, OldProjects, Profile } from "../api/portfolio";
import type { Project } from "../types/project";
import type { FoundProject } from "../projectPage/resolve";
import type { AdminProject } from "./types";

/** Страница проекта внутри админки (/admin/project/<адрес>) */
export interface AdminPageSlots {
  /** Проекты из черновика (в том числе скрытые и без страницы) */
  projects: AdminProject[];
  /** Проект по адресу, даже без страницы: её можно создать */
  find: (slug: string) => FoundProject | null;
  /** Адрес страницы проекта внутри админки */
  pathFor: (slug: string) => string;
  homeHref: string;
  /** Панель над страницей: настройки, предпросмотр, добавить слайд */
  pageTop: (project: AdminProject, slug: string) => ReactNode;
  /** Кнопки на слайде */
  slideControls: (project: AdminProject, slideId: string, index: number) => ReactNode;
  /** После последнего слайда: «+ Add slide» */
  pageEnd: (project: AdminProject) => ReactNode;
  /** У проекта ещё нет страницы */
  noPage: (project: AdminProject) => ReactNode;
}

/**
 * "Розетки", в которые режим администратора подставляет свои элементы.
 * На публичном сайте контекст пустой (null), поэтому этот файл ничего не весит.
 */
export interface AdminSlots {
  footerFor?: (lang: Language) => FooterData | null;
  footerControls?: (footer: FooterData) => ReactNode;
  aboutFor?: (lang: Language) => About | null;
  aboutControls?: (about: About) => ReactNode;
  cvFor?: (lang: Language) => Cv;
  cvEntryControls?: (entry: CvEntry) => ReactNode;
  cvAddControls?: (kind: "education" | "job") => ReactNode;
  profileFor?: (lang: Language) => Profile | null;
  contactRowsFor?: (lang: Language) => ContactRow[];
  headerControls?: ReactNode;
  drawerControls?: ReactNode;
  heroFor?: (lang: Language) => Hero | null;
  heroControls?: (hero: Hero) => ReactNode;
  projectsFor?: (lang: Language) => Project[];
  projectControls?: (project: Project) => ReactNode;
  projectsHeader?: ReactNode;
  oldProjectsFor?: (lang: Language) => OldProjects;
  oldProjectsControls?: (oldProjects: OldProjects) => ReactNode;
  bar?: ReactNode;
  projectPage?: AdminPageSlots;
}

export const AdminSlotsContext = createContext<AdminSlots | null>(null);

export function useAdminSlots(): AdminSlots | null {
  return useContext(AdminSlotsContext);
}
