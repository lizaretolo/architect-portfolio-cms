import type { SiteInfo } from "../api/portfolio";

/** Название сайта во вкладке браузера и значок рядом с ним */
export function applySite(site: SiteInfo) {
  if (site.title) document.title = site.title;

  if (site.faviconUrl) {
    let link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    link.removeAttribute("type"); // тип мог остаться от старого значка
    link.href = site.faviconUrl;
  }
}
