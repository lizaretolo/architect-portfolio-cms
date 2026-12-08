import { useEffect, useState } from "react";
import type { Language } from "../data/translations";
import { useLanguage } from "../hooks/useLanguage";
import { usePortfolio } from "../hooks/usePortfolio";
import { Header } from "../components/layout/Header";
import { ContactDrawer } from "../components/layout/ContactDrawer";
import { Footer } from "../components/layout/Footer";
import { StatusPage, errorKind } from "../components/status/StatusPage";
import { statusStrings } from "../components/status/strings";
import { applySite } from "../utils/site";
import { useLoaderDone } from "../site/loader";

const NO_NAV: { label: string; href: string }[] = [];

/**
 * Неизвестный адрес: страница 404 с шапкой и подвалом сайта и тремя проектами
 * (клик по картинке — обычный «полёт» в первый экран проекта).
 * Если данные сайта не загрузились, вместо 404 — ошибка загрузки с кнопкой «Попробовать снова».
 */
export default function NotFoundPage() {
  const { lang, setLang } = useLanguage();
  const { data, error, retry, retrying } = usePortfolio(lang);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const profile = data?.profile ?? null;
  const rows = data?.contact?.rows ?? [];
  const site = data?.site;
  useLoaderDone(!!data || !!error);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (site) applySite(site);
    const code = statusStrings[lang].notfound.code;
    document.title = site?.title ? `${code} — ${site.title}` : code;
  }, [site, lang]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isMenuOpen) setIsMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isMenuOpen]);

  return (
    <main>
      <Header
        isMenuOpen={isMenuOpen}
        onToggleMenu={() => setIsMenuOpen((prev) => !prev)}
        onCloseMenu={() => setIsMenuOpen(false)}
        currentLang={lang}
        onSelectLang={(l: Language) => setLang(l)}
        profile={profile}
        navItems={NO_NAV}
        brandHref="/"
        bare={!!error && !data}
      />

      {data && <StatusPage kind="notfound" lang={lang} projects={data.projects} />}
      {error && !data && <StatusPage kind={errorKind()} lang={lang} onRetry={retry} retrying={retrying} />}

      {data && <Footer lang={lang} footer={data.footer ?? null} rows={rows} name={profile?.name ?? ""} />}
      {data && (
        <ContactDrawer
          isOpen={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
          lang={lang}
          profile={profile}
          rows={rows}
          navItems={NO_NAV}
        />
      )}
    </main>
  );
}
