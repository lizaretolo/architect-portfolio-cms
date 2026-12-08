import { useEffect, useMemo, useState, type DragEvent, type MouseEvent } from "react";
import "./styles/globals.css";

// Данные, типы и хуки
import { type Language } from "./data/translations";
import { usePortfolio } from "./hooks/usePortfolio";
import { useLanguage } from "./hooks/useLanguage";
import { useProjectDrawerLayout } from "./hooks/useProjectDrawerLayout";
import { useAnalyticsTracker } from "./hooks/useAnalyticsTracker";

// Компоненты разметки
import { Header } from "./components/layout/Header";
import { ContactDrawer } from "./components/layout/ContactDrawer";
import { Footer } from "./components/layout/Footer";

// Секции страницы
import { Hero } from "./components/sections/Hero";
import { ProjectsSection } from "./components/sections/Projects/ProjectsSection";
import { About } from "./components/sections/About";
import { Experience } from "./components/sections/Experience";
import { useAdminSlots } from "./admin/slots";
import { applySite } from "./utils/site";
import { useLoaderDone } from "./site/loader";
import { StatusPage, errorKind } from "./components/status/StatusPage";

// Сколько проектов открыто сразу и на сколько больше открывает кнопка «View more»
const PROJECTS_PAGE = 4;

export default function App() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // Язык общий для главной и страниц проектов (переходы между ними его не сбрасывают)
  const { lang: currentLang, setLang: setCurrentLang } = useLanguage();
  const [visibleCount, setVisibleCount] = useState(PROJECTS_PAGE);

  // Данные с бэкенда. При смене языка запрос уходит заново.
  const { data, error, retry, retrying } = usePortfolio(currentLang);
  const slots = useAdminSlots();
  // Лист загрузки (index.html) уходит, когда данные пришли и картинка главного экрана готова, или когда показана ошибка
  useLoaderDone(!!data || !!error);
  // Аналитика посещаемости; в режиме администратора (slots) не считаем свои правки сайта
  useAnalyticsTracker({ enabled: !slots });
  const allProjects = slots?.projectsFor ? slots.projectsFor(currentLang) : data?.projects;
  // На публичном сайте проекты открываются по 4 кнопкой «View more».
  // В админке видны все: проекты там двигают стрелками и добавляют, они не должны прятаться за кнопкой
  const paged = !slots;
  const projects = useMemo(
    () => (paged && allProjects ? allProjects.slice(0, visibleCount) : allProjects),
    [paged, allProjects, visibleCount]
  );
  const hasLoadMore = paged && !!allProjects && allProjects.length > visibleCount;
  const hero = slots?.heroFor ? slots.heroFor(currentLang) : data?.hero;
  const profile = slots?.profileFor ? slots.profileFor(currentLang) : data?.profile;
  const contactRows = slots?.contactRowsFor ? slots.contactRowsFor(currentLang) : data?.contact?.rows;
  const about = slots?.aboutFor ? slots.aboutFor(currentLang) : data?.about;
  const cv = slots?.cvFor ? slots.cvFor(currentLang) : data?.cv;
  const aboutEmail = contactRows?.find((r) => r.kind === "email" && r.url)?.url;
  // ссылка кнопки в «О мне»: если не задана, ведёт на почту; пустая строка скрывает кнопку
  const aboutLink = about?.link === undefined ? aboutEmail : about.link || undefined;
  const footer = slots?.footerFor ? slots.footerFor(currentLang) : data?.footer;
  const oldProjects = slots?.oldProjectsFor ? slots.oldProjectsFor(currentLang) : data?.oldProjects;
  // Под сеткой проектов есть блок со ссылкой (в админке он есть всегда: там кнопка Edit link):
  // от него зависит высота шторки последней карточки
  const hasMoreBlock = !!oldProjects && (!!slots || (!!oldProjects.url && !!oldProjects.text));

  // Язык страницы для браузера и для стилей (шрифты украинской версии)
  useEffect(() => {
    document.documentElement.lang = currentLang;
  }, [currentLang]);

  // Название сайта и значок во вкладке (в админке их ведёт сам редактор)
  const site = data?.site;
  useEffect(() => {
    if (!slots && site) applySite(site);
  }, [slots, site]);
  // Хук запускается, когда данные уже пришли и секции появились на странице
  useProjectDrawerLayout(data ? projects : undefined, `${hasMoreBlock}-${hasLoadMore}`);

  // Закрытие выдвижного меню по нажатию Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isMenuOpen) {
        setIsMenuOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMenuOpen]);

  useEffect(() => {
    const handleAnchorClick = (e: globalThis.MouseEvent) => {
      // Не мешаем открытию в новой вкладке (Ctrl/Cmd/Shift + клик, средняя кнопка)
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const link = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
      if (!link) return;

      e.preventDefault(); // отменяем переход по хэшу, значит, история не пополняется

      const id = decodeURIComponent(link.getAttribute("href")!.slice(1));

      if (!id || id === "top") {
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

  document.addEventListener("click", handleAnchorClick);
  return () => document.removeEventListener("click", handleAnchorClick);
}, []);

  return (
    <main
      onDragStart={(e: DragEvent) => e.preventDefault()}
      onContextMenu={(e: MouseEvent) => {
        const target = e.target as HTMLElement | null;
        if (target && target.tagName === "IMG") {
          e.preventDefault();
        }
      }}
    >
      <Header
        isMenuOpen={isMenuOpen}
        onToggleMenu={() => setIsMenuOpen((prev) => !prev)}
        onCloseMenu={() => setIsMenuOpen(false)}
        currentLang={currentLang}
        onSelectLang={(lang: Language) => setCurrentLang(lang)}
        profile={profile}
        bare={!slots && !!error && !data}
      />

      {error && !data && <StatusPage kind={errorKind()} lang={currentLang} onRetry={retry} retrying={retrying} />}

      {data && (
        <>
          {hero && <Hero hero={hero} lang={currentLang} />}
          <ProjectsSection
            projects={projects ?? []}
            lang={currentLang}
            oldProjects={oldProjects}
            hasMore={hasLoadMore}
            onLoadMore={() => setVisibleCount((c) => c + PROJECTS_PAGE)}
          />
          {about && <About about={about} lang={currentLang} link={aboutLink} />}
          <Experience cv={cv ?? data.cv} lang={currentLang} />
          <Footer lang={currentLang} footer={footer ?? null} rows={contactRows ?? []} name={profile?.name ?? ""} />
        </>
      )}

      {data && (
        <ContactDrawer
          isOpen={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
          lang={currentLang}
          profile={profile ?? null}
          rows={contactRows ?? []}
        />
      )}
      {slots?.bar}
    </main>
  );
}
