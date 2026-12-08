import type { About } from "../api/portfolio";
import { langLabel } from "../data/translations";
import { useAdmin } from "./adminStore";
import { LANGS } from "./types";

/** Кнопка «Edit» и метки языков в блоке «О мне» */
export function AboutControls({ about }: { about: About }) {
  const { openAbout } = useAdmin();
  const meta = about.admin;

  return (
    <div className="adm-section-controls">
      <button type="button" className="adm-tool" onClick={openAbout}>
        Edit
      </button>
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
        </div>
      )}
    </div>
  );
}
