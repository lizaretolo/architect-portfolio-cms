import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { langLabel } from "../data/translations";
import { ImageFocusDialog } from "./ImageFocusDialog";
import { assetUrl } from "../utils/assets";
import { uid } from "./ids";
import { Modal } from "./Modal";
import {
  LANG_NAMES,
  LANGS,
  type AdminImage,
  type AdminProject,
  type GalleryLayout,
  type Lang,
  type ProjectText,
} from "./types";

interface Props {
  initial: AdminProject | null;
  /** Номер карточки на странице (с нуля): чётные по счёту карточки (2-я, 4-я…) вертикальные */
  position: number;
  onSave: (project: AdminProject) => void;
  onClose: () => void;
}

type Target = "main" | "gallery" | "card";

interface Intake {
  url: string;
  file?: File;
  target: Target;
  editId?: string;
  x: number;
  y: number;
}

const emptyText = (): ProjectText => ({ title: "", type: "", location: "", alt: "" });

const newProject = (): AdminProject => ({
  id: uid(),
  hidden: false,
  year: String(new Date().getFullYear()),
  credit: "",
  image: null,
  gallery: [],
  galleryLayout: "aligned",
  texts: { pl: emptyText() },
});

const LAYOUTS: { id: GalleryLayout; title: string; text: string }[] = [
  {
    id: "aligned",
    title: "Aligned",
    text: "Same-size thumbnails in neat columns, spread across the menu width. With an odd number the last row is centered.",
  },
  {
    id: "even",
    title: "Equal spacing",
    text: "Same-size thumbnails. The gap between them equals the gap to the menu edges.",
  },
  {
    id: "fill",
    title: "Stretch",
    text: "Thumbnails stretch to fill the whole menu width. Their shape changes a little with the screen width.",
  },
];

/** Маленькая схема раскладки на 5 картинок */
function LayoutPreview({ layout }: { layout: GalleryLayout }) {
  return (
    <span className={`adm-lp adm-lp--${layout}`} aria-hidden="true">
      <span className="adm-lp-row">
        <i />
        <i />
        <i />
      </span>
      <span className="adm-lp-row adm-lp-row--last">
        <i />
        <i />
      </span>
    </span>
  );
}

const pos = (img: AdminImage) => `${img.x}% ${img.y}%`;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function ProjectEditorModal({ initial, position, onSave, onClose }: Props) {
  const isNew = initial === null;
  const [project, setProject] = useState<AdminProject>(() => initial ?? newProject());
  const [activeLang, setActiveLang] = useState<Lang>(() => LANGS.find((l) => (initial ?? newProject()).texts[l]) ?? "pl");
  const [submitted, setSubmitted] = useState(false);
  const [queue, setQueue] = useState<Intake[]>([]);
  const [urlInput, setUrlInput] = useState<{ target: Target; value: string } | null>(null);
  const mainFile = useRef<HTMLInputElement>(null);
  const cardFile = useRef<HTMLInputElement>(null);
  // Карточка со своей картинкой. Иначе (по умолчанию) она показывает главную картинку проекта
  const [cardOwn, setCardOwn] = useState(() => !!initial?.cardImage);
  const galleryFile = useRef<HTMLInputElement>(null);

  const enabled = LANGS.filter((l) => project.texts[l]);
  const current: Lang | undefined = enabled.includes(activeLang) ? activeLang : enabled[0];
  const currentText = current ? project.texts[current] : undefined;

  // ---------- проверка ----------
  const errors: string[] = [];
  for (const l of enabled) {
    if (!project.texts[l]!.title.trim()) errors.push(`${langLabel(l)}: project name is required`);
  }
  if (!project.image) errors.push("Main image is required");
  if (cardOwn && !project.cardImage) errors.push("Card: choose its own picture or use the main image");

  // ---------- языки ----------
  function toggleLang(lang: Lang, on: boolean) {
    setProject((p) => {
      const texts = { ...p.texts };
      if (on) {
        // новый язык сразу заполняется текстом первого языка, чтобы его осталось перевести
        const source = LANGS.map((l) => texts[l]).find(Boolean);
        texts[lang] = source ? { ...source } : emptyText();
      } else {
        if (Object.keys(texts).length <= 1) return p;
        delete texts[lang];
      }
      return { ...p, texts };
    });
    if (on) setActiveLang(lang);
  }

  function setText(field: keyof ProjectText, value: string) {
    if (!current) return;
    setProject((p) => ({
      ...p,
      texts: { ...p.texts, [current]: { ...p.texts[current]!, [field]: value } },
    }));
  }

  // ---------- картинки ----------
  function pickFiles(target: Target, files: FileList | null) {
    if (!files || files.length === 0) return;
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    const chosen = target === "gallery" ? list : list.slice(0, 1);
    const items: Intake[] = chosen.map((f) => ({
      url: URL.createObjectURL(f),
      file: f,
      target,
      x: 50,
      y: 50,
    }));
    setQueue((q) => [...q, ...items]);
  }

  function addByUrl() {
    if (!urlInput) return;
    const value = urlInput.value.trim();
    if (!/^(https?:\/\/|\/)/i.test(value)) return;
    setQueue((q) => [...q, { url: value, target: urlInput.target, x: 50, y: 50 }]);
    setUrlInput(null);
  }

  function adjust(target: Target, img: AdminImage) {
    setQueue((q) => [...q, { url: img.url, target, editId: img.id, x: img.x, y: img.y }]);
  }

  function applyIntake(cur: Intake, x: number, y: number) {
    if (cur.editId) {
      // меняем только точку фокуса существующей картинки
      setProject((p) =>
        cur.target === "main"
          ? { ...p, image: p.image ? { ...p.image, x, y } : p.image }
          : cur.target === "card"
            ? { ...p, cardImage: p.cardImage ? { ...p.cardImage, x, y } : p.cardImage }
            : { ...p, gallery: p.gallery.map((g) => (g.id === cur.editId ? { ...g, x, y } : g)) }
      );
    } else {
      const img: AdminImage = { id: uid(), url: cur.url, file: cur.file, x, y };
      setProject((p) =>
        cur.target === "main"
          ? { ...p, image: img }
          : cur.target === "card"
            ? { ...p, cardImage: img }
            : { ...p, gallery: [...p.gallery, img] }
      );
    }
    setQueue((q) => q.slice(1));
  }

  function cancelIntake(cur: Intake) {
    if (cur.file && !cur.editId) URL.revokeObjectURL(cur.url);
    setQueue((q) => q.slice(1));
  }

  function removeGallery(id: string) {
    setProject((p) => ({ ...p, gallery: p.gallery.filter((g) => g.id !== id) }));
  }

  function moveGallery(id: string, dir: -1 | 1) {
    setProject((p) => {
      const list = [...p.gallery];
      const i = list.findIndex((g) => g.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return p;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...p, gallery: list };
    });
  }

  // ---------- сохранение окна ----------
  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (queue.length > 0) return;
    if (errors.length > 0) {
      setSubmitted(true);
      return;
    }
    const texts: Partial<Record<Lang, ProjectText>> = {};
    for (const l of enabled) {
      const t = project.texts[l]!;
      texts[l] = {
        title: t.title.trim(),
        type: t.type.trim(),
        location: t.location.trim(),
        alt: t.alt.trim(),
      };
    }
    onSave({
      ...project,
      texts,
      year: project.year.trim(),
      credit: project.credit.trim(),
      cardImage: cardOwn ? project.cardImage ?? null : null,
    });
  }

  const intake = queue[0];

  return (
    <>
      <Modal
        title={isNew ? "Add project" : "Edit project"}
        onClose={onClose}
        changes={[project, cardOwn]}
        wide
        footer={
          <>
            <button type="button" className="adm-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" form="adm-project-form" className="adm-btn adm-btn--solid">
              {isNew ? "Add project" : "Apply changes"}
            </button>
          </>
        }
      >
        <form id="adm-project-form" className="adm-form" onSubmit={handleSubmit} noValidate>
          {/* ---- Языки ---- */}
          <section className="adm-group">
            <h3>Languages</h3>
            <p className="adm-hint">
              Tick the languages this project is translated into. If a visitor's language is missing, the site
              shows PL, then EN, then UK.
            </p>
            <div className="adm-chips">
              {LANGS.map((l) => {
                const on = !!project.texts[l];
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

          {/* ---- Тексты по языкам ---- */}
          <section className="adm-group">
            <h3>Texts</h3>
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
                <Field label="Project name">
                  <input
                    type="text"
                    value={currentText.title}
                    onChange={(e) => setText("title", e.target.value)}
                    placeholder="e.g. Willa Nad Narwią"
                  />
                </Field>
                <Field label="Project type">
                  <input
                    type="text"
                    value={currentText.type}
                    onChange={(e) => setText("type", e.target.value)}
                    placeholder="e.g. Residential architecture"
                  />
                </Field>
                <Field label="City">
                  <input
                    type="text"
                    value={currentText.location}
                    onChange={(e) => setText("location", e.target.value)}
                    placeholder="e.g. Warsaw"
                  />
                </Field>
                <Field label="Image description (for screen readers)">
                  <input
                    type="text"
                    value={currentText.alt}
                    onChange={(e) => setText("alt", e.target.value)}
                  />
                </Field>
              </div>
            )}
          </section>

          {/* ---- Общие поля ---- */}
          <section className="adm-group">
            <h3>General</h3>
            <div className="adm-fields adm-fields--2">
              <Field label="Year (same for all languages)">
                <input
                  type="text"
                  inputMode="numeric"
                  value={project.year}
                  onChange={(e) => setProject((p) => ({ ...p, year: e.target.value }))}
                />
              </Field>
              <Field label="Photo credit (shown as typed)">
                <input
                  type="text"
                  value={project.credit}
                  onChange={(e) => setProject((p) => ({ ...p, credit: e.target.value }))}
                  placeholder="e.g. Fot. Jan Kowalski"
                />
              </Field>
            </div>
            <label className="adm-check">
              <input
                type="checkbox"
                checked={project.hidden}
                onChange={(e) => setProject((p) => ({ ...p, hidden: e.target.checked }))}
              />
              <span>Hidden (visible only to you in edit mode)</span>
            </label>
          </section>

          {/* ---- Главная картинка ---- */}
          <section className="adm-group">
            <h3>Main image</h3>
            <p className="adm-hint">
              The main photo of the project: it is shown on the card, on the cover of the project page and on home page slides
              of this project (unless the card, the cover or a slide has its own picture). One picture everywhere makes the
              transitions between them smooth.
            </p>
            <div className="adm-main-image">
              {/* Рамка с теми же пропорциями, что у карточки на странице */}
              <div
                className="adm-thumb adm-thumb--main"
                style={{
                  aspectRatio: position % 2 === 1 ? "1 / 1.15" : "1.45 / 1",
                  maxWidth: position % 2 === 1 ? 230 : 280,
                }}
              >
                {project.image ? (
                  <img src={assetUrl(project.image.url)} alt="" style={{ objectPosition: pos(project.image) }} />
                ) : (
                  <span>No image</span>
                )}
              </div>
              <div className="adm-actions">
                <button type="button" className="adm-btn adm-btn--sm" onClick={() => mainFile.current?.click()}>
                  {project.image ? "Replace file" : "Choose file"}
                </button>
                <button
                  type="button"
                  className="adm-btn adm-btn--sm"
                  onClick={() => setUrlInput({ target: "main", value: "" })}
                >
                  Use URL
                </button>
                {project.image && (
                  <button
                    type="button"
                    className="adm-btn adm-btn--sm"
                    onClick={() => adjust("main", project.image!)}
                  >
                    Adjust position
                  </button>
                )}
              </div>
              <input
                ref={mainFile}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  pickFiles("main", e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
          </section>

          {/* ---- Картинка карточки на главной ---- */}
          <section className="adm-group">
            <h3>Card on the home page</h3>
            <div className="adm-choice" role="radiogroup" aria-label="Card picture">
              <label className={`adm-choice-item ${!cardOwn ? "is-on" : ""}`}>
                <input type="radio" name="card-image" checked={!cardOwn} onChange={() => setCardOwn(false)} />
                <span className="adm-choice-thumb">
                  {project.image ? (
                    <img src={assetUrl(project.image.url)} alt="" style={{ objectPosition: pos(project.image) }} />
                  ) : (
                    <span>No main image</span>
                  )}
                </span>
                <span>
                  <b>Main image (default)</b>
                  <small>The card shows the main image: opening the project page is one smooth picture.</small>
                </span>
              </label>
              <label className={`adm-choice-item ${cardOwn ? "is-on" : ""}`}>
                <input type="radio" name="card-image" checked={cardOwn} onChange={() => setCardOwn(true)} />
                <span className="adm-choice-thumb">
                  {project.cardImage ? (
                    <img src={assetUrl(project.cardImage.url)} alt="" style={{ objectPosition: pos(project.cardImage) }} />
                  ) : (
                    <span>Choose below</span>
                  )}
                </span>
                <span>
                  <b>Own card picture</b>
                  <small>Only for the card. Opening the project blends it into the main image of the page cover.</small>
                </span>
              </label>
            </div>
            {cardOwn && (
              <div className="adm-main-image">
                <div
                  className="adm-thumb adm-thumb--main"
                  style={{
                    aspectRatio: position % 2 === 1 ? "1 / 1.15" : "1.45 / 1",
                    maxWidth: position % 2 === 1 ? 230 : 280,
                  }}
                >
                  {project.cardImage ? (
                    <img src={assetUrl(project.cardImage.url)} alt="" style={{ objectPosition: pos(project.cardImage) }} />
                  ) : (
                    <span>No image</span>
                  )}
                </div>
                <div className="adm-actions">
                  <button type="button" className="adm-btn adm-btn--sm" onClick={() => cardFile.current?.click()}>
                    {project.cardImage ? "Replace file" : "Choose file"}
                  </button>
                  <button type="button" className="adm-btn adm-btn--sm" onClick={() => setUrlInput({ target: "card", value: "" })}>
                    Use URL
                  </button>
                  {project.cardImage && (
                    <button type="button" className="adm-btn adm-btn--sm" onClick={() => adjust("card", project.cardImage!)}>
                      Adjust position
                    </button>
                  )}
                </div>
                <input
                  ref={cardFile}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    pickFiles("card", e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>
            )}
          </section>

          {/* ---- Галерея (меню с маленькими картинками) ---- */}
          <section className="adm-group">
            <h3>Gallery menu (small images)</h3>
            <p className="adm-hint">Shown when hovering a project. Looks best with 4, 6 or 8 images.</p>

            <div className="adm-layouts" role="radiogroup" aria-label="Gallery layout">
              {LAYOUTS.map((opt) => (
                <label key={opt.id} className={`adm-layout ${project.galleryLayout === opt.id ? "is-on" : ""}`}>
                  <input
                    type="radio"
                    name="gallery-layout"
                    checked={project.galleryLayout === opt.id}
                    onChange={() => setProject((p) => ({ ...p, galleryLayout: opt.id }))}
                  />
                  <LayoutPreview layout={opt.id} />
                  <b>{opt.title}</b>
                  <span>{opt.text}</span>
                </label>
              ))}
            </div>

            <div className="adm-gallery">
              {project.gallery.map((g, i) => (
                <div key={g.id} className="adm-gitem">
                  <div
                    className="adm-thumb"
                    style={{ aspectRatio: project.galleryLayout === "fill" ? "1.8 / 1" : "1.5 / 1" }}
                  >
                    <img src={assetUrl(g.url)} alt="" style={{ objectPosition: pos(g) }} />
                  </div>
                  <div className="adm-gitem-actions">
                    <button
                      type="button"
                      className="adm-mini"
                      onClick={() => moveGallery(g.id, -1)}
                      disabled={i === 0}
                      aria-label="Move left"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      className="adm-mini"
                      onClick={() => moveGallery(g.id, 1)}
                      disabled={i === project.gallery.length - 1}
                      aria-label="Move right"
                    >
                      →
                    </button>
                    <button type="button" className="adm-mini" onClick={() => adjust("gallery", g)}>
                      Position
                    </button>
                    <button type="button" className="adm-mini adm-mini--danger" onClick={() => removeGallery(g.id)}>
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="adm-actions">
              <button type="button" className="adm-btn adm-btn--sm" onClick={() => galleryFile.current?.click()}>
                Add files
              </button>
              <button
                type="button"
                className="adm-btn adm-btn--sm"
                onClick={() => setUrlInput({ target: "gallery", value: "" })}
              >
                Add by URL
              </button>
            </div>
            <input
              ref={galleryFile}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                pickFiles("gallery", e.target.files);
                e.target.value = "";
              }}
            />
          </section>

          {urlInput && (
            <div className="adm-urlbox">
              <input
                type="text"
                autoFocus
                value={urlInput.value}
                placeholder="https://… or /uploads/…"
                onChange={(e) => setUrlInput({ ...urlInput, value: e.target.value })}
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
          )}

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
          kind={intake.target === "card" ? "main" : intake.target}
          initial={{ x: intake.x, y: intake.y }}
          galleryLayout={project.galleryLayout}
          onApply={(x, y) => applyIntake(intake, x, y)}
          onCancel={() => cancelIntake(intake)}
        />
      )}
    </>
  );
}
