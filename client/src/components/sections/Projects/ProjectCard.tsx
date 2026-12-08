import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { imgProps, preloadImage, SIZES } from "../../../utils/images";
import type { Project } from "../../../types/project";
import { Arrow } from "../../ui/Arrow";
import { useAdminSlots } from "../../../admin/slots";
import { langLabel } from "../../../data/translations";
import { adminProjectPath, projectPagePath } from "../../../utils/projectPage";
import { goToProject, navigateTo, peekRestoredViewer } from "../../../utils/navigation";
import { SiteLink } from "../../ui/SiteLink";
import { ProjectLightbox, type LightboxImage } from "./ProjectLightbox";

interface ProjectCardProps {
  project: Project;
  index: number;
  isLast: boolean;
}

export function ProjectCard({ project, index, isLast }: ProjectCardProps) {
  const slots = useAdminSlots();

  // Индекс картинки, на которой открыта карусель; null, пока она закрыта
  // Вернулись кнопкой «назад» с проекта, который открыли из карусели: карусель открывается сразу на той же картинке
  const [viewerIndex, setViewerIndex] = useState<number | null>(() => {
    if (slots) return null;
    const path = projectPagePath(project);
    return path ? peekRestoredViewer(path) : null;
  });
  const [restored, setRestored] = useState(viewerIndex !== null);
  // Миниатюры из шторки, которые уже скачаны: в окне они видны, пока грузятся большие копии
  const [thumbs, setThumbs] = useState<string[]>([]);
  const cardRef = useRef<HTMLElement>(null);
  // Шторка есть только на широком экране (>800px): на телефоне её миниатюры не качаем
  const [wideScreen] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 801px)").matches);
  const closeViewer = useCallback(() => {
    setViewerIndex(null);
    setRestored(false);
  }, []);

  const openViewer = useCallback((i: number) => {
    const imgs = cardRef.current?.querySelectorAll<HTMLImageElement>(".drawer-item img") ?? [];
    setThumbs(Array.from(imgs, (im) => (im.complete && im.naturalWidth > 0 ? im.currentSrc : "")));
    setViewerIndex(i);
  }, []);

  // Шторка: миниатюры (маленькие, по 20–40 КБ) на широком экране скачиваются сразу при открытии страницы
  // (loading="eager", см. разметку ниже).
  // Картинка карточки на компьютере заранее распаковывается после загрузки страницы (в свободное время): при переходе
  // по меню прокрутка проезжает мимо неё, и браузеру не нужно распаковывать её на ходу (раньше в первый раз подвисало)
  useEffect(() => {
    const img = cardRef.current?.querySelector<HTMLImageElement>(".project-image img");
    if (!img || !wideScreen) return;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      const decode = () => void img.decode?.().catch(() => undefined);
      if (img.complete) decode();
      else img.addEventListener("load", decode, { once: true });
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const later = () => (w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 2000 }) : window.setTimeout(run, 500));
    if (document.readyState === "complete") later();
    else window.addEventListener("load", later, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener("load", later);
    };
  }, [project.image, wideScreen]);

  // Миниатюры шторки только скачиваются сразу (loading="eager" в разметке), заранее НЕ распаковываются:
  // по сравнительному замеру ранняя распаковка (decode) делала первое открытие шторки медленнее (~250–310 мс против ~190–260)

  // Курсор на карточке (шторка открылась): большие копии для окна картинок качаются заранее — к клику они готовы.
  // С задержкой 250 мс: если начинать в тот же момент, это мешало первому кадру открытия шторки (замер)
  const viewerPreloaded = useRef(false);
  const preloadViewer = useCallback(() => {
    if (viewerPreloaded.current || slots) return;
    viewerPreloaded.current = true;
    (project.subImages ?? []).forEach((src) => preloadImage(src, SIZES.viewer));
  }, [project.subImages, slots]);

  // На компьютере эти копии качаются и без наведения: через 1,5 с после загрузки страницы, в свободное время.
  // Тогда окно картинок открывается сразу с картинкой (раньше окно показывало тот же файл, что и шторка, и он уже
  // был скачан; теперь у окна своя, более крупная копия, и без заблаговременной загрузки были тёмные квадраты)
  useEffect(() => {
    if (!wideScreen || !project.subImages?.length) return;
    let timer = 0;
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const start = () => {
      timer = window.setTimeout(() => (w.requestIdleCallback ? w.requestIdleCallback(preloadViewer, { timeout: 3000 }) : preloadViewer()), 1500);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("load", start);
    };
  }, [wideScreen, project.subImages, preloadViewer]);

  // В карусели только картинки этого проекта (те же, что в шторке)
  const viewerImages = useMemo<LightboxImage[]>(
    () =>
      (project.subImages ?? []).map((src, i) => ({
        src,
        alt: `${project.title} widok ${i + 1}`,
        position: project.subImagePositions?.[i],
        thumb: thumbs[i] || undefined,
      })),
    [project.subImages, project.subImagePositions, project.title, thumbs]
  );

  // Адрес страницы проекта. Нет страницы: null.
  // В админке ссылка ведёт на редактор страницы внутри /admin (черновик сохраняется), даже если страницы ещё нет:
  // там её можно создать
  const pagePath = slots ? (project.slug ? adminProjectPath(project.slug) : null) : projectPagePath(project);

  // Клик по центральной картинке карусели ведёт на страницу проекта: картинка вырастает в первый экран
  const openProjectPage = useCallback(() => {
    if (!pagePath) return;
    if (slots) {
      navigateTo(pagePath);
      return;
    }
    const centre = document.querySelector<HTMLElement>(".cf-slide.is-active img");
    goToProject(pagePath, centre);
  }, [pagePath, slots]);

  const projectImage = (
    <div className="project-image">
      <img
        {...imgProps(project.image, SIZES.card)}
        alt={project.alt}
        decoding="async"
        style={project.imagePosition ? { objectPosition: project.imagePosition } : undefined}
      />
      {/* Стрелка только у проектов со страницей: без страницы переходить некуда */}
      {project.hasPage && (
        <span className="project-arrow">
          <Arrow />
        </span>
      )}
      {project.credit && <small>{project.credit}</small>}
    </div>
  );

  // Шторка выезжает вбок только у последней карточки, если она не единственная
  const opensSideways = isLast && index > 0;

  return (
    <article
      ref={cardRef}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") window.setTimeout(preloadViewer, 250);
      }}
      className={`project-card project-${index + 1} ${project.hidden ? "is-hidden-project" : ""}`}
      data-last={opensSideways ? "true" : undefined}
      data-gallery-layout={project.galleryLayout ?? "aligned"}
      data-project-id={String(project.id ?? project.number)} // для аналитики: время просмотра карточки
    >
      <div className="project-card-inner">
        <div className="project-media-wrap">
          {pagePath ? (
            <SiteLink href={pagePath} aria-label={`Zobacz projekt ${project.title}`}>
              {projectImage}
            </SiteLink>
          ) : (
            <a href={`#${project.number}`} aria-label={`Zobacz projekt ${project.title}`}>
              {projectImage}
            </a>
          )}

          {project.subImages && project.subImages.length > 0 && (
            <div className="project-gallery-drawer">
              <div className="drawer-inner">
                <div className="drawer-grid">
                  {project.subImages.map((imgUrl: string, i: number) => (
                    <div
                      className="drawer-item"
                      key={`${imgUrl}-${i}`}
                      role="button"
                      tabIndex={0}
                      aria-label={`${project.title} widok ${i + 1}`}
                      onClick={() => openViewer(i)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openViewer(i);
                        }
                      }}
                    >
                      <img
                        {...imgProps(imgUrl, SIZES.thumb)}
                        alt={`${project.title} widok ${i + 1}`}
                        // Без fetchPriority="low" и decoding="async": с ними шторка открывалась раньше картинок,
                        // и миниатюры «прогружались» на глазах около секунды
                        loading={wideScreen ? "eager" : "lazy"}
                        style={
                          project.subImagePositions?.[i]
                            ? { objectPosition: project.subImagePositions[i] }
                            : undefined
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="project-meta">
          <span>{project.number}</span>
          <div>
            <h3>{project.title}</h3>
            <p>{project.type}</p>
            {project.languages && project.languages.length > 0 && (
              <p className="project-langs" aria-label="Available languages">
                {project.languages.map(langLabel).join(" · ")}
              </p>
            )}
          </div>
          <div className="project-place">
            <p>{project.location}</p>
            <p>{project.year}</p>
          </div>
        </div>
      </div>

      {slots?.projectControls?.(project)}

      {viewerIndex !== null && (
        <ProjectLightbox
          images={viewerImages}
          startIndex={viewerIndex}
          title={project.title}
          onClose={closeViewer}
          onOpenProject={pagePath && project.hasPage ? openProjectPage : undefined}
          prefetchHref={project.hasPage ? (pagePath ?? undefined) : undefined}
          restored={restored}
        />
      )}
    </article>
  );
}
