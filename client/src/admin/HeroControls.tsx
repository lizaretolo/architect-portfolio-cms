import type { Hero } from "../api/portfolio";
import { langLabel } from "../data/translations";
import { useAdmin } from "./adminStore";
import { LANGS } from "./types";

/** Кнопка «Edit» и метки языков на главном экране */
export function HeroControls({ hero }: { hero: Hero }) {
  const { openHero } = useAdmin();
  const meta = hero.admin;

  return (
    <div className="adm-hero-controls">
      <button type="button" className="adm-tool" onClick={openHero}>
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
