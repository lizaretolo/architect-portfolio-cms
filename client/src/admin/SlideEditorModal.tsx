import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { langLabel } from "../data/translations";
import { BLOCK_ROLES, getLayout, LAYOUT_GROUPS, layoutGroup, type BlockField, type OptionDef } from "../projectPage/layouts/registry";
import { LayoutPicker } from "./LayoutPicker";
import {
  DECOR_ORDER_KEY,
  DECOR_ORDER_MAX,
  DECOR_ORDER_MIN,
  decorOrder,
  imageKey,
  imageKeySet,
  NO_HOVER_KEY,
  NO_ICON_KEY,
} from "../projectPage/resolve";
import type { BlockRole, BlockText, Magnify, Slide, SlideImage, SlideImageText, TextBlock } from "../projectPage/types";
import { AnimField, BackgroundField, DecorField, DividersField, TextLookField } from "./SlideLookFields";
import { DECOR_KEYS, withOption } from "../projectPage/slideLook";
import { assetUrl } from "../utils/assets";
import { ImageFocusDialog } from "./ImageFocusDialog";
import { uid } from "./ids";
import { LayoutScheme } from "./LayoutScheme";
import { Modal } from "./Modal";
import { changeLayout, hiddenContent, isCover, newBlock, newSlide, toSlideImage } from "./pageOps";
import type { AdminImage, AdminProject, Lang } from "./types";

interface Props {
  project: AdminProject;
  /** null: новый слайд */
  initial: Slide | null;
  /** Языки страницы: тексты слайда заполняются для них */
  langs: Lang[];
  onSave: (slide: Slide) => void;
  onClose: () => void;
}

interface Intake {
  url: string;
  file?: File;
  /** Есть: меняем точку фокуса существующей картинки */
  editId?: string;
  x: number;
  y: number;
}

const SLIDE_TABS = [
  { id: "content", label: "Content" },
  { id: "style", label: "Style" },
  { id: "zoom", label: "Zoom" },
] as const;

// «lens» из прежних версий редактора работает как «both»: лупа есть только внутри окна-карусели
const MAGNIFY_OPTIONS: { id: Magnify; label: string; hint: string }[] = [
  { id: "none", label: "None", hint: "The images are not clickable." },
  {
    id: "viewer",
    label: "Viewer",
    hint: "A click opens the image carousel (like the gallery on the home page): the image flies to the center, the previous and next ones stand at the sides. Browsing with arrows, keys, the wheel or a swipe. On phones two fingers or a double tap zoom in.",
  },
  {
    id: "both",
    label: "Viewer + lens",
    hint: "The same carousel. Images with the lens get a magnifier icon at the bottom left: a second click on the image in the carousel turns on a round magnifier that follows the mouse, the mouse wheel makes it stronger or weaker (×1.5–×8, only while the image is open; the strength below is the starting one), the next click turns it off. Phones have no lens: two fingers or a double tap zoom in.",
  },
];
const magnifyShown = (m: Magnify): Magnify => (m === "lens" ? "both" : m);

const EMPTY_BLOCK: BlockText = { title: "", body: "" };
const EMPTY_IMAGE: SlideImageText = { title: "", caption: "", alt: "" };
const pos = (img: { x: number; y: number }) => `${img.x}% ${img.y}%`;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

/** Подпись значения опции: natural → Natural, 4:3 → 4:3 */
const valueLabel = (v: string | number) => {
  const s = String(v);
  return /^[a-z]/.test(s) ? s[0].toUpperCase() + s.slice(1) : s;
};

function TextInput({ field, value, onChange }: { field: BlockField; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={field.label}>
      {field.multiline ? (
        <textarea rows={5} value={value} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input type="text" value={value} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  );
}

/** Размеры оригинала картинки: страница не прыгает, пока картинка грузится, и работает форма «Natural» */
function measure(url: string, done: (w: number, h: number) => void) {
  const img = new Image();
  img.onload = () => {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) done(img.naturalWidth, img.naturalHeight);
  };
  img.src = assetUrl(url);
}

export function SlideEditorModal({ project, initial, langs, onSave, onClose }: Props) {
  const isNew = initial === null;
  // Недостающие блоки раскладки добавляются сразу, чтобы у каждого поля формы было место в данных
  const [slide, setSlide] = useState<Slide>(() =>
    initial ? changeLayout(initial, initial.layout, langs) : newSlide("media-text", langs),
  );
  const [lang, setLang] = useState<Lang>(langs[0] ?? "pl");
  const [queue, setQueue] = useState<Intake[]>([]);
  const [urlInput, setUrlInput] = useState<string | null>(null);
  const [details, setDetails] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  // Окно выбора раскладки. У нового слайда оно открывается сразу: сначала шаблон, потом содержимое
  const [layoutPicker, setLayoutPicker] = useState(isNew);
  const [layoutChosen, setLayoutChosen] = useState(!isNew);
  // Вкладки окна: содержимое, вид (фон, разделители, декор, анимация), увеличение картинок
  const [tab, setTab] = useState<"content" | "style" | "zoom">("content");
  const fileRef = useRef<HTMLInputElement>(null);

  const layout = getLayout(slide.layout);
  const known = layout.id !== "fallback";
  // Первый экран: раскладку не меняем, остальные слайды не могут стать первым экраном
  const cover = isCover(slide);
  // Первый экран со своей картинкой. Без неё (по умолчанию) показывается главная картинка проекта
  const [coverOwn, setCoverOwn] = useState(() => !!initial && isCover(initial) && initial.images.length > 0);
  function chooseMainImage() {
    setCoverOwn(false);
    setDetails(null);
    patch((s) => ({ ...s, images: [] }));
  }
  const maxImages = known ? layout.images.max : 99;
  const showImages = maxImages > 0 || slide.images.length > 0;
  const hidden = hiddenContent(slide);
  const firstLang = langs[0];
  const projectImages = [project.image, ...project.gallery].filter((x): x is AdminImage => !!x);
  const defaultCredit = project.page?.defaultCredit || project.credit;

  // у старых картинок могут быть не известны размеры: узнаём их один раз при открытии
  useEffect(() => {
    for (const img of slide.images) if (!img.w || !img.h) measure(img.url, (w, h) => setImageSize(img.id, w, h));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- общее ----------
  const patch = (fn: (s: Slide) => Slide) => setSlide(fn);

  function setImageSize(id: string, w: number, h: number) {
    patch((s) => ({ ...s, images: s.images.map((i) => (i.id === id ? { ...i, w, h } : i)) }));
  }

  /** Опция слайда; undefined удаляет ключ (обычное значение не храним: сервер принимает не больше 30 опций) */
  function setOpt(key: string, value: string | number | undefined) {
    patch((s) => ({ ...s, options: withOption(s.options, key, value) }));
  }

  function setOption(def: OptionDef, value: string | number) {
    patch((s) => ({ ...s, options: { ...s.options, [def.key]: value } }));
  }

  function removeHidden() {
    const roles = new Set(layout.blocks.map((b) => b.role));
    const single = new Set(layout.blocks.filter((b) => !b.multiple).map((b) => b.role));
    const seen = new Set<BlockRole>();
    patch((s) => ({
      ...s,
      images: s.images.slice(0, layout.images.max),
      blocks: s.blocks.filter((b) => {
        if (!roles.has(b.role)) return false;
        if (!single.has(b.role)) return true;
        if (seen.has(b.role)) return false;
        seen.add(b.role);
        return true;
      }),
    }));
  }

  // ---------- картинки ----------
  function addImage(src: AdminImage) {
    const base = toSlideImage(src, langs);
    // У первого экрана одна картинка: новая заменяет прежнюю. Если у слайда включена лупа, она есть и у новой картинки
    patch((s) => {
      const img = s.magnify === "lens" || s.magnify === "both" ? { ...base, lens: true } : base;
      return { ...s, images: isCover(s) ? [img] : [...s.images, img] };
    });
    const img = base;
    measure(img.url, (w, h) => setImageSize(img.id, w, h));
  }

  function pickFiles(files: FileList | null) {
    if (!files) return;
    const items = Array.from(files)
      .filter((f) => f.type.startsWith("image/") && f.type !== "image/svg+xml")
      .map((f) => ({ url: URL.createObjectURL(f), file: f, x: 50, y: 50 }));
    setQueue((q) => [...q, ...items]);
  }

  function addByUrl() {
    const value = (urlInput ?? "").trim();
    if (!/^(https?:\/\/|\/uploads\/)/i.test(value)) return;
    setQueue((q) => [...q, { url: value, x: 50, y: 50 }]);
    setUrlInput(null);
  }

  function applyIntake(cur: Intake, x: number, y: number) {
    if (cur.editId) {
      patch((s) => ({ ...s, images: s.images.map((i) => (i.id === cur.editId ? { ...i, x, y } : i)) }));
    } else {
      addImage({ id: uid(), url: cur.url, file: cur.file, x, y });
    }
    setQueue((q) => q.slice(1));
  }

  function cancelIntake(cur: Intake) {
    if (cur.file && !cur.editId) URL.revokeObjectURL(cur.url);
    setQueue((q) => q.slice(1));
  }

  function moveImage(id: string, dir: -1 | 1) {
    patch((s) => {
      const list = [...s.images];
      const i = list.findIndex((g) => g.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return s;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...s, images: list };
    });
  }

  function removeImage(id: string) {
    patch((s) => ({ ...s, images: s.images.filter((g) => g.id !== id) }));
    if (details === id) setDetails(null);
  }

  function patchImage(id: string, fn: (img: SlideImage) => SlideImage) {
    patch((s) => ({ ...s, images: s.images.map((i) => (i.id === id ? fn(i) : i)) }));
  }

  function setImageText(id: string, field: keyof SlideImageText, value: string) {
    patchImage(id, (img) => ({
      ...img,
      texts: { ...img.texts, [lang]: { ...EMPTY_IMAGE, ...img.texts[lang], [field]: value } },
    }));
  }

  // ---------- текстовые блоки ----------
  function setBlockText(id: string, field: keyof BlockText, value: string) {
    patch((s) => ({
      ...s,
      blocks: s.blocks.map((b) =>
        b.id === id ? { ...b, texts: { ...b.texts, [lang]: { ...EMPTY_BLOCK, ...b.texts[lang], [field]: value } } } : b,
      ),
    }));
  }

  function addBlock(role: BlockRole) {
    patch((s) => ({ ...s, blocks: [...s.blocks, newBlock(role, langs)] }));
  }

  function removeBlock(id: string) {
    patch((s) => ({ ...s, blocks: s.blocks.filter((b) => b.id !== id) }));
  }

  /** Меняем местами с ближайшим блоком той же роли (порядок остальных не трогаем) */
  function moveBlock(id: string, dir: -1 | 1) {
    patch((s) => {
      const list = [...s.blocks];
      const i = list.findIndex((b) => b.id === id);
      if (i < 0) return s;
      let j = i + dir;
      while (j >= 0 && j < list.length && list[j].role !== list[i].role) j += dir;
      if (j < 0 || j >= list.length) return s;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...s, blocks: list };
    });
  }

  // ---------- меню ----------
  const headingTitle = (l: Lang) => slide.blocks.find((b) => b.role === "heading")?.texts[l]?.title.trim() ?? "";

  function setMenuEnabled(on: boolean) {
    patch((s) => ({ ...s, menu: { enabled: on, label: s.menu?.label ?? {} } }));
  }

  function setMenuLabel(value: string) {
    patch((s) => ({ ...s, menu: { enabled: s.menu?.enabled ?? true, label: { ...s.menu?.label, [lang]: value } } }));
  }

  // ---------- языки ----------
  /** Пустые поля выбранного языка заполняются текстом первого языка страницы (чтобы осталось перевести) */
  function fillFromFirst() {
    if (!firstLang || firstLang === lang) return;
    const pick = <T extends object>(own: T | undefined, src: T | undefined, empty: T): T => {
      const out = { ...empty, ...own } as Record<string, string>;
      const from = (src ?? {}) as Record<string, string>;
      for (const k of Object.keys(empty)) if (!out[k]?.trim() && from[k]) out[k] = from[k];
      return out as T;
    };
    patch((s) => ({
      ...s,
      blocks: s.blocks.map((b) => ({
        ...b,
        texts: { ...b.texts, [lang]: pick(b.texts[lang], b.texts[firstLang], EMPTY_BLOCK) },
      })),
      images: s.images.map((i) => ({
        ...i,
        texts: { ...i.texts, [lang]: pick(i.texts[lang], i.texts[firstLang], EMPTY_IMAGE) },
      })),
      menu: s.menu
        ? { ...s.menu, label: { ...s.menu.label, [lang]: s.menu.label[lang]?.trim() || s.menu.label[firstLang] || "" } }
        : s.menu,
    }));
  }

  // ---------- сохранение ----------
  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (queue.length > 0) return;
    let out = slide;
    // Пункт меню без подписи не показывается: подставляем заголовок слайда
    if (out.menu?.enabled) {
      const label = { ...out.menu.label };
      for (const l of langs) if (!label[l]?.trim() && headingTitle(l)) label[l] = headingTitle(l);
      out = { ...out, menu: { ...out.menu, label } };
    }
    onSave(out);
  }

  const intake = queue[0];
  const openImage = slide.images.find((i) => i.id === details) ?? null;
  const menuOn = !!slide.menu?.enabled;
  const menuMissing = menuOn && langs.some((l) => !slide.menu?.label[l]?.trim() && !headingTitle(l));

  // ---------- вид слайда ----------
  // «До / после» и подобные раскладки картинки не увеличивают: их двигают мышью
  const zoomable = !cover && maxImages > 0 && !layout.noZoom;
  const lensOn = slide.magnify === "lens" || slide.magnify === "both";
  const viewerOn = slide.magnify !== "none";

  function setMagnify(m: Magnify) {
    patch((s) => {
      const wantsLens = m === "lens" || m === "both";
      // Лупу включили, а ни у одной картинки её нет: включаем у всех (выключить можно по одной)
      const images = wantsLens && !s.images.some((i) => i.lens) ? s.images.map((i) => ({ ...i, lens: true })) : s.images;
      return { ...s, magnify: m, images };
    });
  }

  const styleTab = (
    <>
      <section className="adm-group">
        <h3>Background</h3>
        {cover ? (
          <p className="adm-hint">The cover is filled by its image, so it has no background of its own.</p>
        ) : (
          <BackgroundField
            value={slide.background}
            onChange={(background) => patch((s) => ({ ...s, background }))}
            images={projectImages}
            noneHint="Transparent: the page background shows through."
          />
        )}
      </section>

      {!cover && (
        <section className="adm-group">
          <h3>Text and spacing</h3>
          <TextLookField options={slide.options} onOption={setOpt} hasText={layout.blocks.length > 0} />
        </section>
      )}

      <section className="adm-group">
        <h3>Dividers</h3>
        <DividersField value={slide.dividers ?? []} onChange={(dividers) => patch((s) => ({ ...s, dividers }))} />
      </section>

      <section className="adm-group">
        <h3>Decorative drawing</h3>
        {cover ? (
          <p className="adm-hint">
            The cover has no decorative drawing: drawings never cover the main image. Drawings of the other slides go under the
            cover if they reach it.
          </p>
        ) : (
          <DecorField
            value={slide.decor}
            onChange={(decor) =>
              patch((s) => {
                if (decor) return { ...s, decor };
                // Рисунок убрали: номер слоя и настройки рисунка тоже не нужны
                const options = { ...s.options };
                delete options[DECOR_ORDER_KEY];
                for (const k of DECOR_KEYS) delete options[k];
                return { ...s, decor: null, options };
              })
            }
            layout={slide.layout}
            images={projectImages}
            order={decorOrder(slide)}
            orderMin={DECOR_ORDER_MIN}
            orderMax={DECOR_ORDER_MAX}
            onOrder={(n) => patch((s) => ({ ...s, options: { ...s.options, [DECOR_ORDER_KEY]: n } }))}
            options={slide.options}
            onOption={setOpt}
          />
        )}
      </section>

      <section className="adm-group">
        <h3>Appearance animation</h3>
        {cover ? (
          <p className="adm-hint">
            The cover has no appearance animation: it appears with the image transition from the home page.
          </p>
        ) : (
          <AnimField value={slide.anim} onChange={(anim) => patch((s) => ({ ...s, anim }))} layout={slide.layout} />
        )}
      </section>
    </>
  );

  const shownImages = slide.images.slice(0, maxImages);
  // Приближение при наведении и кружок «развернуть»: в опциях слайда списки картинок, у которых это выключено
  // (projectPage/resolve.ts: NO_HOVER_KEY, NO_ICON_KEY, imageKey — сервер новых полей картинки не знает)
  const offFor = (key: string, id: string) => imageKeySet(slide, key).has(imageKey(id));
  function setOff(key: string, ids: string[], off: boolean) {
    patch((s) => {
      const set = imageKeySet(s, key);
      for (const id of ids) {
        if (off) set.add(imageKey(id));
        else set.delete(imageKey(id));
      }
      // Ключи удалённых картинок не храним
      const existing = new Set(s.images.map((im) => imageKey(im.id)));
      const list = [...set].filter((k) => existing.has(k));
      const options = { ...s.options };
      if (list.length) options[key] = list.join(",");
      else delete options[key];
      return { ...s, options };
    });
  }

  const zoomTab = (
    <>
      <section className="adm-group">
        <h3>Image zoom</h3>
        <div className="adm-seg" role="radiogroup" aria-label="Image zoom">
          {MAGNIFY_OPTIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={magnifyShown(slide.magnify) === o.id}
              className={`adm-seg-btn ${magnifyShown(slide.magnify) === o.id ? "is-on" : ""}`}
              onClick={() => setMagnify(o.id)}
            >
              {o.label}
            </button>
          ))}
        </div>
        <p className="adm-hint adm-hint--tight">{MAGNIFY_OPTIONS.find((o) => o.id === magnifyShown(slide.magnify))?.hint}</p>

        {lensOn && (
          <div className="adm-options" style={{ marginTop: "1rem" }}>
            <div className="adm-option">
              <span className="adm-option-label">Lens strength for all images</span>
              <span className="adm-range">
                <input
                  type="range"
                  min={1.5}
                  max={6}
                  step={0.5}
                  aria-label="Lens strength for all images"
                  value={shownImages[0]?.lensStrength ?? 2.5}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    patch((s) => ({ ...s, images: s.images.map((i) => ({ ...i, lensStrength: v })) }));
                  }}
                />
                <small>×{shownImages[0]?.lensStrength ?? 2.5}</small>
              </span>
            </div>
          </div>
        )}
      </section>

      {slide.magnify !== "none" && shownImages.length > 0 && (
        <section className="adm-group">
          <h3>On hover / touch</h3>
          <div className="adm-options">
            {[
              { key: NO_HOVER_KEY, label: "Zoom in a little" },
              { key: NO_ICON_KEY, label: "“Open” icon" },
            ].map(({ key, label }) => {
              const on = shownImages.filter((im) => !offFor(key, im.id)).length;
              return (
                <div key={key} className="adm-option">
                  <span className="adm-option-label">
                    {label} · {on === shownImages.length ? "all images" : on === 0 ? "no images" : `${on} of ${shownImages.length}`}
                  </span>
                  <div className="adm-seg" role="group" aria-label={label}>
                    <button
                      type="button"
                      className={`adm-seg-btn ${on === shownImages.length ? "is-on" : ""}`}
                      onClick={() => setOff(key, shownImages.map((im) => im.id), false)}
                    >
                      All images
                    </button>
                    <button
                      type="button"
                      className={`adm-seg-btn ${on === 0 ? "is-on" : ""}`}
                      onClick={() => setOff(key, shownImages.map((im) => im.id), true)}
                    >
                      None
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="adm-hint adm-hint--tight">
            Zoom in a little: the image slightly grows under the mouse pointer; on phones, while it is in the middle of the
            screen. “Open” icon: the round icon in the corner that shows the image opens in the viewer (on phones it
            appears while the finger is on the image). Both only change the look: the viewer still opens on click. Set them
            for each image below.
          </p>
        </section>
      )}

      {slide.magnify !== "none" && shownImages.length > 0 && (
        <section className="adm-group">
          <h3>Per image</h3>
          <div className="adm-zoom-list">
            {shownImages.map((img, i) => (
              <div key={img.id} className="adm-zoom-item">
                <span className="adm-zoom-thumb">
                  <img src={assetUrl(img.url)} alt="" style={{ objectPosition: pos(img) }} />
                  <small>{i + 1}</small>
                </span>
                {viewerOn && (
                  <label className="adm-check adm-check--tight">
                    <input
                      type="checkbox"
                      checked={img.viewer.on}
                      onChange={(e) => patchImage(img.id, (x) => ({ ...x, viewer: { ...x.viewer, on: e.target.checked } }))}
                    />
                    <span>In the viewer</span>
                  </label>
                )}
                {viewerOn && img.viewer.on && (
                  <label className="adm-field adm-zoom-group">
                    <span>Viewer group</span>
                    <input
                      type="text"
                      maxLength={40}
                      value={img.viewer.group}
                      placeholder="this slide"
                      onChange={(e) =>
                        patchImage(img.id, (x) => ({
                          ...x,
                          viewer: { ...x.viewer, group: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "") },
                        }))
                      }
                    />
                  </label>
                )}
                <label className="adm-check adm-check--tight">
                  <input
                    type="checkbox"
                    checked={!offFor(NO_HOVER_KEY, img.id)}
                    onChange={(e) => setOff(NO_HOVER_KEY, [img.id], !e.target.checked)}
                  />
                  <span>Zoom in a little</span>
                </label>
                <label className="adm-check adm-check--tight">
                  <input
                    type="checkbox"
                    checked={!offFor(NO_ICON_KEY, img.id)}
                    onChange={(e) => setOff(NO_ICON_KEY, [img.id], !e.target.checked)}
                  />
                  <span>“Open” icon</span>
                </label>
                {lensOn && (
                  <label className="adm-check adm-check--tight">
                    <input
                      type="checkbox"
                      checked={img.lens}
                      onChange={(e) => patchImage(img.id, (x) => ({ ...x, lens: e.target.checked }))}
                    />
                    <span>Lens</span>
                  </label>
                )}
                {lensOn && img.lens && (
                  <span className="adm-range">
                    <input
                      type="range"
                      min={1.5}
                      max={8}
                      step={0.5}
                      aria-label={`Lens strength, image ${i + 1}`}
                      value={img.lensStrength}
                      onChange={(e) => patchImage(img.id, (x) => ({ ...x, lensStrength: Number(e.target.value) }))}
                    />
                    <small>×{img.lensStrength}</small>
                  </span>
                )}
              </div>
            ))}
          </div>
          {viewerOn && (
            <p className="adm-hint adm-hint--tight">
              Images with the same group name (on any slide of the page) are browsed together in the viewer. Empty: only the
              images of this slide. Letters, digits, “-” and “_”.
            </p>
          )}
        </section>
      )}
    </>
  );

  const blockFields = (b: TextBlock) => {
    const def = BLOCK_ROLES[b.role];
    const t = b.texts[lang] ?? EMPTY_BLOCK;
    return (
      <>
        {def.title && <TextInput field={def.title} value={t.title} onChange={(v) => setBlockText(b.id, "title", v)} />}
        {def.body && <TextInput field={def.body} value={t.body} onChange={(v) => setBlockText(b.id, "body", v)} />}
      </>
    );
  };

  return (
    <>
      <Modal
        title={isNew ? "Add slide" : "Edit slide"}
        onClose={onClose}
        // размеры картинок узнаются сами после открытия — это не правка
        changes={[{ ...slide, images: slide.images.map((i) => ({ ...i, w: 0, h: 0 })) }, coverOwn]}
        wide
        className="adm-modal--slide"
        footer={
          <>
            <button type="button" className="adm-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" form="adm-slide-form" className="adm-btn adm-btn--solid">
              {isNew ? "Add slide" : "Apply changes"}
            </button>
          </>
        }
      >
        <form id="adm-slide-form" className="adm-form" onSubmit={handleSubmit} noValidate>
          <div className="adm-tabs adm-slide-tabs" role="tablist" aria-label="Slide settings">
            {SLIDE_TABS.filter((t) => t.id !== "zoom" || zoomable).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={`adm-tab ${tab === t.id ? "is-active" : ""}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "content" && (
          <>
          {/* ---- Раскладка ---- */}
          <section className="adm-group">
            <h3>Layout{cover ? ": Cover" : ""}</h3>
            {cover ? (
              <p className="adm-hint">
                Every project page starts with the cover: a full-screen image with the project name, type, city and year (taken
                from the project card). It is always the first slide, so it cannot be moved, duplicated or deleted.
              </p>
            ) : (
              <>
                {/* Текущая раскладка одной строкой; все раскладки в отдельном окне (LayoutPicker) */}
                <div className="adm-layout-current">
                  <LayoutScheme id={slide.layout} />
                  <span>
                    <b>{known ? layout.label : slide.layout}</b>
                    <small>{known ? LAYOUT_GROUPS.find((g) => g.id === layoutGroup(layout.id))?.label : "Unknown layout"}</small>
                  </span>
                  <button type="button" className="adm-btn adm-btn--sm" onClick={() => setLayoutPicker(true)}>
                    Change layout…
                  </button>
                </div>
                <p className="adm-hint">
                  {known ? layout.hint : `Layout “${slide.layout}” is not known to this version of the editor. ${layout.hint}`}
                </p>
              </>
            )}
            {(hidden.images > 0 || hidden.blocks > 0) && (
              <div className="adm-warn">
                <span>
                  This layout does not show{" "}
                  {[hidden.images && `${hidden.images} image(s)`, hidden.blocks && `${hidden.blocks} text block(s)`]
                    .filter(Boolean)
                    .join(" and ")}{" "}
                  of this slide. They are kept in case you switch back.
                </span>
                <button type="button" className="adm-mini adm-mini--danger" onClick={removeHidden}>
                  Remove them
                </button>
              </div>
            )}

            {known && layout.options.length > 0 && (
              <div className="adm-options">
                {layout.options.map((def) => {
                  const value = slide.options[def.key] ?? def.default;
                  return (
                    <div key={def.key} className="adm-option">
                      <span className="adm-option-label">{def.label}</span>
                      <div className="adm-seg" role="radiogroup" aria-label={def.label}>
                        {def.values.map((v) => (
                          <button
                            key={String(v)}
                            type="button"
                            role="radio"
                            aria-checked={value === v}
                            className={`adm-seg-btn ${value === v ? "is-on" : ""}`}
                            onClick={() => setOption(def, v)}
                          >
                            {def.labels?.[String(v)] ?? valueLabel(v)}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* ---- Язык всех текстов окна ---- */}
          {langs.length > 1 && (
            <section className="adm-group adm-group--sticky">
              <div className="adm-tabs adm-tabs--flush" role="tablist" aria-label="Language of the texts">
                {langs.map((l) => (
                  <button
                    key={l}
                    type="button"
                    role="tab"
                    aria-selected={l === lang}
                    className={`adm-tab ${l === lang ? "is-active" : ""}`}
                    onClick={() => setLang(l)}
                  >
                    {langLabel(l)}
                  </button>
                ))}
                {firstLang && lang !== firstLang && (
                  <button type="button" className="adm-mini adm-tabs-action" onClick={fillFromFirst}>
                    Fill empty fields from {langLabel(firstLang)}
                  </button>
                )}
              </div>
              <p className="adm-hint adm-hint--tight">
                All texts below are in {langLabel(lang)}. Images and layout are the same in every language.
              </p>
            </section>
          )}

          {/* ---- Картинки ---- */}
          {showImages && (
            <section className="adm-group">
              <h3>{cover ? "Cover image" : "Images"}</h3>
              {cover ? (
                <>
                  <div className="adm-choice" role="radiogroup" aria-label="Cover image">
                    <label className={`adm-choice-item ${!coverOwn ? "is-on" : ""}`}>
                      <input type="radio" name="cover-image" checked={!coverOwn} onChange={chooseMainImage} />
                      <span className="adm-choice-thumb">
                        {project.image ? (
                          <img src={assetUrl(project.image.url)} alt="" style={{ objectPosition: pos(project.image) }} />
                        ) : (
                          <span>No main image</span>
                        )}
                      </span>
                      <span>
                        <b>Main image of the project (default)</b>
                        <small>
                          The same picture as on the project card and, by default, on the home page slides: the transition to
                          this page is smooth, without two pictures blending. Change it with “Edit” on the project card.
                        </small>
                      </span>
                    </label>
                    <label className={`adm-choice-item ${coverOwn ? "is-on" : ""}`}>
                      <input type="radio" name="cover-image" checked={coverOwn} onChange={() => setCoverOwn(true)} />
                      <span className="adm-choice-thumb">
                        {slide.images[0] ? (
                          <img src={assetUrl(slide.images[0].url)} alt="" style={{ objectPosition: pos(slide.images[0]) }} />
                        ) : (
                          <span>Choose below</span>
                        )}
                      </span>
                      <span>
                        <b>Other image</b>
                        <small>Only for this page. When the picture differs from the card, the transition blends the two.</small>
                      </span>
                    </label>
                  </div>
                  <p className="adm-hint adm-hint--tight">The name, type, city and year on the cover come from the project card.</p>
                </>
              ) : (
                <p className="adm-hint">
                  {maxImages === 0
                    ? "This layout shows no images."
                    : `This layout shows up to ${maxImages} ${maxImages === 1 ? "image" : "images"}. Use arrows to change the order.`}
                </p>
              )}

              {(!cover || coverOwn) && (
              <>
              <div className="adm-gallery">
                {slide.images.map((img, i) => (
                  <div
                    key={img.id}
                    className={`adm-gitem ${i >= maxImages ? "is-hidden" : ""} ${details === img.id ? "is-open" : ""}`}
                  >
                    <div className="adm-thumb">
                      <img src={assetUrl(img.url)} alt="" style={{ objectPosition: pos(img) }} />
                      {i >= maxImages && <span className="adm-gitem-badge">Not shown</span>}
                    </div>
                    <div className="adm-gitem-actions">
                      <button
                        type="button"
                        className="adm-mini"
                        onClick={() => moveImage(img.id, -1)}
                        disabled={i === 0}
                        aria-label="Move left"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        className="adm-mini"
                        onClick={() => moveImage(img.id, 1)}
                        disabled={i === slide.images.length - 1}
                        aria-label="Move right"
                      >
                        →
                      </button>
                      <button
                        type="button"
                        className="adm-mini"
                        onClick={() => setQueue((q) => [...q, { url: img.url, editId: img.id, x: img.x, y: img.y }])}
                      >
                        Position
                      </button>
                      {layout.id !== "cover" && (
                        <button
                          type="button"
                          className={`adm-mini ${details === img.id ? "adm-mini--on" : ""}`}
                          onClick={() => setDetails(details === img.id ? null : img.id)}
                        >
                          Texts
                        </button>
                      )}
                      <button type="button" className="adm-mini adm-mini--danger" onClick={() => removeImage(img.id)}>
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {openImage && (
                <div className="adm-subpanel">
                  <div className="adm-subpanel-head">
                    <b>
                      Image {slide.images.indexOf(openImage) + 1}
                      {langs.length > 1 && ` · ${langLabel(lang)}`}
                    </b>
                    <button type="button" className="adm-mini" onClick={() => setDetails(null)}>
                      Close
                    </button>
                  </div>
                  <div className="adm-fields">
                    <Field label="Title">
                      <input
                        type="text"
                        value={openImage.texts[lang]?.title ?? ""}
                        onChange={(e) => setImageText(openImage.id, "title", e.target.value)}
                      />
                    </Field>
                    <Field label="Caption">
                      <textarea
                        rows={2}
                        value={openImage.texts[lang]?.caption ?? ""}
                        onChange={(e) => setImageText(openImage.id, "caption", e.target.value)}
                      />
                    </Field>
                    <Field label="Image description (for screen readers)">
                      <input
                        type="text"
                        value={openImage.texts[lang]?.alt ?? ""}
                        onChange={(e) => setImageText(openImage.id, "alt", e.target.value)}
                      />
                    </Field>
                  </div>
                  <label className="adm-check">
                    <input
                      type="checkbox"
                      checked={openImage.credit !== null && openImage.credit !== undefined}
                      onChange={(e) => patchImage(openImage.id, (img) => ({ ...img, credit: e.target.checked ? "" : null }))}
                    />
                    <span>Own photo credit (same in every language)</span>
                  </label>
                  {openImage.credit !== null && openImage.credit !== undefined ? (
                    <div className="adm-fields" style={{ marginTop: "0.75rem" }}>
                      <Field label="Photo credit">
                        <input
                          type="text"
                          value={openImage.credit}
                          placeholder={defaultCredit || "e.g. Fot. Jan Kowalski"}
                          onChange={(e) => patchImage(openImage.id, (img) => ({ ...img, credit: e.target.value }))}
                        />
                      </Field>
                    </div>
                  ) : (
                    <p className="adm-hint adm-hint--tight">
                      {defaultCredit ? `Uses the page credit: “${defaultCredit}”.` : "No credit: the page has no default credit."}
                    </p>
                  )}
                </div>
              )}

              {maxImages > 0 && (
                <>
                  <div className="adm-actions">
                    <button type="button" className="adm-btn adm-btn--sm" onClick={() => fileRef.current?.click()}>
                      Add files
                    </button>
                    <button type="button" className="adm-btn adm-btn--sm" onClick={() => setUrlInput("")}>
                      Add by URL
                    </button>
                    {projectImages.length > 0 && (
                      <button type="button" className="adm-btn adm-btn--sm" onClick={() => setPicker((v) => !v)}>
                        {picker ? "Hide project images" : "From project images"}
                      </button>
                    )}
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    hidden
                    onChange={(e) => {
                      pickFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  {urlInput !== null && (
                    <div className="adm-urlbox" style={{ marginTop: "0.75rem" }}>
                      <input
                        type="text"
                        autoFocus
                        value={urlInput}
                        placeholder="https://… or /uploads/…"
                        onChange={(e) => setUrlInput(e.target.value)}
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
                  {picker && (
                    <div className="adm-picker">
                      <p className="adm-hint adm-hint--tight">
                        Click an image to add it to the slide (the card itself does not change).
                      </p>
                      <div className="adm-picker-grid">
                        {projectImages.map((g, i) => (
                          <button key={`${g.id}-${i}`} type="button" className="adm-picker-item" onClick={() => addImage(g)}>
                            <img src={assetUrl(g.url)} alt="" style={{ objectPosition: pos(g) }} />
                            {i === 0 && project.image && <span>Main</span>}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {layout.id !== "cover" && maxImages > 0 && (
                <div className="adm-checks" style={{ marginTop: "1rem" }}>
                  <label className="adm-check adm-check--tight">
                    <input
                      type="checkbox"
                      checked={slide.show.titles}
                      onChange={(e) => patch((s) => ({ ...s, show: { ...s.show, titles: e.target.checked } }))}
                    />
                    <span>Show image titles</span>
                  </label>
                  <label className="adm-check adm-check--tight">
                    <input
                      type="checkbox"
                      checked={slide.show.captions}
                      onChange={(e) => patch((s) => ({ ...s, show: { ...s.show, captions: e.target.checked } }))}
                    />
                    <span>Show captions and photo credits</span>
                  </label>
                </div>
              )}
              </>
              )}
            </section>
          )}

          {/* ---- Тексты ---- */}
          {known && layout.blocks.length > 0 && (
            <section className="adm-group">
              <h3>Texts{langs.length > 1 ? ` · ${langLabel(lang)}` : ""}</h3>
              {layout.blocks.map((def) => {
                const roleDef = BLOCK_ROLES[def.role];
                const list = slide.blocks.filter((b) => b.role === def.role);
                if (!def.multiple) {
                  const b = list[0];
                  return b ? (
                    <div key={def.role} className="adm-fields adm-block-single">
                      {blockFields(b)}
                    </div>
                  ) : null;
                }
                return (
                  <div key={def.role} className="adm-blocks">
                    {list.map((b, i) => (
                      <div key={b.id} className="adm-block">
                        <div className="adm-block-head">
                          <span>
                            {def.label ?? roleDef.label} {i + 1}
                          </span>
                          <div className="adm-gitem-actions">
                            <button
                              type="button"
                              className="adm-mini"
                              onClick={() => moveBlock(b.id, -1)}
                              disabled={i === 0}
                              aria-label="Move up"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              className="adm-mini"
                              onClick={() => moveBlock(b.id, 1)}
                              disabled={i === list.length - 1}
                              aria-label="Move down"
                            >
                              ↓
                            </button>
                            <button type="button" className="adm-mini adm-mini--danger" onClick={() => removeBlock(b.id)}>
                              Remove
                            </button>
                          </div>
                        </div>
                        <div className={`adm-fields ${def.role === "fact" ? "adm-fields--2" : ""}`}>{blockFields(b)}</div>
                      </div>
                    ))}
                    <button type="button" className="adm-btn adm-btn--sm" onClick={() => addBlock(def.role)}>
                      + Add {def.addLabel ?? roleDef.addLabel}
                    </button>
                  </div>
                );
              })}
            </section>
          )}

          {/* ---- Пункт меню ---- */}
          <section className="adm-group">
            <h3>Page menu</h3>
            <label className="adm-check adm-check--tight">
              <input type="checkbox" checked={menuOn} onChange={(e) => setMenuEnabled(e.target.checked)} />
              <span>Show this slide in the page menu (header and contact drawer)</span>
            </label>
            {menuOn && (
              <div className="adm-fields" style={{ marginTop: "0.75rem" }}>
                <Field label={`Menu label${langs.length > 1 ? ` (${langLabel(lang)})` : ""}`}>
                  <input
                    type="text"
                    maxLength={60}
                    value={slide.menu?.label[lang] ?? ""}
                    placeholder={headingTitle(lang) || "e.g. Gallery"}
                    onChange={(e) => setMenuLabel(e.target.value)}
                  />
                </Field>
                <p className="adm-hint adm-hint--tight">
                  {menuMissing
                    ? "Some languages have neither a label nor a heading: in those languages this slide stays out of the menu."
                    : "An empty label uses the slide heading."}
                </p>
              </div>
            )}
          </section>
          </>
          )}

          {tab === "style" && styleTab}
          {tab === "zoom" && zoomable && zoomTab}
        </form>
      </Modal>

      {layoutPicker && (
        <LayoutPicker
          current={layoutChosen ? slide.layout : null}
          onPick={(id) => {
            // Новый слайд создаётся прямо из выбранного шаблона (без лишних блоков от заготовки)
            patch((s) => (layoutChosen ? changeLayout(s, id, langs) : newSlide(id, langs)));
            setLayoutChosen(true);
            setLayoutPicker(false);
          }}
          onClose={() => {
            setLayoutPicker(false);
            // Новый слайд без выбранного шаблона не нужен: закрываем и окно слайда
            if (!layoutChosen) onClose();
          }}
        />
      )}

      {intake && (
        <ImageFocusDialog
          key={`${intake.url}|${intake.editId ?? "new"}`}
          src={assetUrl(intake.url)}
          kind="page"
          initial={{ x: intake.x, y: intake.y }}
          onApply={(x, y) => applyIntake(intake, x, y)}
          onCancel={() => cancelIntake(intake)}
        />
      )}
    </>
  );
}
