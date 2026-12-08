import type { OldProjects } from "../api/portfolio";
import { langLabel } from "../data/translations";
import { useAdmin } from "./adminStore";
import { LANGS } from "./types";

/** Кнопка «Edit link» и метки языков под ссылкой на старые проекты */
export function OldProjectsControls({ oldProjects }: { oldProjects: OldProjects }) {
  const { openOldProjects } = useAdmin();
  const meta = oldProjects.admin;
  const shown = !!oldProjects.url && !!oldProjects.text;

  return (
    <div className="adm-toolbar-row adm-more-controls">
      <button type="button" className="adm-tool" onClick={openOldProjects}>
        {oldProjects.url ? "Edit link" : "Add link"}
      </button>
      {shown &&
        meta &&
        LANGS.map((l) => (
          <span key={l} className={`adm-lang ${meta.languages.includes(l) ? "is-on" : ""}`}>
            {langLabel(l)}
          </span>
        ))}
      {shown && meta && meta.shownLang !== meta.requestedLang && (
        <span className="adm-note">Showing {langLabel(meta.shownLang)}</span>
      )}
      {!shown && <span className="adm-note adm-note--hidden">Hidden (no address)</span>}
    </div>
  );
}
