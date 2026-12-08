import type { FooterData } from "../api/portfolio";
import { langLabel } from "../data/translations";
import { useAdmin } from "./adminStore";
import { LANGS } from "./types";

/** Кнопка «Edit» и метки языков в футере */
export function FooterControls({ footer }: { footer: FooterData }) {
  const { openFooter } = useAdmin();
  const meta = footer.admin;

  return (
    <div className="adm-section-controls">
      <button type="button" className="adm-tool" onClick={openFooter}>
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
