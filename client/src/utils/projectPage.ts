import type { Project } from "../types/project";

/** Публичный адрес страницы проекта */
export const projectPath = (slug: string) => `/project/${encodeURIComponent(slug)}`;

/** Страница проекта внутри админки (редактор слайдов) */
export const adminProjectPath = (slug: string) => `/admin/project/${encodeURIComponent(slug)}`;

/** Адрес внутри админки: переходы без анимаций, черновик остаётся */
export const isAdminPath = (href: string) => href === "/admin" || href.startsWith("/admin/");

/**
 * Адрес страницы проекта для ссылок на главной (картинка проекта, карусель шторки).
 * null: у проекта нет страницы, и ссылок на неё нет.
 */
export function projectPagePath(project: Pick<Project, "slug" | "hasPage">): string | null {
  return project.hasPage && project.slug ? projectPath(project.slug) : null;
}
