import { useEffect, useState } from "react";
import { langLabel } from "../data/translations";
import { SiteLink } from "../components/ui/SiteLink";
import { getLayout } from "../projectPage/layouts/registry";
import { assignSlugs, hasPage, pageLanguages, projectTitle } from "../projectPage/resolve";
import type { Project } from "../types/project";
import { adminProjectPath, projectPath } from "../utils/projectPage";
import { navigateTo } from "../utils/navigation";
import { useAdmin } from "./adminStore";
import { duplicateSlide, hiddenContent, isCover, MAX_SLIDES, withCover } from "./pageOps";
import type { AdminProject } from "./types";

/** Кнопка, которую нужно нажать дважды (удаление): первое нажатие просит подтверждения */
function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  className = "adm-tool",
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => void;
  className?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 3500);
    return () => clearTimeout(t);
  }, [confirming]);
  return (
    <button
      type="button"
      className={`${className} ${confirming ? "adm-tool--danger" : ""}`}
      onClick={() => {
        if (confirming) {
          setConfirming(false);
          onConfirm();
        } else setConfirming(true);
      }}
    >
      {confirming ? confirmLabel : label}
    </button>
  );
}

/** Страница опубликована: на сервере сохранён проект со страницей по этому же адресу и он не скрыт */
function usePublished(project: AdminProject, slug: string): boolean {
  const { saved } = useAdmin();
  const before = saved.projects.find((p) => p.id === project.id);
  return !!before && hasPage(before) && !before.hidden && assignSlugs(saved.projects).get(project.id) === slug;
}

// ---------- Панель над страницей ----------

export function PageTop({ project, slug }: { project: AdminProject; slug: string }) {
  const { openPageSettings, openNewSlide, previewPage, setPreviewPage, updateProject } = useAdmin();
  const published = usePublished(project, slug);
  const slides = project.page?.slides.length ?? 0;
  const langs = pageLanguages(project);
  // У каждой страницы первый слайд это первый экран. У страниц из старых версий его может не быть
  const noCover = !!project.page && !isCover(project.page.slides[0]);

  if (previewPage) {
    return (
      <div className="adm-page-top">
        <div className="adm-page-panel">
          <span className="adm-page-panel-title">Preview</span>
          <button type="button" className="adm-tool" onClick={() => setPreviewPage(false)}>
            Back to editing
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="adm-page-top">
      <div className="adm-page-panel">
        <div className="adm-toolbar-row">
          <SiteLink className="adm-tool" href="/admin">
            ← All projects
          </SiteLink>
          <button type="button" className="adm-tool" onClick={() => openPageSettings(project.id)}>
            Page settings
          </button>
          <button
            type="button"
            className="adm-tool"
            onClick={() => openNewSlide(project.id, slides)}
            disabled={slides >= MAX_SLIDES}
          >
            + Add slide
          </button>
          <button type="button" className="adm-tool" onClick={() => setPreviewPage(true)}>
            Preview
          </button>
        </div>
        <div className="adm-toolbar-row">
          {langs.map((l) => (
            <span key={l} className="adm-lang is-on">
              {langLabel(l)}
            </span>
          ))}
          <span className="adm-page-panel-path">/project/{slug}</span>
          {project.hidden && <span className="adm-note adm-note--hidden">Hidden project</span>}
          {published ? (
            <a className="adm-page-panel-link" href={projectPath(slug)} target="_blank" rel="noopener noreferrer">
              Saved version ↗
            </a>
          ) : (
            <span className="adm-note">Not on the public site yet</span>
          )}
          {noCover && (
            <button
              type="button"
              className="adm-tool adm-tool--warn"
              onClick={() => updateProject(project.id, (p) => (p.page ? { ...p, page: withCover(p.page, p) } : p))}
            >
              Add cover (first slide)
            </button>
          )}
          <ConfirmButton
            label="Delete page"
            confirmLabel="Click again to delete the page"
            onConfirm={() => updateProject(project.id, (p) => ({ ...p, page: null }))}
          />
        </div>
      </div>
    </div>
  );
}

// ---------- Кнопки на слайде ----------

export function SlideTools({ project, slideId, index }: { project: AdminProject; slideId: string; index: number }) {
  const { openSlide, openNewSlide, updateProject, previewPage } = useAdmin();
  const slides = project.page?.slides ?? [];
  const slide = slides.find((s) => s.id === slideId);
  if (!slide || previewPage) return null;

  const layout = getLayout(slide.layout);
  const hidden = hiddenContent(slide);
  const last = slides.length - 1;
  // Первый экран всегда первый: его нельзя двигать, дублировать и удалять, а другие слайды нельзя поставить выше него
  const cover = index === 0 && isCover(slide);
  const firstMovable = isCover(slides[0]) ? 1 : 0;

  const editSlides = (fn: (list: typeof slides) => typeof slides) =>
    updateProject(project.id, (p) => (p.page ? { ...p, page: { ...p.page, slides: fn(p.page.slides) } } : p));

  const move = (dir: -1 | 1) =>
    editSlides((list) => {
      const i = list.findIndex((s) => s.id === slideId);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length || isCover(list[i]) || isCover(list[j])) return list;
      const next = [...list];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  return (
    <div className="adm-toolbar adm-slide-tools">
      <div className="adm-toolbar-row">
        <span className="adm-slide-label">
          {index + 1}. {layout.label}
          {cover && " · always first"}
        </span>
        <button type="button" className="adm-tool" onClick={() => openSlide(project.id, slideId)}>
          Edit
        </button>
        {!cover && (
          <>
            <button
              type="button"
              className="adm-tool"
              onClick={() => move(-1)}
              disabled={index <= firstMovable}
              aria-label="Move up"
            >
              ↑
            </button>
            <button type="button" className="adm-tool" onClick={() => move(1)} disabled={index >= last} aria-label="Move down">
              ↓
            </button>
            <button
              type="button"
              className="adm-tool"
              disabled={slides.length >= MAX_SLIDES}
              onClick={() =>
                editSlides((list) => {
                  const i = list.findIndex((s) => s.id === slideId);
                  const next = [...list];
                  next.splice(i + 1, 0, duplicateSlide(list[i]));
                  return next;
                })
              }
            >
              Duplicate
            </button>
          </>
        )}
        <button
          type="button"
          className="adm-tool"
          disabled={slides.length >= MAX_SLIDES}
          onClick={() => openNewSlide(project.id, index + 1)}
        >
          + Add below
        </button>
        {!cover && (
          <ConfirmButton
            label="Delete"
            confirmLabel="Click again to delete"
            onConfirm={() => editSlides((list) => list.filter((s) => s.id !== slideId))}
          />
        )}
      </div>
      {(slide.menu?.enabled || hidden.images > 0 || hidden.blocks > 0) && (
        <div className="adm-toolbar-row">
          {slide.menu?.enabled && <span className="adm-note adm-note--hidden">In menu</span>}
          {(hidden.images > 0 || hidden.blocks > 0) && (
            <span className="adm-note">
              Not shown by this layout:{" "}
              {[hidden.images && `${hidden.images} image(s)`, hidden.blocks && `${hidden.blocks} text block(s)`]
                .filter(Boolean)
                .join(", ")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- После последнего слайда ----------

export function PageEnd({ project }: { project: AdminProject }) {
  const { openNewSlide, previewPage } = useAdmin();
  const count = project.page?.slides.length ?? 0;
  if (previewPage) return null;
  return (
    <div className="adm-page-end">
      {count === 0 && <p>This page has no slides yet.</p>}
      <button type="button" className="adm-btn" onClick={() => openNewSlide(project.id, count)} disabled={count >= MAX_SLIDES}>
        + Add slide
      </button>
      {count >= MAX_SLIDES && <p className="adm-hint">A page can have up to {MAX_SLIDES} slides.</p>}
    </div>
  );
}

// ---------- Проект без страницы ----------

export function NoPage({ project }: { project: AdminProject }) {
  const { openCreatePage } = useAdmin();
  const title = projectTitle(project, "pl") || projectTitle(project, "en") || projectTitle(project, "uk");
  return (
    <section className="pp-notfound adm-nopage">
      <p className="eyebrow">Project page</p>
      <h1>{title || "Untitled project"}</h1>
      <p>This project has no page yet. Visitors see only its card on the home page.</p>
      <div className="adm-actions">
        <button type="button" className="adm-btn adm-btn--solid" onClick={() => openCreatePage(project.id)}>
          Create page
        </button>
        <SiteLink href="/admin" className="adm-btn">
          ← All projects
        </SiteLink>
      </div>
    </section>
  );
}

// ---------- Кнопки страницы на карточке проекта (главная админки) ----------

export function CardPageButton({ project }: { project: Project }) {
  const { openCreatePage } = useAdmin();
  if (!project.id || !project.slug) return null;
  if (project.hasPage) {
    return (
      <button type="button" className="adm-tool" onClick={() => navigateTo(adminProjectPath(project.slug!))}>
        Edit page
      </button>
    );
  }
  return (
    <button type="button" className="adm-tool" onClick={() => openCreatePage(project.id!)}>
      Create page
    </button>
  );
}

/** Рядом с «+ Add project»: создать страницы всем проектам, у которых её ещё нет */
export function CreateAllPagesButton() {
  const { draft, openCreatePage } = useAdmin();
  const missing = draft.projects.filter((p) => !hasPage(p)).length;
  if (missing === 0) return null;
  return (
    <button type="button" className="adm-btn adm-btn--onDark" onClick={() => openCreatePage(null)}>
      Create pages for all projects ({missing})
    </button>
  );
}
