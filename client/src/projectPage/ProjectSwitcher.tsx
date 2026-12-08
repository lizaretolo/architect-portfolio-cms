import type { Language } from "../data/translations";
import { Arrow } from "../components/ui/Arrow";
import { SiteLink } from "../components/ui/SiteLink";
import { pageStrings } from "./strings";
import type { SwitcherView } from "./types";

export interface SwitchTarget {
  title: string;
  href: string;
}

/** Блок перед футером: слева прошлый проект, справа следующий, между ними линия */
export function ProjectSwitcher({
  prev,
  next,
  lang,
  look,
}: {
  prev: SwitchTarget;
  next: SwitchTarget;
  lang: Language;
  /** Свой фон и цвета блока (Page settings). null: как обычно */
  look?: SwitcherView | null;
}) {
  const t = pageStrings[lang];
  return (
    <nav className={`pp-switcher${look?.filled ? " pp-switcher--filled" : ""}`} aria-label={t.switcherLabel} style={look?.style}>
      <SiteLink className="pp-switch pp-switch-prev" href={prev.href} data-dir="prev">
        <span className="pp-switch-arrow pp-switch-arrow-left" aria-hidden="true">
          <Arrow />
        </span>
        <span className="pp-switch-text">
          <span className="pp-switch-dir">{t.prev}</span>
          <span className="pp-switch-title">{prev.title}</span>
        </span>
      </SiteLink>

      <SiteLink className="pp-switch pp-switch-next" href={next.href} data-dir="next">
        <span className="pp-switch-arrow" aria-hidden="true">
          <Arrow />
        </span>
        <span className="pp-switch-text">
          <span className="pp-switch-dir">{t.next}</span>
          <span className="pp-switch-title">{next.title}</span>
        </span>
      </SiteLink>
    </nav>
  );
}
