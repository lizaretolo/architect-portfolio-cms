import { useEffect, useRef, useState } from "react";
import { Arrow } from "../ui/Arrow";
import { readCachedProfile, saveCachedProfile } from "../../site/profileCache";
import { Language, langLabel, translations } from "../../data/translations";
import type { Profile } from "../../api/portfolio";
import { useAdminSlots } from "../../admin/slots";

import { SiteLink } from "../ui/SiteLink";
import { brandClick } from "./brandEgg";
interface HeaderProps {
  isMenuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  currentLang: Language;
  onSelectLang: (lang: Language) => void;
  /** Инициалы, имя и специальность. Если не пришли, берутся с прошлого визита (site/profileCache.ts) */
  profile?: Profile | null;
  /** Пункты меню. Нет: меню главной страницы (проекты, обо мне, опыт). Страница проекта передаёт свои */
  navItems?: { label: string; href: string }[];
  /** Куда ведёт кнопка с именем. По умолчанию наверх страницы */
  brandHref?: string;
  /** Сервер не ответил: без меню и кнопки «Porozmawiajmy» (контактов без данных нет). Стили в styles/status.css */
  bare?: boolean;
}

export function Header({
  isMenuOpen,
  onToggleMenu,
  onCloseMenu,
  currentLang,
  onSelectLang,
  profile,
  navItems,
  brandHref = "#top",
  bare = false,
}: HeaderProps) {
  const t = translations[currentLang].header;
  const slots = useAdminSlots();

  // Вверху страницы хедер прозрачный, после небольшой прокрутки становится сплошным
  const [isScrolled, setIsScrolled] = useState(() => typeof window !== "undefined" && window.scrollY > 40);
  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // Шапка, созданная во время перехода между страницами, мягко проявляется (стили в transitions.css)
  const [isEntering] = useState(() => typeof document !== "undefined" && document.documentElement.dataset.fly !== undefined);
  // С открытым меню хедер тоже сплошной, иначе его не видно на размытом фоне
  const isSolid = isScrolled || isMenuOpen;

  // Данных нет (сервер не ответил): инициалы и имя с прошлого визита; если их нет, место пустое
  const cached = profile ? null : readCachedProfile(currentLang);
  const shown = profile ?? cached;
  const initials = shown?.initials ?? "";
  const name = shown?.name ?? "";
  const role = shown?.headerRole || t.profession;

  // Запоминаем то, что пришло с сервера (в админке не запоминаем: там может быть несохранённый черновик)
  useEffect(() => {
    if (!slots && profile) saveCachedProfile(currentLang, profile);
  }, [slots, profile, currentLang]);

  // Без меню (bare): пункты меню и «Porozmawiajmy» спрятаны. Когда сервер вернулся, они проявляются по очереди
  const [revealing, setRevealing] = useState(false);
  const wasBare = useRef(bare);
  useEffect(() => {
    if (wasBare.current === bare) return;
    wasBare.current = bare;
    if (bare) return setRevealing(false);
    setRevealing(true);
    const timer = window.setTimeout(() => setRevealing(false), 1600);
    return () => window.clearTimeout(timer);
  }, [bare]);

  const classes = [
    "site-header",
    isSolid && "is-solid",
    isMenuOpen && "is-menu-open",
    isEntering && "is-entering",
    bare && "is-bare",
    revealing && "is-revealing",
    !shown && "is-anonymous",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <header className={classes}>
      <SiteLink
        className="brand"
        href={brandHref}
        aria-label="Strona główna"
        onClick={(e) => {
          brandClick(e.currentTarget);
          // Только на телефоне (брейкпоинт совпадает с CSS: max-width 900px)
          if (window.matchMedia("(max-width: 900px)").matches) {
            onCloseMenu();
          }
        }}
      >
        <span>{initials}</span>
        <span className="brand-name">
          {name}<br />{role}
        </span>
      </SiteLink>
      <nav aria-label="Główna nawigacja" aria-hidden={bare || undefined} inert={bare || undefined}>
        {navItems ? (
          navItems.map((item) => (
            <SiteLink key={item.href} href={item.href}>
              {item.label}
            </SiteLink>
          ))
        ) : (
          <>
            <SiteLink href="#projekty">{t.projects}</SiteLink>
            <SiteLink href="#o-mnie">{t.about}</SiteLink>
            <SiteLink href="#doswiadczenie">{t.experience}</SiteLink>
          </>
        )}
      </nav>
      <div className="end-header">
        <div className="languages">
          {(["pl", "en", "uk"] as Language[]).map((lang) => (
            <button
              key={lang}
              type="button"
              className={`lang-btn ${currentLang === lang ? "is-active" : ""}`}
              onClick={() => onSelectLang(lang)}
            >
              {langLabel(lang)}
            </button>
          ))}
        </div>

        <div
          className={`porozmawiajmy ${isMenuOpen ? "is-active" : ""}`}
          onClick={onToggleMenu}
          role="button"
          tabIndex={bare ? -1 : 0}
          aria-hidden={bare || undefined}
        >
          <span>{t.talk}</span>
          <span className="arrow-icon">
            <Arrow />
          </span>
        </div>

        <button
          type="button"
          className={`mobile-dots-btn ${isMenuOpen ? "is-active" : ""}`}
          onClick={onToggleMenu}
          aria-label="Menu"
          tabIndex={bare ? -1 : undefined}
          aria-hidden={bare || undefined}
        >
          <span className="dot"></span>
          <span className="dot"></span>
          <span className="dot"></span>
        </button>
      </div>
      {slots?.headerControls}
    </header>
  );
}
