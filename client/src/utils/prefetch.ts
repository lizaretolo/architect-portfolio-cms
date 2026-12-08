import { findProject, coverOf } from "../projectPage/resolve";
import { getCachedSite } from "../hooks/useSiteDocument";
import { loadProjectPage } from "./navigation";
import { preloadImage, SIZES } from "./images";

/**
 * Подгрузка страницы проекта, пока посетитель только навёл курсор (или коснулся):
 * к моменту клика код страницы и её первая картинка уже загружены, переход получается мгновенным.
 */
const done = new Set<string>();

export function prefetchProject(href: string) {
  if (done.has(href)) return;
  done.add(href);

  void loadProjectPage();

  const slug = decodeURIComponent(href.replace(/^\/project\//, "").split(/[?#]/)[0]);
  const doc = getCachedSite();
  const found = doc ? findProject(doc.projects, slug) : null;
  const cover = found ? coverOf(found.project) : undefined;
  // та же копия, что выберет картинка первого экрана (одинаковые srcset и sizes)
  if (cover) preloadImage(cover, SIZES.cover);
}
