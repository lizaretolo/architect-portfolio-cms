import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { Language } from "../data/translations";
import type { About, ContactRow, Cv, FooterData, Hero, OldProjects, Profile } from "../api/portfolio";
import type { Project } from "../types/project";
import { AdminBar } from "./AdminBar";
import { AdminContext, type AdminContextValue } from "./adminStore";
import { BACKEND_CONNECTED, persistDocument } from "./dataLayer";
import { countChanges, draftReducer } from "./draft";
import { AboutControls } from "./AboutControls";
import { AboutEditorModal } from "./AboutEditorModal";
import { ContactsEditorModal } from "./ContactsEditorModal";
import { CvAddButton, CvEntryControls } from "./CvControls";
import { CvEntryModal } from "./CvEntryModal";
import { FooterControls } from "./FooterControls";
import { FooterEditorModal } from "./FooterEditorModal";
import { HeroControls } from "./HeroControls";
import { HistoryModal } from "./HistoryModal";
import { OldProjectsControls } from "./OldProjectsControls";
import { OldProjectsEditorModal } from "./OldProjectsEditorModal";
import { SiteSettingsModal } from "./SiteSettingsModal";
import { applySite } from "../utils/site";
import { HeroEditorModal } from "./HeroEditorModal";
import { AddProjectButton, ProjectControls } from "./ProjectControls";
import { ProfileControls } from "./ProfileControls";
import { ProjectEditorModal } from "./ProjectEditorModal";
import {
  resolveAbout,
  resolveCv,
  resolveFooter,
  resolveHero,
  resolveOldProjects,
  resolveProfile,
  resolveProjects,
  resolveRows,
  resolveSite,
} from "./resolve";
import { AdminSlotsContext, type AdminSlots } from "./slots";
import type { LoadedDocument } from "./loadDocument";
import { refreshSite } from "../hooks/useSiteDocument";
import type { CvKind } from "./types";
import { assignSlugs, findAnyProject, pageLanguages } from "../projectPage/resolve";
import { adminProjectPath } from "../utils/projectPage";
import { CreatePageModal } from "./CreatePageModal";
import { CreateAllPagesButton, NoPage, PageEnd, PageTop, SlideTools } from "./PageControls";
import { PageSettingsModal } from "./PageSettingsModal";
import { SlideEditorModal } from "./SlideEditorModal";
import { insertIndex, withNewPages, type PageStart } from "./pageOps";
import type { AdminProject } from "./types";
import { confirmUnapplied, hasUnapplied, noteLocation, UNAPPLIED_CLOSE } from "../utils/leaveGuard";

type EditorTarget = null | { mode: "add" } | { mode: "edit"; id: string } | { mode: "hero" }
  | { mode: "profile" }
  | { mode: "about" }
  | { mode: "history" }
  | { mode: "settings" }
  | { mode: "footer" }
  | { mode: "oldProjects" }
  | { mode: "cv-add"; kind: CvKind }
  | { mode: "cv-edit"; id: string }
  | { mode: "create-page"; projectId: string | null }
  | { mode: "slide"; projectId: string; slideId?: string; insertAt?: number }
  | { mode: "page-settings"; projectId: string };

export function AdminProvider({ initial, children }: { initial: LoadedDocument; children: ReactNode }) {
  const [state, dispatch] = useReducer(draftReducer, { saved: initial.doc, draft: initial.doc });
  // номер версии на сервере: меняется после каждого сохранения
  const [revision, setRevision] = useState(initial.revision);
  const [editor, setEditor] = useState<EditorTarget>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [previewPage, setPreviewPage] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname } = location;

  // Предпросмотр относится к одной странице: при переходе на другую снова видны кнопки.
  // Открытое окно редактирования закрывается: на другой странице оно не к месту, а если в нём были
  // непримененные изменения, переход уже подтвердили («назад» спрашивает в utils/leaveGuard.ts)
  useEffect(() => {
    setPreviewPage(false);
    setEditor(null);
  }, [pathname]);

  // Где мы сейчас в истории: при отказе от «назад» leaveGuard возвращает сюда
  useEffect(() => {
    noteLocation();
  }, [location.key]);

  const changeCount = useMemo(() => countChanges(state.saved, state.draft), [state.saved, state.draft]);
  const dirty = changeCount > 0;

  // Браузер предупредит, если закрыть вкладку, обновить страницу или уйти на другой сайт с несохранёнными
  // правками черновика или с непримененными изменениями в открытом окне редактирования
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current && !hasUnapplied()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  /** Закрыть окно редактирования (крестик, Esc, Cancel): с непримененными изменениями — только после вопроса */
  const closeEditor = useCallback(() => {
    if (confirmUnapplied(UNAPPLIED_CLOSE)) setEditor(null);
  }, []);

  // Название сайта и значок во вкладке меняются сразу, как в черновике
  useEffect(() => {
    applySite(resolveSite(state.draft.site));
  }, [state.draft.site]);

  const openAdd = useCallback(() => setEditor({ mode: "add" }), []);
  const openHero = useCallback(() => setEditor({ mode: "hero" }), []);
  const openProfile = useCallback(() => setEditor({ mode: "profile" }), []);
  const openAbout = useCallback(() => setEditor({ mode: "about" }), []);
  const openHistory = useCallback(() => setEditor({ mode: "history" }), []);
  const openSettings = useCallback(() => setEditor({ mode: "settings" }), []);
  const openFooter = useCallback(() => setEditor({ mode: "footer" }), []);
  const openOldProjects = useCallback(() => setEditor({ mode: "oldProjects" }), []);
  const openCvAdd = useCallback((kind: CvKind) => setEditor({ mode: "cv-add", kind }), []);
  const openCvEdit = useCallback((id: string) => setEditor({ mode: "cv-edit", id }), []);
  const deleteCv = useCallback((id: string) => dispatch({ type: "deleteCv", id }), []);
  const moveCv = useCallback((id: string, dir: -1 | 1) => dispatch({ type: "moveCv", id, dir }), []);
  const openEdit = useCallback((id: string) => setEditor({ mode: "edit", id }), []);
  const deleteProject = useCallback((id: string) => dispatch({ type: "delete", id }), []);
  const moveProject = useCallback((id: string, dir: -1 | 1) => dispatch({ type: "move", id, dir }), []);
  const updateProject = useCallback(
    (id: string, update: (project: AdminProject) => AdminProject) => dispatch({ type: "updateProject", id, update }),
    []
  );
  const openCreatePage = useCallback((projectId: string | null) => setEditor({ mode: "create-page", projectId }), []);
  const openSlide = useCallback((projectId: string, slideId: string) => setEditor({ mode: "slide", projectId, slideId }), []);
  const openNewSlide = useCallback(
    (projectId: string, insertAt: number) => setEditor({ mode: "slide", projectId, insertAt }),
    []
  );
  const openPageSettings = useCallback((projectId: string) => setEditor({ mode: "page-settings", projectId }), []);
  const discard = useCallback(() => {
    dispatch({ type: "discard" });
    setSaveError(null);
  }, []);

  const draft = state.draft;
  const saved = state.saved;
  const save = useCallback(async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const loaded = await persistDocument(draft, revision, setSaveStatus);
      dispatch({ type: "saved", doc: loaded.doc });
      setRevision(loaded.revision);
      void refreshSite();
      if (loaded.warning) setSaveError(loaded.warning);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Saving failed");
    } finally {
      setSaving(false);
      setSaveStatus(null);
    }
  }, [draft, revision]);

  const value = useMemo<AdminContextValue>(
    () => ({
      draft,
      saved,
      updateProject,
      openCreatePage,
      openSlide,
      openNewSlide,
      openPageSettings,
      previewPage,
      setPreviewPage,
      changeCount,
      saving,
      saveError,
      saveStatus,
      openHistory,
      openSettings,
      backendConnected: BACKEND_CONNECTED,
      openAdd,
      openHero,
      openProfile,
      openAbout,
      openFooter,
      openOldProjects,
      openCvAdd,
      openCvEdit,
      deleteCv,
      moveCv,
      openEdit,
      deleteProject,
      moveProject,
      discard,
      save,
    }),
    [draft, saved, updateProject, openCreatePage, openSlide, openNewSlide, openPageSettings, previewPage, changeCount, saving, saveError, saveStatus, openHistory, openSettings, openAdd, openHero, openProfile, openAbout, openFooter, openOldProjects, openCvAdd, openCvEdit, deleteCv, moveCv, openEdit, deleteProject, moveProject, discard, save]
  );

  // Проекты для каждого языка считаются один раз на каждое изменение черновика
  const resolved = useMemo<Record<Language, Project[]>>(
    () => ({
      pl: resolveProjects(draft.projects, "pl"),
      en: resolveProjects(draft.projects, "en"),
      uk: resolveProjects(draft.projects, "uk"),
    }),
    [draft.projects]
  );

  const resolvedHero = useMemo<Record<Language, Hero | null>>(
    () => ({
      // с проектами: кнопка «Zobacz projekt» ведёт на страницу проекта внутри админки
      pl: resolveHero(draft.hero, "pl", draft.projects, true),
      en: resolveHero(draft.hero, "en", draft.projects, true),
      uk: resolveHero(draft.hero, "uk", draft.projects, true),
    }),
    [draft.hero, draft.projects]
  );

  const resolvedProfile = useMemo<Record<Language, Profile>>(
    () => ({
      pl: resolveProfile(draft.profile, "pl"),
      en: resolveProfile(draft.profile, "en"),
      uk: resolveProfile(draft.profile, "uk"),
    }),
    [draft.profile]
  );

  const resolvedRows = useMemo<Record<Language, ContactRow[]>>(
    () => ({
      pl: resolveRows(draft.contacts, "pl"),
      en: resolveRows(draft.contacts, "en"),
      uk: resolveRows(draft.contacts, "uk"),
    }),
    [draft.contacts]
  );

  const resolvedAbout = useMemo<Record<Language, About | null>>(
    () => ({
      pl: resolveAbout(draft.about, "pl"),
      en: resolveAbout(draft.about, "en"),
      uk: resolveAbout(draft.about, "uk"),
    }),
    [draft.about]
  );

  const resolvedCv = useMemo<Record<Language, Cv>>(
    () => ({
      pl: resolveCv(draft.cv, "pl"),
      en: resolveCv(draft.cv, "en"),
      uk: resolveCv(draft.cv, "uk"),
    }),
    [draft.cv]
  );

  const resolvedFooter = useMemo<Record<Language, FooterData>>(
    () => ({
      pl: resolveFooter(draft.footer, "pl"),
      en: resolveFooter(draft.footer, "en"),
      uk: resolveFooter(draft.footer, "uk"),
    }),
    [draft.footer]
  );

  const resolvedOldProjects = useMemo<Record<Language, OldProjects>>(
    () => ({
      pl: resolveOldProjects(draft.oldProjects, "pl"),
      en: resolveOldProjects(draft.oldProjects, "en"),
      uk: resolveOldProjects(draft.oldProjects, "uk"),
    }),
    [draft.oldProjects]
  );

  const slots = useMemo<AdminSlots>(
    () => ({
      footerFor: (lang) => resolvedFooter[lang],
      footerControls: (footer) => <FooterControls footer={footer} />,
      aboutFor: (lang) => resolvedAbout[lang],
      aboutControls: (about) => <AboutControls about={about} />,
      cvFor: (lang) => resolvedCv[lang],
      cvEntryControls: (entry) => <CvEntryControls entry={entry} />,
      cvAddControls: (kind) => <CvAddButton kind={kind} />,
      profileFor: (lang) => resolvedProfile[lang],
      contactRowsFor: (lang) => resolvedRows[lang],
      headerControls: <ProfileControls variant="header" />,
      drawerControls: <ProfileControls variant="drawer" />,
      heroFor: (lang) => resolvedHero[lang],
      heroControls: (hero) => <HeroControls hero={hero} />,
      projectsFor: (lang) => resolved[lang],
      projectControls: (project) => <ProjectControls project={project} />,
      projectsHeader: (
        <>
          <AddProjectButton />
          <CreateAllPagesButton />
        </>
      ),
      oldProjectsFor: (lang) => resolvedOldProjects[lang],
      oldProjectsControls: (oldProjects) => <OldProjectsControls oldProjects={oldProjects} />,
      bar: <AdminBar />,
      projectPage: {
        projects: draft.projects,
        find: (slug) => findAnyProject(draft.projects, slug),
        pathFor: adminProjectPath,
        homeHref: "/admin",
        pageTop: (project, slug) => <PageTop project={project} slug={slug} />,
        slideControls: (project, slideId, index) => <SlideTools project={project} slideId={slideId} index={index} />,
        pageEnd: (project) => <PageEnd project={project} />,
        noPage: (project) => <NoPage project={project} />,
      },
    }),
    [draft.projects, resolved, resolvedHero, resolvedProfile, resolvedRows, resolvedAbout, resolvedCv, resolvedFooter, resolvedOldProjects]
  );

  const editingCv =
    editor?.mode === "cv-edit" ? draft.cv.find((e) => e.id === editor.id) ?? null : null;

  const editing =
    editor?.mode === "edit" ? draft.projects.find((p) => p.id === editor.id) ?? null : null;

  // Проект, страницу которого редактируют (слайд, настройки, создание страницы)
  const pageProject =
    editor && (editor.mode === "slide" || editor.mode === "page-settings" || editor.mode === "create-page") && editor.projectId
      ? draft.projects.find((p) => p.id === editor.projectId) ?? null
      : null;

  /** Создать страницы и (для одного проекта) открыть редактор страницы */
  function createPages(projectId: string | null, start: PageStart) {
    const ids = projectId ? [projectId] : draft.projects.map((p) => p.id);
    const projects = withNewPages(draft.projects, ids, start);
    dispatch({ type: "setProjects", projects });
    setEditor(null);
    if (projectId) {
      const path = adminProjectPath(assignSlugs(projects).get(projectId) ?? "");
      if (decodeURIComponent(window.location.pathname) !== decodeURIComponent(path)) navigate(path);
    }
  }

  return (
    <AdminContext.Provider value={value}>
      <AdminSlotsContext.Provider value={slots}>
        {children}
        {editor && (editor.mode === "add" || editor.mode === "edit") && (
          <ProjectEditorModal
            key={editor.mode === "edit" ? editor.id : "new"}
            initial={editing}
            position={editing ? draft.projects.findIndex((x) => x.id === editing.id) : draft.projects.length}
            onSave={(project) => {
              dispatch({ type: "upsert", project });
              setEditor(null);
            }}
            onClose={closeEditor}
          />
        )}
        {editor?.mode === "hero" && draft.hero && (
          <HeroEditorModal
            initial={draft.hero}
            projects={draft.projects}
            onSave={(hero) => {
              dispatch({ type: "setHero", hero });
              setEditor(null);
            }}
            onClose={closeEditor}
          />
        )}
        {editor?.mode === "profile" && (
          <ContactsEditorModal
            profile={draft.profile}
            contacts={draft.contacts}
            onSave={(profile, contacts) => {
              dispatch({ type: "setProfile", profile, contacts });
              setEditor(null);
            }}
            onClose={closeEditor}
          />
        )}
        {editor?.mode === "settings" && (
          <SiteSettingsModal
            initial={draft.site}
            onSave={(site) => {
              dispatch({ type: "setSite", site });
              setEditor(null);
            }}
            onClose={closeEditor}
          />
        )}
        {editor?.mode === "history" && (
          <HistoryModal
            changeCount={changeCount}
            onRestored={(loaded) => {
              dispatch({ type: "saved", doc: loaded.doc });
              setRevision(loaded.revision);
              void refreshSite();
              setSaveError(null);
              setEditor(null);
            }}
            onClose={closeEditor}
          />
        )}
        {editor?.mode === "footer" && (
          <FooterEditorModal
            initial={draft.footer}
            onSave={(footer) => {
              dispatch({ type: "setFooter", footer });
              setEditor(null);
            }}
            onClose={closeEditor}
          />
        )}
        {editor?.mode === "oldProjects" && (
          <OldProjectsEditorModal
            initial={draft.oldProjects}
            onSave={(oldProjects) => {
              dispatch({ type: "setOldProjects", oldProjects });
              setEditor(null);
            }}
            onClose={closeEditor}
          />
        )}
        {editor?.mode === "about" && draft.about && (
          <AboutEditorModal
            initial={draft.about}
            onSave={(about) => {
              dispatch({ type: "setAbout", about });
              setEditor(null);
            }}
            onClose={closeEditor}
          />
        )}
        {editor?.mode === "create-page" && (editor.projectId === null || pageProject) && (
          <CreatePageModal
            project={pageProject}
            projects={draft.projects}
            onCreate={(start) => createPages(editor.projectId, start)}
            onClose={closeEditor}
          />
        )}
        {editor?.mode === "slide" && pageProject?.page && (
          <SlideEditorModal
            key={editor.slideId ?? `new-${editor.insertAt}`}
            project={pageProject}
            initial={editor.slideId ? pageProject.page.slides.find((s) => s.id === editor.slideId) ?? null : null}
            langs={pageLanguages(pageProject)}
            onSave={(slide) => {
              const at = editor.insertAt;
              updateProject(pageProject.id, (p) => {
                if (!p.page) return p;
                const list = p.page.slides;
                const exists = list.some((s) => s.id === slide.id);
                // новый слайд никогда не встаёт выше первого экрана
                const i = insertIndex(list, at ?? list.length);
                const slides = exists
                  ? list.map((s) => (s.id === slide.id ? slide : s))
                  : [...list.slice(0, i), slide, ...list.slice(i)];
                return { ...p, page: { ...p.page, slides } };
              });
              setEditor(null);
            }}
            onClose={closeEditor}
          />
        )}
        {editor?.mode === "page-settings" && pageProject?.page && (
          <PageSettingsModal
            project={pageProject}
            projects={draft.projects}
            savedProjects={saved.projects}
            onSave={(project) => {
              const before = assignSlugs(draft.projects).get(project.id);
              const projects = draft.projects.map((p) => (p.id === project.id ? project : p));
              dispatch({ type: "setProjects", projects });
              setEditor(null);
              const after = assignSlugs(projects).get(project.id);
              // Адрес поменялся: открываем страницу по новому адресу (старый мог и не сохраниться)
              if (after && after !== before && window.location.pathname.startsWith("/admin/project/")) {
                navigate(adminProjectPath(after), { replace: true });
              }
            }}
            onClose={closeEditor}
          />
        )}
        {editor && (editor.mode === "cv-add" || editor.mode === "cv-edit") && (
          <CvEntryModal
            key={editor.mode === "cv-edit" ? editor.id : `new-${editor.kind}`}
            initial={editingCv}
            kind={editor.mode === "cv-add" ? editor.kind : editingCv?.kind ?? "job"}
            onSave={(entry) => {
              dispatch({ type: "upsertCv", entry });
              setEditor(null);
            }}
            onClose={closeEditor}
          />
        )}
      </AdminSlotsContext.Provider>
    </AdminContext.Provider>
  );
}
