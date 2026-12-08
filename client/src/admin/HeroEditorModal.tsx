import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { HERO_ICON_LABELS, HERO_ICON_NAMES, HeroIcon, type HeroIconName } from "../components/ui/HeroIcon";
import { TEMP_HERO_SLIDES } from "../data/heroSlides";
import { langLabel } from "../data/translations";
import { ImageFocusDialog } from "./ImageFocusDialog";
import { assetUrl } from "../utils/assets";
import { uid } from "./ids";
import { Modal } from "./Modal";
import { pickSlideLang } from "./language";
import { DEFAULT_HERO_ICONS, emptySlideText } from "./normalize";
import {
  HERO_FEATURE_COUNT,
  HERO_MAX_SLIDES,
  LANG_NAMES,
  LANGS,
  type AdminHero,
  type AdminHeroSlide,
  type AdminImage,
  type HeroFeatureText,
  type HeroSlideText,
  type HeroText,
  type Lang,
  type AdminProject,
} from "./types";
import { heroSlideProject } from "./resolve";
import { hasPage, projectTitle } from "../projectPage/resolve";

const projectName = (p: AdminProject) =>
  projectTitle(p, "pl") || projectTitle(p, "en") || projectTitle(p, "uk") || "Untitled project";

interface Props {
  initial: AdminHero;
  /** Проекты черновика: слайду можно выбрать проект для кнопки «Zobacz projekt» */
  projects: AdminProject[];
  onSave: (hero: AdminHero) => void;
  onClose: () => void;
}

/** Цель выбора картинки: общая картинка по умолчанию или слайд с таким id */
const DEFAULT_TARGET = "default";

interface Intake {
  url: string;
  file?: File;
  editId?: string;
  x: number;
  y: number;
  target: string;
}

const cloneSlideText = (t: HeroSlideText): HeroSlideText => ({ ...t, features: t.features.map((f) => ({ ...f })) });

/** Первый заполненный язык слайда: с него копируется текст, когда добавляется новый язык */
const firstSlideText = (slide: AdminHeroSlide): HeroSlideText | undefined =>
  LANGS.map((l) => slide.texts[l]).find(Boolean);

/** «15% 55%» → { x: 15, y: 55 } */
function parsePosition(pos?: string): { x: number; y: number } | null {
  const m = pos?.match(/^(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/);
  return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
}

/**
 * Готовит данные к редактированию.
 * Если слайдов ещё нет (старая версия сайта), список начинается с тех слайдов, которые сейчас показывает сайт,
 * чтобы было что править. В черновик они попадут, только если нажать Apply.
 * Слайдам добавляются тексты тех языков, которые включены для главного экрана, но у слайда отсутствуют.
 */
function prepareHero(initial: AdminHero): AdminHero {
  const langs = LANGS.filter((l) => initial.texts[l]);

  let slides = initial.slides;
  if (slides.length === 0) {
    slides = TEMP_HERO_SLIDES.map((t) => {
      const pos = parsePosition(t.imagePosition);
      const texts: Partial<Record<Lang, HeroSlideText>> = {};
      for (const l of langs) {
        const src = t.text[l] ?? t.text.pl;
        texts[l] = {
          tag: src.tag,
          project: src.project,
          title: src.title,
          description: src.desc,
          features: Array.from({ length: HERO_FEATURE_COUNT }, (_, i) => ({
            title: src.features[i]?.title ?? "",
            text: src.features[i]?.text ?? "",
          })),
        };
      }
      return {
        id: uid(),
        image: initial.image
          ? { id: uid(), url: initial.image.url, file: initial.image.file, x: pos?.x ?? initial.image.x, y: pos?.y ?? initial.image.y }
          : null,
        icons: Array.from({ length: HERO_FEATURE_COUNT }, (_, i) => t.text.pl.features[i]?.icon ?? DEFAULT_HERO_ICONS[i]),
        texts,
      };
    });
  }

  slides = slides.map((sl) => {
    const texts = { ...sl.texts };
    for (const l of langs) {
      if (texts[l]) continue;
      const src = firstSlideText(sl);
      texts[l] = src ? cloneSlideText(src) : emptySlideText();
    }
    return { ...sl, texts };
  });

  return { ...initial, slides };
}

const emptyText = (): HeroText => ({
  index: "",
  eyebrow: "",
  titleStart: "",
  titleEm: "",
  description: "",
  imageAlt: "",
});

/** Пропорции окна браузера: фон главного экрана занимает весь экран */
function useViewportAspect(): number {
  const read = () => Math.min(2.4, Math.max(0.4, window.innerWidth / window.innerHeight));
  const [aspect, setAspect] = useState(read);

  useEffect(() => {
    const onResize = () => setAspect(read());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return aspect;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function HeroEditorModal({ initial, projects, onSave, onClose }: Props) {
  const [hero, setHero] = useState<AdminHero>(() => prepareHero(initial));
  const [activeLang, setActiveLang] = useState<Lang>(() => LANGS.find((l) => initial.texts[l]) ?? "pl");
  const [submitted, setSubmitted] = useState(false);
  const [intake, setIntake] = useState<Intake | null>(null);
  const [urlInput, setUrlInput] = useState<{ target: string; value: string } | null>(null);
  // Какая из картинок сейчас выбирается файлом: общая или конкретного слайда
  const fileTarget = useRef(DEFAULT_TARGET);
  const fileRef = useRef<HTMLInputElement>(null);
  // Развёрнут один слайд: остальные свёрнуты в строку
  // Какой блок слайда сейчас выбирает иконку (под ним раскрывается сетка иконок)
  const [iconPicker, setIconPicker] = useState<{ slide: string; index: number } | null>(null);
  const [openSlide, setOpenSlide] = useState<string | null>(() => hero.slides[0]?.id ?? null);
  // Слайды, где выбрано «Own image», но картинка ещё не выбрана (без неё слайд показал бы главную картинку проекта)
  const [ownChosen, setOwnChosen] = useState<Set<string>>(() => new Set());
  const aspect = useViewportAspect();

  const enabled = LANGS.filter((l) => hero.texts[l]);
  const current: Lang | undefined = enabled.includes(activeLang) ? activeLang : enabled[0];
  const currentText = current ? hero.texts[current] : undefined;

  /** Главная картинка проекта, выбранного слайду: её слайд показывает, если своей картинки нет */
  const mainImageOf = (sl: AdminHeroSlide): AdminImage | null => heroSlideProject(sl, projects)?.image ?? null;
  /** Картинка, которую слайд покажет: своя или главная картинка проекта */
  const shownImage = (sl: AdminHeroSlide): AdminImage | null => sl.image ?? mainImageOf(sl);
  /** Слайд со своей картинкой: выбрано «Own image» (или проект не выбран) */
  const isOwn = (sl: AdminHeroSlide) => !!sl.image || ownChosen.has(sl.id) || !mainImageOf(sl);

  const errors: string[] = [];
  for (const l of enabled) {
    if (!hero.texts[l]!.titleStart.trim()) errors.push(`${langLabel(l)}: title (first line) is required`);
  }
  if (enabled.length === 0) errors.push("Choose at least one language");
  if (hero.slides.length === 0) errors.push("Add at least one slide");
  hero.slides.forEach((sl, i) => {
    const n = `Slide ${i + 1}`;
    if (!shownImage(sl)) errors.push(`${n}: picture is required`);
    else if (!sl.image && ownChosen.has(sl.id)) errors.push(`${n}: choose its own picture or use the project main image`);
    for (const l of enabled) {
      if (!sl.texts[l]?.title.trim()) errors.push(`${n} (${langLabel(l)}): title is required`);
    }
  });
  // Общая картинка нужна как запасная; если её нет, подойдёт картинка первого слайда
  if (!hero.image && !(hero.slides[0] && shownImage(hero.slides[0]))) errors.push("Add a picture to the first slide");

  function toggleLang(lang: Lang, on: boolean) {
    setHero((h) => {
      const texts = { ...h.texts };
      let slides = h.slides;
      if (on) {
        // новый язык сразу заполняется текстом первого языка, чтобы его осталось перевести
        const source = LANGS.map((l) => texts[l]).find(Boolean);
        texts[lang] = source ? { ...source } : emptyText();
        slides = slides.map((sl) => {
          const src = firstSlideText(sl);
          return { ...sl, texts: { ...sl.texts, [lang]: src ? cloneSlideText(src) : emptySlideText() } };
        });
      } else {
        if (Object.keys(texts).length <= 1) return h;
        delete texts[lang];
        slides = slides.map((sl) => {
          const t = { ...sl.texts };
          delete t[lang];
          return { ...sl, texts: t };
        });
      }
      return { ...h, texts, slides };
    });
    if (on) setActiveLang(lang);
  }

  function setText(field: keyof HeroText, value: string) {
    if (!current) return;
    setHero((h) => ({
      ...h,
      texts: { ...h.texts, [current]: { ...h.texts[current]!, [field]: value } },
    }));
  }

  function chooseFile(target: string) {
    fileTarget.current = target;
    fileRef.current?.click();
  }

  function pickFile(files: FileList | null) {
    const file = files && Array.from(files).find((f) => f.type.startsWith("image/"));
    if (!file) return;
    setIntake({ url: URL.createObjectURL(file), file, x: 50, y: 50, target: fileTarget.current });
  }

  function addByUrl() {
    if (!urlInput) return;
    const value = urlInput.value.trim();
    if (!/^(https?:\/\/|\/)/i.test(value)) return;
    setIntake({ url: value, x: 50, y: 50, target: urlInput.target });
    setUrlInput(null);
  }

  function applyIntake(cur: Intake, x: number, y: number) {
    if (cur.target === DEFAULT_TARGET) {
      if (cur.editId) {
        setHero((h) => ({ ...h, image: h.image ? { ...h.image, x, y } : h.image }));
      } else {
        setHero((h) => ({ ...h, image: { id: uid(), url: cur.url, file: cur.file, x, y } }));
      }
    } else if (cur.editId) {
      patchSlide(cur.target, (sl) => ({ ...sl, image: sl.image ? { ...sl.image, x, y } : sl.image }));
    } else {
      patchSlide(cur.target, (sl) => ({ ...sl, image: { id: uid(), url: cur.url, file: cur.file, x, y } }));
    }
    setIntake(null);
  }

  // ---------- слайды ----------

  function patchSlide(id: string, fn: (slide: AdminHeroSlide) => AdminHeroSlide) {
    setHero((h) => ({ ...h, slides: h.slides.map((sl) => (sl.id === id ? fn(sl) : sl)) }));
  }

  function addSlide() {
    if (hero.slides.length >= HERO_MAX_SLIDES) return;
    const slide: AdminHeroSlide = {
      id: uid(),
      image: null,
      icons: [...DEFAULT_HERO_ICONS],
      texts: Object.fromEntries(enabled.map((l) => [l, emptySlideText()])),
    };
    setHero((h) => ({ ...h, slides: [...h.slides, slide] }));
    setOpenSlide(slide.id);
  }

  function removeSlide(id: string) {
    setHero((h) => ({ ...h, slides: h.slides.filter((sl) => sl.id !== id) }));
    setOpenSlide((cur) => (cur === id ? null : cur));
  }

  function moveSlide(id: string, dir: -1 | 1) {
    setHero((h) => {
      const list = [...h.slides];
      const i = list.findIndex((sl) => sl.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return h;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...h, slides: list };
    });
  }

  function setSlideField(id: string, field: "tag" | "project" | "title" | "description", value: string) {
    if (!current) return;
    patchSlide(id, (sl) => ({
      ...sl,
      texts: { ...sl.texts, [current]: { ...(sl.texts[current] ?? emptySlideText()), [field]: value } },
    }));
  }

  function setSlideFeature(id: string, index: number, field: keyof HeroFeatureText, value: string) {
    if (!current) return;
    patchSlide(id, (sl) => {
      const t = sl.texts[current] ?? emptySlideText();
      const features = t.features.map((f, i) => (i === index ? { ...f, [field]: value } : f));
      return { ...sl, texts: { ...sl.texts, [current]: { ...t, features } } };
    });
  }

  function setSlideIcon(id: string, index: number, icon: HeroIconName) {
    patchSlide(id, (sl) => ({ ...sl, icons: sl.icons.map((x, i) => (i === index ? icon : x)) }));
  }

  function cancelIntake(cur: Intake) {
    if (cur.file && !cur.editId) URL.revokeObjectURL(cur.url);
    setIntake(null);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (intake) return;
    if (errors.length > 0) {
      setSubmitted(true);
      return;
    }
    const texts: Partial<Record<Lang, HeroText>> = {};
    for (const l of enabled) {
      const t = hero.texts[l]!;
      texts[l] = {
        ...t,
        eyebrow: t.eyebrow.trim(),
        titleStart: t.titleStart.trim(),
        titleEm: t.titleEm.trim(),
        description: t.description.trim(),
        imageAlt: t.imageAlt.trim(),
      };
    }

    const clean = (t: HeroSlideText): HeroSlideText => ({
      tag: t.tag.trim(),
      project: t.project.trim(),
      title: t.title.trim(),
      description: t.description.trim(),
      features: t.features.map((f) => ({ title: f.title.trim(), text: f.text.trim() })),
    });
    const slides = hero.slides.map((sl) => {
      const slideTexts: Partial<Record<Lang, HeroSlideText>> = {};
      for (const l of enabled) slideTexts[l] = clean(sl.texts[l] ?? emptySlideText());
      return { ...sl, texts: slideTexts };
    });

    // Запасная картинка: если её нет, берётся картинка первого слайда
    const first = slides[0] ? shownImage(slides[0]) : null;
    const image: AdminImage | null = hero.image ?? (first ? { ...first, id: uid() } : null);

    onSave({ ...hero, image, texts, slides, credit: hero.credit.trim() });
  }

  /** Поле адреса картинки: показывается под той картинкой, для которой выбрано «Use URL» */
  function urlBox(target: string) {
    if (!urlInput || urlInput.target !== target) return null;
    return (
      <div className="adm-urlbox">
        <input
          type="text"
          autoFocus
          value={urlInput.value}
          placeholder="https://… or /uploads/…"
          onChange={(e) => setUrlInput({ target, value: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addByUrl();
            }
          }}
        />
        <button type="button" className="adm-btn adm-btn--sm adm-btn--solid" onClick={addByUrl}>
          Add
        </button>
        <button type="button" className="adm-btn adm-btn--sm" onClick={() => setUrlInput(null)}>
          Cancel
        </button>
      </div>
    );
  }

  return (
    <>
      <Modal
        title="Edit main screen"
        onClose={onClose}
        changes={hero}
        wide
        footer={
          <>
            <button type="button" className="adm-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" form="adm-hero-form" className="adm-btn adm-btn--solid">
              Apply changes
            </button>
          </>
        }
      >
        <form id="adm-hero-form" className="adm-form" onSubmit={handleSubmit} noValidate>
          {/* ---- Языки ---- */}
          <section className="adm-group">
            <h3>Languages</h3>
            <p className="adm-hint">
              Tick the languages this screen is translated into. If a visitor's language is missing, the site shows
              PL, then EN, then UK.
            </p>
            <div className="adm-chips">
              {LANGS.map((l) => {
                const on = !!hero.texts[l];
                return (
                  <label key={l} className={`adm-chip ${on ? "is-on" : ""}`}>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={on && enabled.length === 1}
                      onChange={(e) => toggleLang(l, e.target.checked)}
                    />
                    <b>{langLabel(l)}</b>
                    <span>{LANG_NAMES[l]}</span>
                  </label>
                );
              })}
            </div>
          </section>

          {/* ---- Слайды ---- */}
          <section className="adm-group">
            <h3>Slides</h3>
            <p className="adm-hint">
              Each slide has its own picture and texts. Slides play in this order. Texts are edited for one language
              at a time: pick it below.
            </p>
            <div className="adm-tabs" role="tablist">
              {enabled.map((l) => (
                <button
                  key={l}
                  type="button"
                  role="tab"
                  aria-selected={l === current}
                  className={`adm-tab ${l === current ? "is-active" : ""}`}
                  onClick={() => setActiveLang(l)}
                >
                  {langLabel(l)}
                </button>
              ))}
            </div>

            <div className="adm-rows">
              {hero.slides.map((sl, i) => {
                const isOpen = openSlide === sl.id;
                const shown = current ? sl.texts[current] : undefined;
                const label = shown?.title.trim() || (pickSlideLang(sl, current ?? "pl") ? "(no text in this language)" : "(no title yet)");
                const t = shown ?? emptySlideText();
                return (
                  <div key={sl.id} className={`adm-rowcard adm-slidecard ${isOpen ? "is-open" : ""}`}>
                    <div className="adm-slidecard-head">
                      <button
                        type="button"
                        className="adm-slidecard-toggle"
                        aria-expanded={isOpen}
                        onClick={() => setOpenSlide(isOpen ? null : sl.id)}
                      >
                        <span className="adm-slidecard-thumb">
                          {shownImage(sl) ? (
                            <img
                              src={assetUrl(shownImage(sl)!.url)}
                              alt=""
                              style={{ objectPosition: `${shownImage(sl)!.x}% ${shownImage(sl)!.y}%` }}
                            />
                          ) : (
                            <span>No image</span>
                          )}
                        </span>
                        <span className="adm-slidecard-info">
                          <b>Slide {i + 1}</b>
                          <small>{label}</small>
                        </span>
                      </button>
                      <div className="adm-gitem-actions">
                        <button type="button" className="adm-mini" onClick={() => moveSlide(sl.id, -1)} disabled={i === 0} aria-label="Move up">
                          ↑
                        </button>
                        <button
                          type="button"
                          className="adm-mini"
                          onClick={() => moveSlide(sl.id, 1)}
                          disabled={i === hero.slides.length - 1}
                          aria-label="Move down"
                        >
                          ↓
                        </button>
                        <button type="button" className="adm-mini adm-mini--danger" onClick={() => removeSlide(sl.id)}>
                          Remove
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="adm-slidecard-body">
                        {mainImageOf(sl) ? (
                          <div className="adm-choice" role="radiogroup" aria-label="Slide picture">
                            <label className={`adm-choice-item ${!isOwn(sl) ? "is-on" : ""}`}>
                              <input
                                type="radio"
                                name={`slide-image-${sl.id}`}
                                checked={!isOwn(sl)}
                                onChange={() => {
                                  setOwnChosen((set) => {
                                    const next = new Set(set);
                                    next.delete(sl.id);
                                    return next;
                                  });
                                  patchSlide(sl.id, (x) => ({ ...x, image: null }));
                                }}
                              />
                              <span className="adm-choice-thumb">
                                <img
                                  src={assetUrl(mainImageOf(sl)!.url)}
                                  alt=""
                                  style={{ objectPosition: `${mainImageOf(sl)!.x}% ${mainImageOf(sl)!.y}%` }}
                                />
                              </span>
                              <span>
                                <b>Main image of the project (default)</b>
                                <small>
                                  The same picture as on the project card and page cover: “Zobacz projekt” flies smoothly into the
                                  project page and back, without two pictures blending.
                                </small>
                              </span>
                            </label>
                            <label className={`adm-choice-item ${isOwn(sl) ? "is-on" : ""}`}>
                              <input
                                type="radio"
                                name={`slide-image-${sl.id}`}
                                checked={isOwn(sl)}
                                onChange={() => setOwnChosen((set) => new Set(set).add(sl.id))}
                              />
                              <span className="adm-choice-thumb">
                                {sl.image ? (
                                  <img src={assetUrl(sl.image.url)} alt="" style={{ objectPosition: `${sl.image.x}% ${sl.image.y}%` }} />
                                ) : (
                                  <span>Choose below</span>
                                )}
                              </span>
                              <span>
                                <b>Own image</b>
                                <small>Only for this slide. A picture different from the project cover blends during the transition.</small>
                              </span>
                            </label>
                          </div>
                        ) : (
                          <p className="adm-hint adm-hint--tight" style={{ marginBottom: "0.75rem" }}>
                            Choose the project of this slide below (“Zobacz projekt” opens the page of): then the slide can use the
                            project main image.
                          </p>
                        )}
                        {isOwn(sl) && (
                        <div className="adm-main-image">
                          <div
                            className="adm-thumb adm-thumb--hero"
                            style={{ aspectRatio: String(aspect), width: Math.min(360, 320 * aspect), maxWidth: "100%" }}
                          >
                            {sl.image ? (
                              <>
                                <img src={assetUrl(sl.image.url)} alt="" style={{ objectPosition: `${sl.image.x}% ${sl.image.y}%` }} />
                                <span className="adm-ov adm-ov--herofade" />
                              </>
                            ) : (
                              <span>No image</span>
                            )}
                          </div>
                          <div className="adm-actions">
                            <button type="button" className="adm-btn adm-btn--sm" onClick={() => chooseFile(sl.id)}>
                              {sl.image ? "Replace file" : "Choose file"}
                            </button>
                            <button
                              type="button"
                              className="adm-btn adm-btn--sm"
                              onClick={() => setUrlInput({ target: sl.id, value: "" })}
                            >
                              Use URL
                            </button>
                            {sl.image && (
                              <button
                                type="button"
                                className="adm-btn adm-btn--sm"
                                onClick={() =>
                                  setIntake({ url: sl.image!.url, editId: sl.image!.id, x: sl.image!.x, y: sl.image!.y, target: sl.id })
                                }
                              >
                                Adjust position
                              </button>
                            )}
                          </div>
                        </div>
                        )}
                        {isOwn(sl) && urlBox(sl.id)}

                        {current && (
                          <div className="adm-fields" style={{ marginTop: "1.25rem" }}>
                            <Field label={`Direction tag (${langLabel(current)})`}>
                              <input
                                type="text"
                                value={t.tag}
                                onChange={(e) => setSlideField(sl.id, "tag", e.target.value)}
                                placeholder="e.g. Architektura"
                              />
                            </Field>
                            <Field label="Project name (top right of the picture)">
                              <input
                                type="text"
                                value={t.project}
                                onChange={(e) => setSlideField(sl.id, "project", e.target.value)}
                              />
                            </Field>
                            <Field label="“Zobacz projekt” opens the page of">
                              <select
                                className="adm-select"
                                value={sl.projectId && projects.some((p) => p.id === sl.projectId) ? sl.projectId : ""}
                                onChange={(e) => {
                                  const id = e.target.value;
                                  patchSlide(sl.id, (s) => {
                                    const { projectId: _old, ...rest } = s;
                                    return id ? { ...rest, projectId: id } : rest;
                                  });
                                }}
                              >
                                <option value="">No button</option>
                                {projects.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {projectName(p)}
                                    {!hasPage(p) ? " — no page yet" : p.hidden ? " — hidden" : ""}
                                  </option>
                                ))}
                              </select>
                            </Field>
                            {(() => {
                              const target = heroSlideProject(sl, projects);
                              if (!target) {
                                return (
                                  <p className="adm-hint adm-hint--tight">
                                    No project chosen: the slide has no “Zobacz projekt” button. Choose the project shown in
                                    this slide’s picture.
                                  </p>
                                );
                              }
                              if (hasPage(target) && !target.hidden) return null;
                              return (
                                <p className="adm-hint adm-hint--tight">
                                  {projectName(target)} {target.hidden ? "is hidden" : "has no page yet"}: the button stays
                                  hidden until the project has a visible page.
                                </p>
                              );
                            })()}
                            <Field label="Title">
                              <input
                                type="text"
                                value={t.title}
                                onChange={(e) => setSlideField(sl.id, "title", e.target.value)}
                              />
                            </Field>
                            <Field label="Description">
                              <textarea
                                rows={3}
                                value={t.description}
                                onChange={(e) => setSlideField(sl.id, "description", e.target.value)}
                              />
                            </Field>
                            <p className="adm-hint adm-hint--tight">
                              Three blocks with an icon. Click an icon to choose another one. A block with no caption and no text
                              is not shown. The icons are the same in every language.
                            </p>
                            {t.features.map((f, k) => {
                              const icon = sl.icons[k] ?? DEFAULT_HERO_ICONS[k];
                              const picking = iconPicker?.slide === sl.id && iconPicker.index === k;
                              return (
                                <div key={k} className="adm-feat-wrap">
                                  <div className="adm-feat">
                                    <button
                                      type="button"
                                      className={`adm-iconbtn ${picking ? "is-active" : ""}`}
                                      aria-expanded={picking}
                                      aria-label={`Block ${k + 1} icon: ${HERO_ICON_LABELS[icon]}. Change`}
                                      title="Change icon"
                                      onClick={() => setIconPicker(picking ? null : { slide: sl.id, index: k })}
                                    >
                                      <HeroIcon name={icon} />
                                    </button>
                                    <input
                                      type="text"
                                      value={f.title}
                                      placeholder="Caption"
                                      aria-label={`Block ${k + 1} caption`}
                                      onChange={(e) => setSlideFeature(sl.id, k, "title", e.target.value)}
                                    />
                                    <input
                                      type="text"
                                      value={f.text}
                                      placeholder="Short text"
                                      aria-label={`Block ${k + 1} text`}
                                      onChange={(e) => setSlideFeature(sl.id, k, "text", e.target.value)}
                                    />
                                  </div>
                                  {picking && (
                                    <div className="adm-iconpick" role="listbox" aria-label={`Block ${k + 1} icons`}>
                                      {HERO_ICON_NAMES.map((n) => (
                                        <button
                                          key={n}
                                          type="button"
                                          role="option"
                                          aria-selected={n === icon}
                                          aria-label={HERO_ICON_LABELS[n]}
                                          title={HERO_ICON_LABELS[n]}
                                          className={n === icon ? "is-selected" : ""}
                                          onClick={() => {
                                            setSlideIcon(sl.id, k, n);
                                            setIconPicker(null);
                                          }}
                                        >
                                          <HeroIcon name={n} />
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="adm-actions">
              <button
                type="button"
                className="adm-btn adm-btn--sm"
                onClick={addSlide}
                disabled={hero.slides.length >= HERO_MAX_SLIDES}
              >
                Add slide
              </button>
              {hero.slides.length >= HERO_MAX_SLIDES && <span className="adm-note">Maximum {HERO_MAX_SLIDES} slides</span>}
            </div>
          </section>

          {/* ---- Тексты ---- */}
          <section className="adm-group">
            <h3>Page texts</h3>
            <p className="adm-hint">
              The visible texts of the main screen are set per slide above. The title here and the image description are
              read by search engines and screen readers.
            </p>
            <div className="adm-tabs" role="tablist">
              {enabled.map((l) => (
                <button
                  key={l}
                  type="button"
                  role="tab"
                  aria-selected={l === current}
                  className={`adm-tab ${l === current ? "is-active" : ""}`}
                  onClick={() => setActiveLang(l)}
                >
                  {langLabel(l)}
                </button>
              ))}
            </div>

            {currentText && (
              <div className="adm-fields">
                <Field label="Line above the title">
                  <input
                    type="text"
                    value={currentText.eyebrow}
                    onChange={(e) => setText("eyebrow", e.target.value)}
                    placeholder="e.g. Architektura / Urbanistyka / Wnętrza"
                  />
                </Field>
                <Field label="Title, first line">
                  <input
                    type="text"
                    value={currentText.titleStart}
                    onChange={(e) => setText("titleStart", e.target.value)}
                    placeholder="e.g. Projektuję miejsca,"
                  />
                </Field>
                <Field label="Title, second line (italic, accent color)">
                  <input
                    type="text"
                    value={currentText.titleEm}
                    onChange={(e) => setText("titleEm", e.target.value)}
                    placeholder="e.g. na dłużej."
                  />
                </Field>
                <Field label="Short description">
                  <textarea
                    rows={4}
                    value={currentText.description}
                    onChange={(e) => setText("description", e.target.value)}
                  />
                </Field>
                <Field label="Image description (for screen readers)">
                  <input
                    type="text"
                    value={currentText.imageAlt}
                    onChange={(e) => setText("imageAlt", e.target.value)}
                  />
                </Field>
                <p className="adm-hint">
                  The line “Portfolio — year” updates by itself every year, nothing to edit there.
                </p>
              </div>
            )}
          </section>

          {/* ---- Фон ---- */}
          <section className="adm-group">
            <h3>Default image</h3>
            <p className="adm-hint">
              Used by slides without a picture of their own. If you leave it empty, the first slide's picture is used.
            </p>
            <div className="adm-main-image">
              {/* Как на странице: те же пропорции, что у вашего экрана, и тот же переход в цвет страницы снизу */}
              <div
                className="adm-thumb adm-thumb--hero"
                style={{ aspectRatio: String(aspect), width: Math.min(360, 320 * aspect), maxWidth: "100%" }}
              >
                {hero.image ? (
                  <>
                    <img
                      src={assetUrl(hero.image.url)}
                      alt=""
                      style={{ objectPosition: `${hero.image.x}% ${hero.image.y}%` }}
                    />
                    <span className="adm-ov adm-ov--herofade" />
                  </>
                ) : (
                  <span>No image</span>
                )}
              </div>
              <div className="adm-actions">
                <button type="button" className="adm-btn adm-btn--sm" onClick={() => chooseFile(DEFAULT_TARGET)}>
                  {hero.image ? "Replace file" : "Choose file"}
                </button>
                <button type="button" className="adm-btn adm-btn--sm" onClick={() => setUrlInput({ target: DEFAULT_TARGET, value: "" })}>
                  Use URL
                </button>
                {hero.image && (
                  <button
                    type="button"
                    className="adm-btn adm-btn--sm"
                    onClick={() =>
                      setIntake({
                        url: hero.image!.url,
                        editId: hero.image!.id,
                        x: hero.image!.x,
                        y: hero.image!.y,
                        target: DEFAULT_TARGET,
                      })
                    }
                  >
                    Adjust position
                  </button>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  pickFile(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>

            {urlBox(DEFAULT_TARGET)}

            <div className="adm-fields" style={{ marginTop: "1.25rem" }}>
              <Field label="Photo credit (shown as typed, bottom of the image)">
                <input
                  type="text"
                  value={hero.credit}
                  onChange={(e) => setHero((h) => ({ ...h, credit: e.target.value }))}
                  placeholder="e.g. Fot. Llewellyn De Belder / Unsplash"
                />
              </Field>
            </div>
          </section>

          {submitted && errors.length > 0 && (
            <ul className="adm-errors" role="alert">
              {errors.map((er) => (
                <li key={er}>{er}</li>
              ))}
            </ul>
          )}
        </form>
      </Modal>

      {intake && (
        <ImageFocusDialog
          key={`${intake.url}|${intake.editId ?? "new"}`}
          src={assetUrl(intake.url)}
          kind="hero"
          initial={{ x: intake.x, y: intake.y }}
          onApply={(x, y) => applyIntake(intake, x, y)}
          onCancel={() => cancelIntake(intake)}
        />
      )}
    </>
  );
}
