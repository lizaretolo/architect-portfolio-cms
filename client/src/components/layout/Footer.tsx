import { Arrow } from "../ui/Arrow";
import { Language, translations } from "../../data/translations";
import type { ContactRow, FooterData } from "../../api/portfolio";
import { useAdminSlots } from "../../admin/slots";
import { isExternalUrl } from "../../utils/contacts";

import { SiteLink } from "../ui/SiteLink";
import { DevMark } from "./DevMark";
interface FooterProps {
  lang: Language;
  footer: FooterData | null;
  rows: ContactRow[];
  /** Имя из настроек шапки: подставляется в строку «© год Имя» */
  name: string;
}

export function Footer({ lang, footer, rows, name }: FooterProps) {
  const t = translations[lang].footer;
  const slots = useAdminSlots();

  // Ссылки внизу: строки контактов с галочкой «Show in the footer»
  const mail = footer?.mail;
  const links = rows.filter((r) => r.inFooter && r.url);

  return (
    <footer>
      <div>
        <p className="eyebrow">{footer?.eyebrow}</p>
        <h2>
          {footer?.titleStart}<br />
          <em>{footer?.titleEm}</em>
        </h2>
      </div>

      {mail &&
        (mail.url ? (
          <SiteLink
            className="footer-mail"
            href={mail.url}
            {...(isExternalUrl(mail.url) ? { target: "_blank", rel: "noreferrer" } : {})}
          >
            {mail.text} <Arrow />
          </SiteLink>
        ) : (
          <div className="footer-mail footer-mail--static">
            <span>{mail.text}</span>
          </div>
        ))}

      <div className="footer-bottom">
        <p>
          © {new Date().getFullYear()} {name}
        </p>
        <div>
          {links.map((row) => (
            <SiteLink
              key={row.id}
              href={row.url}
              data-contact-type={row.kind}
              {...(isExternalUrl(row.url) ? { target: "_blank", rel: "noreferrer" } : {})}
            >
              {row.label}
            </SiteLink>
          ))}
        </div>
        <SiteLink href="#top">{t.toTop}</SiteLink>
      </div>

      {/* Подпись разработчика сайта: в правом верхнем углу футера, на линии надписи над заголовком; места в потоке не занимает */}
      <DevMark />

      {footer && slots?.footerControls?.(footer)}
    </footer>
  );
}
