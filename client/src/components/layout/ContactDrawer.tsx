import { useEffect, useRef } from "react";
import { Language, translations } from "../../data/translations";
import type { ContactRow, Profile } from "../../api/portfolio";
import { useAdminSlots } from "../../admin/slots";
import { isExternalUrl } from "../../utils/contacts";
import { withCurrentYear } from "../../utils/year";
import { imgProps, SIZES } from "../../utils/images";

import { SiteLink } from "../ui/SiteLink";
interface ContactDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  profile: Profile | null;
  rows: ContactRow[];
  /** Пункты мобильного меню. Нет: меню главной страницы. Страница проекта передаёт свои */
  navItems?: { label: string; href: string }[];
}

/** Доля ширины меню, после которой отпущенное меню закрывается; и скорость «взмаха» (px/мс) */
const CLOSE_SHARE = 0.3;
const FLICK_V = 0.45;

/**
 * Меню закрывается, если смахнуть его вправо: пальцем (touch-события, как у карусели на слайде) или пером.
 * Мышью — нет: на компьютере так выделяют текст контактов. Пока тянут, меню идёт за указателем, затемнение под ним светлеет. Отпустили дальше трети
 * ширины или резко смахнули — меню уезжает и закрывается, иначе возвращается. Вертикальное движение пальцем
 * прокручивает меню, как раньше. Клик после перетаскивания (по ссылке в меню) не срабатывает.
 */
function useSwipeToClose(isOpen: boolean, onClose: () => void) {
  const drawerRef = useRef<HTMLElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Меню закрылось: убираем то, что жест оставил в style
  useEffect(() => {
    if (isOpen) return;
    const el = drawerRef.current;
    const ov = overlayRef.current;
    const t = window.setTimeout(() => {
      el?.style.removeProperty("transform");
      ov?.style.removeProperty("opacity");
    }, 480);
    return () => window.clearTimeout(t);
  }, [isOpen]);

  useEffect(() => {
    const el = drawerRef.current;
    const ov = overlayRef.current;
    if (!el || !isOpen) return;
    // Открыли снова сразу после закрытия жестом: следы жеста убираем, меню выезжает как обычно
    el.style.removeProperty("transform");
    ov?.style.removeProperty("opacity");
    let g: { x: number; y: number; id: number; on: boolean; dx: number; v: number; lt: number; mouse: boolean } | null = null;
    let suppress = false;

    const begin = (x: number, y: number, id: number, mouse: boolean) => {
      g = { x, y, id, on: false, dx: 0, v: 0, lt: performance.now(), mouse };
    };
    /** true — жест наш (тянут вправо) */
    const move = (x: number, y: number): boolean => {
      if (!g) return false;
      const dx = x - g.x;
      const dy = y - g.y;
      if (!g.on) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return false;
        // Вертикально (прокрутка меню) или влево: не наше
        if (Math.abs(dy) > Math.abs(dx) || dx < 0) {
          g = null;
          return false;
        }
        g.on = true;
        el.style.transition = "none";
        // мышью не выделяем текст меню, пока тянем
        el.style.userSelect = "none";
        window.getSelection()?.removeAllRanges();
        if (ov) ov.style.transition = "none";
      }
      const px = Math.max(0, dx);
      const now = performance.now();
      const dt = now - g.lt;
      if (dt > 0) g.v = 0.7 * ((px - g.dx) / dt) + 0.3 * g.v;
      g.lt = now;
      g.dx = px;
      el.style.transform = `translateX(${px}px)`;
      if (ov) ov.style.opacity = String(Math.max(0, 1 - px / el.offsetWidth));
      return true;
    };
    const end = () => {
      const s = g;
      g = null;
      if (!s?.on) return;
      suppress = true;
      window.setTimeout(() => (suppress = false), 0);
      el.style.removeProperty("transition");
      el.style.removeProperty("user-select");
      ov?.style.removeProperty("transition");
      const recent = performance.now() - s.lt < 90;
      if (s.dx > el.offsetWidth * CLOSE_SHARE || (recent && s.v > FLICK_V && s.dx > 24)) {
        // Уезжает с того места, где отпустили; закрытие (класс is-open снимается) уже ничего не дёргает
        el.style.transform = "translateX(100%)";
        if (ov) ov.style.opacity = "0";
        closeRef.current();
      } else {
        el.style.removeProperty("transform");
        ov?.style.removeProperty("opacity");
      }
    };

    // Перо (pointer-события). Мышью меню жестом НЕ закрывается: на компьютере движение слева направо
    // с зажатой кнопкой — это выделение текста контактов для копирования
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "pen" || e.button !== 0) return;
      begin(e.clientX, e.clientY, e.pointerId, true);
    };
    const onMove = (e: PointerEvent) => {
      if (!g || !g.mouse || e.pointerId !== g.id) return;
      if (e.buttons === 0) return end();
      const wasOn = g.on;
      if (move(e.clientX, e.clientY) && !wasOn) el.setPointerCapture(e.pointerId);
    };
    const onUp = (e: PointerEvent) => {
      if (g?.mouse && e.pointerId === g.id) end();
    };
    // Палец
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        g = null;
        return;
      }
      const t = e.changedTouches[0];
      begin(t.clientX, t.clientY, t.identifier, false);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!g || g.mouse) return;
      const t = Array.from(e.changedTouches).find((c) => c.identifier === g!.id);
      if (t && move(t.clientX, t.clientY) && e.cancelable) e.preventDefault();
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (!g || g.mouse) return;
      if (Array.from(e.changedTouches).some((c) => c.identifier === g!.id)) end();
    };
    const onClickCapture = (e: MouseEvent) => {
      if (!suppress) return;
      suppress = false;
      e.stopPropagation();
      e.preventDefault();
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("lostpointercapture", onUp);
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);
    el.addEventListener("click", onClickCapture, true);
    window.addEventListener("blur", end);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("lostpointercapture", onUp);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      el.removeEventListener("click", onClickCapture, true);
      window.removeEventListener("blur", end);
    };
  }, [isOpen]);

  return { drawerRef, overlayRef };
}

export function ContactDrawer({ isOpen, onClose, lang, profile, rows, navItems }: ContactDrawerProps) {
  const t = translations[lang].drawer;
  const nav = translations[lang].header;
  const slots = useAdminSlots();
  const { drawerRef, overlayRef } = useSwipeToClose(isOpen, onClose);

  return (
    <>
      <div
        ref={overlayRef}
        className={`contact-overlay ${isOpen ? "is-open" : ""}`}
        onClick={onClose}
      />

      <aside ref={drawerRef} className={`contact-drawer ${isOpen ? "is-open" : ""}`}>
        <div className="drawer-header">
          <span className="drawer-eyebrow">
            <span className="mobile-nav-word">{t.navWord}</span>{t.contact}
          </span>
          <button
            type="button"
            className="drawer-close-btn"
            onClick={onClose}
            aria-label="Zamknij"
          >
            ✕
          </button>
        </div>

        {/* Мобильная навигация на выбранном языке */}
        <nav className="drawer-mobile-nav">
          {(navItems ?? [
            { label: nav.projects, href: "#projekty" },
            { label: nav.about, href: "#o-mnie" },
            { label: nav.experience, href: "#doswiadczenie" },
          ]).map((item, i) => (
            <SiteLink key={item.href} href={item.href} onClick={onClose}>
              <span>{String(i + 1).padStart(2, "0")}</span>
              <em>{item.label}</em>
            </SiteLink>
          ))}
        </nav>

        <div className="drawer-divider"></div>

        {/* Профиль автора */}
        {profile && (
          <div className="drawer-profile">
            <div className="drawer-avatar">
              {profile.avatarUrl && (
                <img
                  {...imgProps(profile.avatarUrl, SIZES.small)}
                  alt={profile.name}
                  draggable={false}
                  style={profile.avatarPosition ? { objectPosition: profile.avatarPosition } : undefined}
                />
              )}
            </div>
            <div className="drawer-author">
              <h3>{profile.name}</h3>
              <p>{profile.drawerLine}</p>
            </div>
          </div>
        )}

        {slots?.drawerControls}

        {/* Список контактов */}
        <div className="drawer-contacts-list">
          {rows.filter((row) => row.inMenu).map((row) => (
            <div className="contact-row" key={row.id} data-contact-type={row.kind}>
              <span className="contact-label">{row.label}</span>
              {row.url ? (
                <SiteLink
                  href={row.url}
                  style={{ whiteSpace: "pre-line" }}
                  {...(isExternalUrl(row.url) ? { target: "_blank", rel: "noreferrer" } : {})}
                >
                  {row.text}
                </SiteLink>
              ) : (
                <p style={{ whiteSpace: "pre-line" }}>{row.text}</p>
              )}
            </div>
          ))}
        </div>

        {/* Эта строка не редактируется: меняется только год, он подставляется сам */}
        <div className="drawer-footer">
          <p>{withCurrentYear(t.copyright)}</p>
        </div>
      </aside>
    </>
  );
}
