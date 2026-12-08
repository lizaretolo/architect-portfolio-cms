import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { langLabel } from "../data/translations";
import { assignSlugs, hasPage, pageLanguages } from "../projectPage/resolve";
import type { ProjectPage } from "../projectPage/types";
import { slugify, SLUG_MAX } from "../utils/slug";
import { translatedLangs } from "./language";
import { Modal } from "./Modal";
import { ANIMATIONS } from "../projectPage/look";
import { applySlug, isCover, MAX_PREVIOUS_SLUGS, slugProblems } from "./pageOps";
import { BackgroundField, ColorField } from "./SlideLookFields";
import { LANG_NAMES, LANGS, type AdminImage, type AdminProject, type Lang } from "./types";

interface Props {
  project: AdminProject;
  /** Все проекты черновика: адрес не должен совпадать с чужим */
  projects: AdminProject[];
  /** Последняя сохранённая версия проектов: по ней видно, опубликован ли текущий адрес */
  savedProjects: AdminProject[];
  onSave: (project: AdminProject) => void;
  onClose: () => void;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

/**
 * Новый язык страницы: тексты слайдов на нём заполняются копией первого языка (их остаётся перевести).
 * Уже существующие тексты на этом языке (если язык когда-то убирали) не перезаписываются.
 */
function addLanguage(page: ProjectPage, lang: Lang, from: Lang | undefined): ProjectPage {
  if (!from) return page;
  return {
    ...page,
    slides: page.slides.map((s) => ({
      ...s,
      blocks: s.blocks.map((b) =>
        b.texts[lang] || !b.texts[from] ? b : { ...b, texts: { ...b.texts, [lang]: { ...b.texts[from]! } } }
      ),
      images: s.images.map((i) =>
        i.texts[lang] || !i.texts[from] ? i : { ...i, texts: { ...i.texts, [lang]: { ...i.texts[from]! } } }
      ),
      menu:
        s.menu && !s.menu.label[lang] && s.menu.label[from]
          ? { ...s.menu, label: { ...s.menu.label, [lang]: s.menu.label[from] } }
          : s.menu,
    })),
  };
}

export function PageSettingsModal({ project, projects, savedProjects, onSave, onClose }: Props) {
  const currentSlug = useMemo(() => assignSlugs(projects).get(project.id) ?? "", [projects, project.id]);
  const [page, setPage] = useState<ProjectPage>(() => ({ ...project.page!, languages: pageLanguages(project) }));
  const [slug, setSlug] = useState(currentSlug);
  const [previous, setPrevious] = useState<string[]>(project.previousSlugs ?? []);

  const cardLangs = translatedLangs(project);
  const projectImages = [project.image, ...project.gallery].filter((x): x is AdminImage => !!x);

  // Анимация для всех слайдов сразу: по умолчанию та, что уже стоит у большинства слайдов
  const slideAnims = page.slides.filter((s) => !isCover(s)).map((s) => s.anim || "none");
  const [allAnim, setAllAnim] = useState(() => {
    const counts = new Map<string, number>();
    for (const a of slideAnims) counts.set(a, (counts.get(a) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "rise";
  });
  const animLabel = (id: string) => ANIMATIONS.find((a) => a.id === id)?.label ?? id;
  const distinct = [...new Set(slideAnims)];
  const animSummary =
    slideAnims.length === 0
      ? "The page has no slides besides the cover yet"
      : distinct.length === 1
        ? `Now every slide uses “${animLabel(distinct[0])}”`
        : `Now the slides use: ${distinct.map(animLabel).join(", ")}`;
  const titleSlug = slugify(LANGS.map((l) => project.texts[l]?.title).find(Boolean) ?? "");

  // Адрес опубликован, если сохранённая версия этого проекта со страницей открывалась по нему
  const published = useMemo(() => {
    const before = savedProjects.find((p) => p.id === project.id);
    return !!before && hasPage(before) && assignSlugs(savedProjects).get(project.id) === currentSlug;
  }, [savedProjects, project.id, currentSlug]);

  const cleanSlug = slug.trim();
  const changed = cleanSlug !== currentSlug;
  // Список прежних адресов после сохранения (с учётом того, что текущий адрес туда попадёт)
  const nextPrevious = applySlug({ ...project, previousSlugs: previous }, cleanSlug, currentSlug, published).previousSlugs ?? [];
  const problems = slugProblems(projects, project.id, cleanSlug, nextPrevious);

  function toggleLang(l: Lang, on: boolean) {
    setPage((p) => {
      if (!on) {
        if (p.languages.length <= 1) return p;
        return { ...p, languages: p.languages.filter((x) => x !== l) };
      }
      const withLang = addLanguage(p, l, p.languages[0]);
      return { ...withLang, languages: LANGS.filter((x) => x === l || p.languages.includes(x)) };
    });
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (problems.length > 0) return;
    const withPrev = { ...project, previousSlugs: previous };
    const next = applySlug(withPrev, cleanSlug, currentSlug, published);
    // Ни фона, ни своего цвета у переключателя: настройки нет (как в старых данных)
    const sw = page.switcher;
    const switcher = sw && ((sw.background && sw.background.type !== "none") || sw.color.trim()) ? { ...sw, color: sw.color.trim() } : null;
    onSave({ ...next, page: { ...page, defaultCredit: page.defaultCredit.trim(), switcher } });
  }

  return (
    <Modal
      title="Page settings"
      onClose={onClose}
      changes={[page, slug, previous, allAnim]}
      wide
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="adm-page-form" className="adm-btn adm-btn--solid" disabled={problems.length > 0}>
            Apply changes
          </button>
        </>
      }
    >
      <form id="adm-page-form" className="adm-form" onSubmit={handleSubmit} noValidate>
        {/* ---- Адрес ---- */}
        <section className="adm-group">
          <h3>Page address</h3>
          <div className="adm-slug">
            <span className="adm-slug-prefix">/project/</span>
            <input
              type="text"
              value={slug}
              maxLength={SLUG_MAX}
              spellCheck={false}
              aria-label="Page address"
              onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
            />
            {titleSlug && titleSlug !== cleanSlug && (
              <button type="button" className="adm-mini" onClick={() => setSlug(titleSlug)}>
                From project name
              </button>
            )}
          </div>
          {problems.length > 0 ? (
            <ul className="adm-errors" role="alert" style={{ marginTop: "0.75rem" }}>
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : (
            <p className="adm-hint" style={{ marginTop: "0.75rem" }}>
              One address for every language. Small latin letters, digits and dashes.
              {changed && published && ` The current address “${currentSlug}” will keep working and lead to the new one.`}
              {changed && !published && " The page is not on the public site yet, so the old address is simply replaced."}
            </p>
          )}

          {previous.length > 0 && (
            <>
              <p className="adm-hint adm-hint--tight">Old addresses (links to them open this page):</p>
              <ul className="adm-slug-list">
                {previous.map((s) => (
                  <li key={s}>
                    <code>/project/{s}</code>
                    <button type="button" className="adm-mini adm-mini--danger" onClick={() => setPrevious((list) => list.filter((x) => x !== s))}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
              {nextPrevious.length >= MAX_PREVIOUS_SLUGS && (
                <p className="adm-hint adm-hint--tight">
                  Up to {MAX_PREVIOUS_SLUGS} old addresses are kept: the oldest one is dropped.
                </p>
              )}
            </>
          )}
        </section>

        {/* ---- Языки ---- */}
        <section className="adm-group">
          <h3>Page languages</h3>
          <p className="adm-hint">
            A new language gets a copy of the {langLabel(page.languages[0] ?? "pl")} texts to translate. If a visitor's language
            is missing, the page is shown in PL, then EN, then UK. The project card is in{" "}
            {cardLangs.map(langLabel).join(", ") || "—"}: the project name, type and city on the cover come from the card.
          </p>
          <div className="adm-chips">
            {LANGS.map((l) => {
              const on = page.languages.includes(l);
              return (
                <label key={l} className={`adm-chip ${on ? "is-on" : ""}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={on && page.languages.length === 1}
                    onChange={(e) => toggleLang(l, e.target.checked)}
                  />
                  <b>{langLabel(l)}</b>
                  <span>{LANG_NAMES[l]}</span>
                </label>
              );
            })}
          </div>
        </section>

        {/* ---- Общее ---- */}
        <section className="adm-group">
          <h3>Images</h3>
          <div className="adm-fields">
            <Field label="Default photo credit for the page images">
              <input
                type="text"
                value={page.defaultCredit}
                placeholder={project.credit || "e.g. Fot. Jan Kowalski"}
                onChange={(e) => setPage((p) => ({ ...p, defaultCredit: e.target.value }))}
              />
            </Field>
          </div>
          <p className="adm-hint adm-hint--tight">
            Empty: the credit of the project card is used{project.credit ? ` (“${project.credit}”)` : ""}. Each image can have its
            own credit.
          </p>
        </section>

        {/* ---- Фон страницы ---- */}
        <section className="adm-group">
          <h3>Page background</h3>
          <BackgroundField
            value={page.background}
            onChange={(background) => setPage((p) => ({ ...p, background }))}
            images={projectImages}
            noneHint="The usual site background. Each slide can also have its own background (Edit slide → Style)."
          />
        </section>

        {/* ---- Блок «предыдущий / следующий проект» ---- */}
        <section className="adm-group">
          <h3>Project switcher (previous / next)</h3>
          <BackgroundField
            value={page.switcher?.background ?? null}
            onChange={(background) =>
              setPage((p) => ({ ...p, switcher: { background, color: p.switcher?.color ?? "" } }))
            }
            images={projectImages}
            noneHint="Transparent, as usual: the page background shows through, with a thin line above."
          />
          <label className="adm-check adm-check--tight" style={{ marginTop: "1rem" }}>
            <input
              type="checkbox"
              checked={!!page.switcher?.color}
              onChange={(e) =>
                setPage((p) => ({
                  ...p,
                  switcher: { background: p.switcher?.background ?? null, color: e.target.checked ? "#242621" : "" },
                }))
              }
            />
            <span>Own color of the text, arrows and lines</span>
          </label>
          {page.switcher?.color ? (
            <div style={{ marginTop: "0.75rem" }}>
              <ColorField
                label="Switcher text color"
                value={page.switcher.color}
                onChange={(color) => setPage((p) => ({ ...p, switcher: { background: p.switcher?.background ?? null, color } }))}
              />
            </div>
          ) : (
            <p className="adm-hint adm-hint--tight">Automatic: light on a dark background, dark on a light one.</p>
          )}
          <p className="adm-hint adm-hint--tight">
            A button under the mouse is filled with the text color. Needs the updated server: an older one does not keep this
            setting (the editor warns after saving).
          </p>
        </section>

        {/* ---- Анимация для всех слайдов ---- */}
        <section className="adm-group">
          <h3>Appearance animation for all slides</h3>
          <div className="adm-actions" style={{ marginTop: 0 }}>
            <select value={allAnim} onChange={(e) => setAllAnim(e.target.value)} aria-label="Animation for all slides">
              {ANIMATIONS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="adm-btn adm-btn--sm"
              onClick={() =>
                setPage((p) => ({ ...p, slides: p.slides.map((s) => (isCover(s) ? s : { ...s, anim: allAnim })) }))
              }
            >
              Apply to all slides
            </button>
          </div>
          <p className="adm-hint adm-hint--tight">
            {animSummary}. Each slide can then be changed on its own (Edit slide → Style). The cover has no animation.
          </p>
        </section>

        {/* ---- Окно просмотра ---- */}
        <section className="adm-group">
          <h3>Image viewer</h3>
          <label className="adm-check adm-check--tight">
            <input
              type="checkbox"
              checked={page.viewer.scrollToSlide}
              onChange={(e) => setPage((p) => ({ ...p, viewer: { ...p.viewer, scrollToSlide: e.target.checked } }))}
            />
            <span>After closing the viewer, scroll the page to the slide of the last viewed image</span>
          </label>
          <p className="adm-hint adm-hint--tight">
            Matters when a viewer group joins images of several slides. Which slides open the viewer is set per slide (Edit slide →
            Zoom).
          </p>
        </section>
      </form>
    </Modal>
  );
}
