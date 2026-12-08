import { Arrow } from "../ui/Arrow";
import { Language, translations } from "../../data/translations";
import type { About as AboutData } from "../../api/portfolio";
import { useAdminSlots } from "../../admin/slots";
import { isExternalUrl } from "../../utils/contacts";

import { SiteLink } from "../ui/SiteLink";
interface AboutProps {
  about: AboutData;
  lang: Language;
  /** Ссылка кнопки «Więcej informacji». Пусто: кнопки нет */
  link?: string;
}

export function About({ about, lang, link }: AboutProps) {
  const t = translations[lang].about;
  const slots = useAdminSlots();

  return (
    <section className="about-section" id="o-mnie">
      <p className="eyebrow">{t.eyebrow}</p>
      <div className="about-copy">
        <h2>
          {about.quoteStart}<em>{about.quoteEm}</em>
        </h2>
        <div className="about-details">
          <p>{about.bio}</p>
          {link && (
            <SiteLink href={link} {...(isExternalUrl(link) ? { target: "_blank", rel: "noreferrer" } : {})}>
              {t.more} <Arrow />
            </SiteLink>
          )}
        </div>
      </div>

      {slots?.aboutControls?.(about)}
    </section>
  );
}
