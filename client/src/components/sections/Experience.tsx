import { useEffect, useRef, type ReactNode } from "react";
import { Language, translations } from "../../data/translations";
import type { Cv, CvEntry } from "../../api/portfolio";
import { useAdminSlots } from "../../admin/slots";

/**
 * Каждая запись появляется отдельно, когда до неё доезжает прокрутка вниз.
 * Назад она не прячется. Если страницу открыли уже ниже записи, она сразу видна.
 */
function CvItem({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting || entry.boundingClientRect.top < 0) {
          el.classList.add("is-visible");
          observer.disconnect();
        }
      },
      { threshold: 0.3, rootMargin: "0px 0px -40px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return <div ref={ref}>{children}</div>;
}

export function Experience({ cv, lang }: { cv: Cv; lang: Language }) {
  const t = translations[lang].cv;
  const slots = useAdminSlots();

  const renderList = (items: CvEntry[]) =>
    items.map((item, i) => (
      <CvItem key={item.id ?? i}>
        <span>{item.period}</span>
        <strong>{item.role}</strong>
        <p>{item.place}</p>
        {slots?.cvEntryControls?.(item)}
      </CvItem>
    ));

  return (
    <section className="experience-section" id="doswiadczenie">
      <div className="cv-layout">
        <div className="cv-main-title">
          <h2>{t.title}</h2>
        </div>
        <div className="cv-label">{t.education}</div>

        <div className="line"></div>

        <div className="cv-empty-cell"></div>
        <div className="experience-list">{renderList(cv.education)}</div>
        {slots?.cvAddControls && <div className="adm-cv-add">{slots.cvAddControls("education")}</div>}

        <div className="cv-label">{t.experience}</div>
        <div className="cv-empty-cell"></div>

        <div className="line"></div>

        <div className="cv-empty-cell"></div>
        <div className="experience-list">{renderList(cv.jobs)}</div>
        {slots?.cvAddControls && <div className="adm-cv-add">{slots.cvAddControls("job")}</div>}
      </div>
    </section>
  );
}
