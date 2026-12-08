import { createContext, useContext } from "react";
import type { AdminDocument, AdminProject, CvKind } from "./types";

export interface AdminContextValue {
  draft: AdminDocument;
  /** Последняя сохранённая на сервере версия (по ней видно, опубликован ли адрес страницы) */
  saved: AdminDocument;
  /** Изменить проект в черновике (страница, адрес). update должна быть чистой функцией */
  updateProject: (id: string, update: (project: AdminProject) => AdminProject) => void;
  /** Окно «Create page»: для одного проекта или (null) для всех проектов без страницы */
  openCreatePage: (projectId: string | null) => void;
  openSlide: (projectId: string, slideId: string) => void;
  /** Новый слайд встанет на место insertAt (номер в списке слайдов) */
  openNewSlide: (projectId: string, insertAt: number) => void;
  openPageSettings: (projectId: string) => void;
  /** Предпросмотр страницы проекта: кнопки редактирования спрятаны */
  previewPage: boolean;
  setPreviewPage: (on: boolean) => void;
  changeCount: number;
  saving: boolean;
  saveError: string | null;
  /** Что происходит при сохранении: «Uploading image 2 of 5…» */
  saveStatus: string | null;
  backendConnected: boolean;
  openAdd: () => void;
  openHero: () => void;
  openProfile: () => void;
  openHistory: () => void;
  openSettings: () => void;
  openAbout: () => void;
  openFooter: () => void;
  openOldProjects: () => void;
  openCvAdd: (kind: CvKind) => void;
  openCvEdit: (id: string) => void;
  deleteCv: (id: string) => void;
  moveCv: (id: string, dir: -1 | 1) => void;
  openEdit: (id: string) => void;
  deleteProject: (id: string) => void;
  moveProject: (id: string, dir: -1 | 1) => void;
  discard: () => void;
  save: () => Promise<void>;
}

export const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const value = useContext(AdminContext);
  if (!value) throw new Error("useAdmin must be used inside <AdminProvider>");
  return value;
}
