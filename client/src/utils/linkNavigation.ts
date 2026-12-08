import { goSmooth, goToAnchor, goToProject, isInternalPath, navigateTo } from "./navigation";
import { isAdminPath } from "./projectPage";
import { prefetchProject } from "./prefetch";

const PROJECT_PREFIX = "/project/";

/**
 * Переходы по ссылкам SiteLink (a[data-href]).
 * Вызывается один раз при старте приложения, дальше работает через делегирование событий.
 */
export function initLinkNavigation() {
  const open = (el: HTMLElement, newTab: boolean) => {
    const href = el.dataset.href;
    if (!href) return;

    if (href.startsWith("#")) {
      // Якорная ссылка: плавная прокрутка, адрес меняется, «назад» возвращает на прежнее место
      goToAnchor(href === "#" ? "#top" : href);
      return;
    }

    if (newTab || el.dataset.target === "_blank") {
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }

    // Внутренние адреса сайта открываются без перезагрузки (язык и данные сохраняются)
    if (isInternalPath(href)) {
      // Внутри админки (/admin ↔ /admin/project/…) переходим сразу, без анимаций «полёта»
      if (isAdminPath(href)) navigateTo(href);
      else if (href.startsWith(PROJECT_PREFIX)) goToProject(href, el.querySelector("img") ?? el.closest(".hero-slide")?.querySelector("img"), el.dataset.dir);
      else goSmooth(href);
      return;
    }

    // mailto:, tel: и внешние адреса
    window.location.assign(href);
  };

  const findLink = (target: EventTarget | null) =>
    (target instanceof Element ? target.closest<HTMLElement>("a[data-href]") : null);

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0) return;
    const link = findLink(e.target);
    if (!link) return;
    e.preventDefault();
    open(link, e.ctrlKey || e.metaKey || e.shiftKey);
  });

  // Средняя кнопка мыши открывает ссылку в новой вкладке, как у обычных ссылок
  document.addEventListener("auxclick", (e) => {
    if (e.button !== 1) return;
    const link = findLink(e.target);
    if (!link) return;
    e.preventDefault();
    open(link, true);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.defaultPrevented) return;
    const link = findLink(e.target);
    if (!link) return;
    e.preventDefault();
    open(link, false);
  });

  // Страница проекта подгружается, пока курсор над ссылкой на неё (или над элементом с data-prefetch)
  const warm = (e: Event) => {
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-prefetch], a[data-href]") : null;
    const href = el?.dataset.prefetch ?? el?.dataset.href;
    if (href && href.startsWith(PROJECT_PREFIX)) prefetchProject(href);
  };
  document.addEventListener("pointerover", warm, { passive: true });
  document.addEventListener("focusin", warm);
}
