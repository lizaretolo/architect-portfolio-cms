import { useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import "../styles/project-page.css";

import type { Language } from "../data/translations";
import { useLanguage } from "../hooks/useLanguage";
import { usePortfolio } from "../hooks/usePortfolio";
import { useAnalyticsTracker } from "../hooks/useAnalyticsTracker";
import { Header } from "../components/layout/Header";
import { ContactDrawer } from "../components/layout/ContactDrawer";
import { Footer } from "../components/layout/Footer";
import { StatusPage, errorKind } from "../components/status/StatusPage";
import { applySite } from "../utils/site";
import { useLoaderDone } from "../site/loader";
import { notifyRouteCommitted } from "../utils/navigation";
import { preloadImage, SIZES } from "../utils/images";
import { projectPath } from "../utils/projectPage";
import { useAdminSlots } from "../admin/slots";
import { assignSlugs, findProject, neighbours, projectTitle, resolvePage } from "../projectPage/resolve";
import { PageSlide } from "../projectPage/PageSlide";
import { ProjectSwitcher } from "../projectPage/ProjectSwitcher";
import { useCenterZoom } from "../projectPage/useCenterZoom";
import { useReveal } from "../projectPage/useReveal";
import { useZoom } from "../projectPage/useZoom";
function decodeSlug(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Публичная страница проекта: /project/<адрес>.
 * Тот же header и футер, что на главной, но меню из слайдов, которые админ отметил для меню.
 */
export default function ProjectPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const { lang, setLang } = useLanguage();
  const { data, doc, error, retry, retrying } = usePortfolio(lang);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // В админке (/admin/project/<адрес>) страница строится из черновика и получает кнопки редактирования
  const slots = useAdminSlots();
  const admin = slots?.projectPage;
  const pathFor = admin?.pathFor ?? projectPath;

  // В админке свои правки сайта не считаем
  useAnalyticsTracker({ enabled: !slots });

  const projects = admin ? admin.projects : doc?.projects;
  const found = useMemo(() => {
    if (!projects) return null;
    return admin ? admin.find(decodeSlug(slug)) : findProject(projects, decodeSlug(slug));
  }, [admin, projects, slug]);

  // Открыли по старому адресу: переходим на текущий
  useEffect(() => {
    if (found?.outdated) navigate(pathFor(found.slug), { replace: true });
  }, [found, navigate, pathFor]);

  const view = useMemo(() => (found ? resolvePage(found.project, found.slug, lang) : null), [found, lang]);

  const around = useMemo(() => {
    if (!projects || !found) return null;
    const n = neighbours(projects, found.project.id, !!admin);
    if (!n) return null;
    const slugs = assignSlugs(projects);
    return {
      prev: { title: projectTitle(n.prev, lang), href: pathFor(slugs.get(n.prev.id) ?? "") },
      next: { title: projectTitle(n.next, lang), href: pathFor(slugs.get(n.next.id) ?? "") },
    };
  }, [projects, found, lang, admin, pathFor]);

  const site = data?.site;
  // В админке шапка, контакты и футер берутся из черновика, как на главной админки
  const profile = (slots?.profileFor ? slots.profileFor(lang) : data?.profile) ?? null;
  const contactRows = slots?.contactRowsFor ? slots.contactRowsFor(lang) : (data?.contact?.rows ?? []);
  const footer = (slots?.footerFor ? slots.footerFor(lang) : data?.footer) ?? null;

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Название сайта и значок (в админке их ведёт сам редактор)
  useEffect(() => {
    if (!slots && site) applySite(site);
  }, [slots, site]);

  useEffect(() => {
    if (!slots && site && view?.title) document.title = site.title ? `${view.title} — ${site.title}` : view.title;
  }, [slots, site, view?.title]);

  // Адрес со ссылкой на слайд (#слайд): после загрузки страницы прокручиваем к нему один раз
  const projectId = view?.projectId;
  useEffect(() => {
    if (!projectId || !hash) return;
    const id = decodeSlug(hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView({ block: "start" });
    // только при открытии страницы проекта, а не при каждой смене хэша (её меняет меню)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isMenuOpen) setIsMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isMenuOpen]);

  // Первый экран готов, когда его картинка загружена: только тогда анимация перехода «снимает» новую страницу
  const coverSrc = view?.cover;
  const ready = !!view || (!!projects && !view);
  useEffect(() => {
    if (!ready) return;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      notifyRouteCommitted();
    };
    const timer = window.setTimeout(finish, 1800);
    if (!coverSrc) {
      finish();
    } else {
      // та же копия, что выберет картинка первого экрана (одинаковые srcset и sizes)
      const img = preloadImage(coverSrc, SIZES.cover);
      (img.decode ? img.decode() : Promise.resolve()).then(finish, finish);
    }
    return () => window.clearTimeout(timer);
  }, [ready, coverSrc, projectId]);
  // Лист загрузки (при открытии сайта сразу с этого адреса) уходит, когда первый экран готов или показана ошибка
  useLoaderDone(ready || (!!error && !projects));

  const navItems = useMemo(() => view?.menu.map((m) => ({ label: m.label, href: `#${m.id}` })) ?? [], [view]);
  const hasCover = !!view?.slides.some((s) => s.layout === "cover");
  // Фон страницы (цвет, градиент, узор, картинка) и тон текста по нему
  const pageStyle = view?.background;
  const pageRef = useRef<HTMLElement>(null);
  useReveal(pageRef, view ? `${view.projectId}|${view.shownLang}` : undefined);
  // Телефон: картинка посередине экрана чуть приближается (вместо «залипшего» приближения после касания)
  useCenterZoom(pageRef, view ? `${view.projectId}|${view.shownLang}` : undefined);
  const viewer = useZoom(pageRef, view, lang);

  return (
    <main
      onDragStart={(e: DragEvent) => e.preventDefault()}
      onContextMenu={(e: MouseEvent) => {
        const target = e.target as HTMLElement | null;
        if (target && target.tagName === "IMG") e.preventDefault();
      }}
    >
      <Header
        isMenuOpen={isMenuOpen}
        onToggleMenu={() => setIsMenuOpen((prev) => !prev)}
        onCloseMenu={() => setIsMenuOpen(false)}
        currentLang={lang}
        onSelectLang={(l: Language) => setLang(l)}
        profile={profile}
        navItems={navItems}
        brandHref={admin?.homeHref ?? "/"}
        bare={!admin && !!error && !projects}
      />

      {error && !projects && <StatusPage kind={errorKind()} lang={lang} onRetry={retry} retrying={retrying} />}

      {admin && found && !view && admin.noPage(found.project)}

      {projects && !view && !(admin && found) && (
        <StatusPage
          kind="noproject"
          lang={lang}
          homeHref={admin?.homeHref ?? "/"}
          projects={admin ? undefined : data?.projects}
        />
      )}

      {view && found && (
        <>
          {admin?.pageTop(found.project, found.slug)}
          <article
            ref={pageRef}
            className={`pp-page${view.tone ? ` pp-tone-${view.tone}` : ""}`}
            data-project-id={found.project.id}
            style={pageStyle}
          >
            {!hasCover && <h1 className="pp-sr-only">{view.title}</h1>}
            {view.slides.map((slide, i) => (
              <PageSlide
                key={slide.id}
                slide={slide}
                page={view}
                index={i}
                controls={admin?.slideControls(found.project, slide.id, i)}
              />
            ))}
          </article>
          {admin?.pageEnd(found.project)}
          {around && <ProjectSwitcher prev={around.prev} next={around.next} lang={lang} look={view.switcher} />}
        </>
      )}

      {data && <Footer lang={lang} footer={footer} rows={contactRows} name={profile?.name ?? ""} />}

      {data && (
        <ContactDrawer
          isOpen={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
          lang={lang}
          profile={profile}
          rows={contactRows}
          navItems={navItems}
        />
      )}
      {viewer}
      {slots?.bar}
    </main>
  );
}
