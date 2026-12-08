import type {
  AdminAbout,
  AdminContactRow,
  AdminCvEntry,
  AdminDocument,
  AdminFooter,
  AdminHero,
  AdminOldProjects,
  AdminProfile,
  AdminProject,
  AdminSite,
} from "./types";

export interface DraftState {
  saved: AdminDocument;
  draft: AdminDocument;
}

export type DraftAction =
  | { type: "setSite"; site: AdminSite }
  | { type: "setFooter"; footer: AdminFooter }
  | { type: "setAbout"; about: AdminAbout }
  | { type: "setOldProjects"; oldProjects: AdminOldProjects }
  | { type: "upsertCv"; entry: AdminCvEntry }
  | { type: "deleteCv"; id: string }
  | { type: "moveCv"; id: string; dir: -1 | 1 }
  | { type: "setHero"; hero: AdminHero }
  | { type: "setProfile"; profile: AdminProfile; contacts: AdminContactRow[] }
  | { type: "upsert"; project: AdminProject }
  | { type: "delete"; id: string }
  | { type: "move"; id: string; dir: -1 | 1 }
  /** Изменение одного проекта (страница, адрес). update должна быть чистой функцией */
  | { type: "updateProject"; id: string; update: (project: AdminProject) => AdminProject }
  | { type: "setProjects"; projects: AdminProject[] }
  | { type: "discard" }
  | { type: "saved"; doc: AdminDocument };

export function draftReducer(state: DraftState, action: DraftAction): DraftState {
  switch (action.type) {
    case "setSite":
      return { ...state, draft: { ...state.draft, site: action.site } };
    case "setFooter":
      return { ...state, draft: { ...state.draft, footer: action.footer } };
    case "setAbout":
      return { ...state, draft: { ...state.draft, about: action.about } };
    case "setOldProjects":
      return { ...state, draft: { ...state.draft, oldProjects: action.oldProjects } };
    case "upsertCv": {
      const exists = state.draft.cv.some((e) => e.id === action.entry.id);
      const cv = exists
        ? state.draft.cv.map((e) => (e.id === action.entry.id ? action.entry : e))
        : [...state.draft.cv, action.entry];
      return { ...state, draft: { ...state.draft, cv } };
    }
    case "deleteCv":
      return { ...state, draft: { ...state.draft, cv: state.draft.cv.filter((e) => e.id !== action.id) } };
    case "moveCv": {
      const list = [...state.draft.cv];
      const i = list.findIndex((e) => e.id === action.id);
      if (i < 0) return state;
      // меняемся местами с ближайшей записью ТОГО ЖЕ раздела (образование или опыт)
      const kind = list[i].kind;
      let j = i + action.dir;
      while (j >= 0 && j < list.length && list[j].kind !== kind) j += action.dir;
      if (j < 0 || j >= list.length) return state;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...state, draft: { ...state.draft, cv: list } };
    }
    case "setProfile":
      return { ...state, draft: { ...state.draft, profile: action.profile, contacts: action.contacts } };
    case "setHero":
      return { ...state, draft: { ...state.draft, hero: action.hero } };
    case "upsert": {
      const exists = state.draft.projects.some((p) => p.id === action.project.id);
      const projects = exists
        ? state.draft.projects.map((p) => (p.id === action.project.id ? action.project : p))
        : [...state.draft.projects, action.project];
      return { ...state, draft: { ...state.draft, projects } };
    }
    case "delete":
      return {
        ...state,
        draft: { ...state.draft, projects: state.draft.projects.filter((p) => p.id !== action.id) },
      };
    case "move": {
      const list = [...state.draft.projects];
      const i = list.findIndex((p) => p.id === action.id);
      const j = i + action.dir;
      if (i < 0 || j < 0 || j >= list.length) return state;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...state, draft: { ...state.draft, projects: list } };
    }
    case "updateProject": {
      let changed = false;
      const projects = state.draft.projects.map((p) => {
        if (p.id !== action.id) return p;
        changed = true;
        return action.update(p);
      });
      return changed ? { ...state, draft: { ...state.draft, projects } } : state;
    }
    case "setProjects":
      return { ...state, draft: { ...state.draft, projects: action.projects } };
    case "discard":
      return { ...state, draft: state.saved };
    case "saved":
      return { saved: action.doc, draft: action.doc };
    default:
      return state;
  }
}

/** Сколько блоков изменено: главный экран, добавленные / изменённые / удалённые проекты (+1, если поменялся порядок) */
export function countChanges(saved: AdminDocument, draft: AdminDocument): number {
  const s = new Map<string, string>(saved.projects.map((p) => [p.id, JSON.stringify(p)] as [string, string]));
  const d = new Map<string, string>(draft.projects.map((p) => [p.id, JSON.stringify(p)] as [string, string]));

  let n = 0;
  if (JSON.stringify(saved.hero) !== JSON.stringify(draft.hero)) n++;
  if (JSON.stringify(saved.profile) !== JSON.stringify(draft.profile)) n++;
  if (JSON.stringify(saved.about) !== JSON.stringify(draft.about)) n++;
  if (JSON.stringify(saved.footer) !== JSON.stringify(draft.footer)) n++;
  if (JSON.stringify(saved.oldProjects) !== JSON.stringify(draft.oldProjects)) n++;
  if (JSON.stringify(saved.site) !== JSON.stringify(draft.site)) n++;
  n += countListChanges(saved.cv, draft.cv);
  if (JSON.stringify(saved.contacts) !== JSON.stringify(draft.contacts)) n++;
  for (const [id, json] of d) {
    if (!s.has(id) || s.get(id) !== json) n++;
  }
  for (const id of s.keys()) {
    if (!d.has(id)) n++;
  }

  const draftOrder = draft.projects.filter((p) => s.has(p.id)).map((p) => p.id).join("|");
  const savedOrder = saved.projects.filter((p) => d.has(p.id)).map((p) => p.id).join("|");
  if (draftOrder !== savedOrder) n++;

  return n;
}

/** Сколько записей списка добавлено / изменено / удалено (+1, если поменялся порядок) */
function countListChanges(saved: { id: string }[], draft: { id: string }[]): number {
  const s = new Map<string, string>(saved.map((p) => [p.id, JSON.stringify(p)] as [string, string]));
  const d = new Map<string, string>(draft.map((p) => [p.id, JSON.stringify(p)] as [string, string]));

  let n = 0;
  for (const [id, json] of d) {
    if (!s.has(id) || s.get(id) !== json) n++;
  }
  for (const id of s.keys()) {
    if (!d.has(id)) n++;
  }

  const draftOrder = draft.filter((p) => s.has(p.id)).map((p) => p.id).join("|");
  const savedOrder = saved.filter((p) => d.has(p.id)).map((p) => p.id).join("|");
  if (draftOrder !== savedOrder) n++;

  return n;
}
