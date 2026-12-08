import { useEffect, useState } from "react";
import { langLabel } from "../data/translations";
import type { Project } from "../types/project";
import { useAdmin } from "./adminStore";
import { LANGS } from "./types";
import { CardPageButton } from "./PageControls";

/** Кнопки на карточке проекта: Edit / Delete / порядок / языки */
export function ProjectControls({ project }: { project: Project }) {
  const { draft, openEdit, deleteProject, moveProject } = useAdmin();
  const [confirming, setConfirming] = useState(false);

  const id = project.id ?? "";
  const index = draft.projects.findIndex((p) => p.id === id);
  const last = draft.projects.length - 1;
  const meta = project.admin;

  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 3500);
    return () => clearTimeout(t);
  }, [confirming]);

  if (!id) return null;

  return (
    <div className="adm-toolbar">
      <div className="adm-toolbar-row">
        <button type="button" className="adm-tool" onClick={() => openEdit(id)}>
          Edit
        </button>
        <button
          type="button"
          className={`adm-tool ${confirming ? "adm-tool--danger" : ""}`}
          onClick={() => {
            if (confirming) deleteProject(id);
            else setConfirming(true);
          }}
        >
          {confirming ? "Click again to delete" : "Delete"}
        </button>
        <button
          type="button"
          className="adm-tool"
          onClick={() => moveProject(id, -1)}
          disabled={index <= 0}
          aria-label="Move up"
        >
          ↑
        </button>
        <button
          type="button"
          className="adm-tool"
          onClick={() => moveProject(id, 1)}
          disabled={index < 0 || index >= last}
          aria-label="Move down"
        >
          ↓
        </button>
        <CardPageButton project={project} />
      </div>

      {meta && (
        <div className="adm-toolbar-row">
          {LANGS.map((l) => (
            <span key={l} className={`adm-lang ${meta.languages.includes(l) ? "is-on" : ""}`}>
              {langLabel(l)}
            </span>
          ))}
          {meta.shownLang !== meta.requestedLang && (
            <span className="adm-note">Showing {langLabel(meta.shownLang)}</span>
          )}
          {project.hidden && <span className="adm-note adm-note--hidden">Hidden</span>}
        </div>
      )}
    </div>
  );
}

export function AddProjectButton() {
  const { openAdd } = useAdmin();
  return (
    <button type="button" className="adm-btn adm-btn--onDark" onClick={openAdd}>
      + Add project
    </button>
  );
}
