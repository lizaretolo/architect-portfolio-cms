import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import {
  ANIMATIONS,
  backgroundStyle,
  backgroundTone,
  DIVIDER_STYLES,
  dividerView,
  parseColor,
  PATTERNS,
  SITE_COLORS,
  TEXT_DARK,
} from "../projectPage/look";
import type { Background, Decor, Divider } from "../projectPage/types";
import {
  autoPhoneSize,
  CLIP_SIDES,
  clipPathOf,
  decorClip,
  decorFade,
  decorPhone,
  decorPhonePlace,
  packDecorPlace,
  DECOR_CLIP_KEY,
  DECOR_EDGE_KEY,
  decorEdge,
  decorTransform,
  DECOR_FADE_DEFAULT,
  DECOR_FADE_KEY,
  DECOR_P_KEY,
  DECOR_PHONE_KEY,
  type ClipSide,
  type DecorPhonePlace,
  packPadding,
  packTextColors,
  PAD_KEY,
  slidePadding,
  TEXT_COLOR_KEY,
  TEXT_WIDTH_KEY,
  textWidth,
} from "../projectPage/slideLook";
import { useDecorFit } from "../projectPage/useDecorFit";
import { assetUrl } from "../utils/assets";
import { ImageFocusDialog } from "./ImageFocusDialog";
import { uid } from "./ids";
import { LayoutScheme } from "./LayoutScheme";
import type { AdminImage } from "./types";

/**
 * Поля «вида» страницы и слайда: фон, разделители, рисунок-декор, анимация появления.
 * Используются в окне слайда (вкладка Style) и в настройках страницы (фон страницы, анимация для всех слайдов).
 */

const pos = (img: { x: number; y: number }) => `${img.x}% ${img.y}%`;

function Seg<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="adm-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          className={`adm-seg-btn ${value === o.id ? "is-on" : ""}`}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="adm-look-row">
      <span className="adm-option-label">{label}</span>
      <div className="adm-look-row-body">{children}</div>
    </div>
  );
}

/** Ползунок с числом рядом */
function Range({
  value,
  min,
  max,
  step,
  onChange,
  suffix = "",
  label,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  suffix?: string;
  label: string;
}) {
  return (
    <span className="adm-range">
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} />
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={Math.round(value * 100) / 100}
        aria-label={label}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        }}
      />
      {suffix && <small>{suffix}</small>}
    </span>
  );
}

const toHex = (c: string) => {
  const p = parseColor(c);
  if (!p) return "#000000";
  return `#${p.rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
};

/** Цвет: образцы цветов сайта, выбор цвета и поле для #hex / rgb() / hsl() / слова */
export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const valid = !!parseColor(value);
  return (
    <span className="adm-color">
      <span className="adm-color-swatches" role="group" aria-label={`${label}: site colors`}>
        {SITE_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            className={`adm-swatch ${value.toLowerCase() === c ? "is-on" : ""}`}
            style={{ background: c }}
            title={c}
            aria-label={c}
            onClick={() => onChange(c)}
          />
        ))}
      </span>
      <input type="color" value={toHex(value)} aria-label={label} onChange={(e) => onChange(e.target.value)} />
      <input
        type="text"
        className={`adm-color-text ${valid ? "" : "is-bad"}`}
        value={value}
        maxLength={60}
        spellCheck={false}
        aria-label={`${label} (text)`}
        onChange={(e) => onChange(e.target.value)}
      />
    </span>
  );
}

// ---------- Фон ----------

type BgType = Background["type"];

const BG_TYPES: { id: BgType; label: string }[] = [
  { id: "none", label: "None" },
  { id: "color", label: "Color" },
  { id: "gradient", label: "Gradient" },
  { id: "pattern", label: "Pattern" },
  { id: "image", label: "Image" },
];

function defaultBackground(type: BgType): Background | null {
  switch (type) {
    case "color":
      return { type: "color", color: "#e7e2d8" };
    case "gradient":
      return {
        type: "gradient",
        angle: 180,
        stops: [
          { color: "#f2f0ea", pos: 0 },
          { color: "#d9d2c5", pos: 100 },
        ],
      };
    case "pattern":
      return { type: "pattern", id: "grid", color: "#242621", bg: "#f2f0ea", scale: 1, opacity: 0.15 };
    default:
      return null;
  }
}

interface Intake {
  url: string;
  file?: File;
  x: number;
  y: number;
}

/** Выбор картинки: файл, картинки проекта; потом точка фокуса (для фона это позиция картинки) */
function ImagePick({
  images,
  onPick,
  accept = "image/jpeg,image/png,image/webp",
  focus = true,
  children,
}: {
  images: AdminImage[];
  onPick: (img: AdminImage) => void;
  accept?: string;
  focus?: boolean;
  children?: ReactNode;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [picker, setPicker] = useState(false);
  const [intake, setIntake] = useState<Intake | null>(null);

  const take = (it: Intake) => {
    if (focus && !it.url.endsWith(".svg") && it.file?.type !== "image/svg+xml") setIntake(it);
    else onPick({ id: uid(), url: it.url, file: it.file, x: it.x, y: it.y });
  };

  return (
    <>
      <div className="adm-actions">
        <button type="button" className="adm-btn adm-btn--sm" onClick={() => fileRef.current?.click()}>
          Upload file
        </button>
        {images.length > 0 && (
          <button type="button" className="adm-btn adm-btn--sm" onClick={() => setPicker((v) => !v)}>
            {picker ? "Hide project images" : "From project images"}
          </button>
        )}
        {children}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) take({ url: URL.createObjectURL(f), file: f, x: 50, y: 50 });
        }}
      />
      {picker && (
        <div className="adm-picker">
          <div className="adm-picker-grid">
            {images.map((g, i) => (
              <button
                key={`${g.id}-${i}`}
                type="button"
                className="adm-picker-item"
                onClick={() => {
                  setPicker(false);
                  take({ url: g.url, x: g.x, y: g.y });
                }}
              >
                <img src={assetUrl(g.url)} alt="" style={{ objectPosition: pos(g) }} />
              </button>
            ))}
          </div>
        </div>
      )}
      {intake && (
        <ImageFocusDialog
          src={assetUrl(intake.url)}
          kind="page"
          initial={{ x: intake.x, y: intake.y }}
          onApply={(x, y) => {
            onPick({ id: uid(), url: intake.url, file: intake.file, x, y });
            setIntake(null);
          }}
          onCancel={() => {
            if (intake.file) URL.revokeObjectURL(intake.url);
            setIntake(null);
          }}
        />
      )}
    </>
  );
}

/**
 * Фон страницы или слайда. none у слайда: прозрачный (виден фон страницы).
 * Превью показывает и цвет текста, который сайт выберет для этого фона.
 */
export function BackgroundField({
  value,
  onChange,
  images,
  noneHint,
}: {
  value: Background | null | undefined;
  onChange: (bg: Background | null) => void;
  images: AdminImage[];
  noneHint: string;
}) {
  const type: BgType = value?.type ?? "none";
  // «Image» выбран, но картинки ещё нет: ждём выбора, фон пока прежний
  const [wantImage, setWantImage] = useState(false);
  // Перецентровка уже выбранной картинки фона, без новой загрузки
  const [refocus, setRefocus] = useState(false);
  const shownType: BgType = wantImage && type !== "image" ? "image" : type;

  const setType = (t: BgType) => {
    if (t === shownType) return;
    setWantImage(t === "image");
    if (t === "image") return;
    onChange(defaultBackground(t));
  };

  const tone = backgroundTone(value);
  const previewStyle: CSSProperties = {
    ...(value && value.type !== "none" ? backgroundStyle(value) : {}),
    color: tone === "dark" ? "#f3eee7" : "#242621",
  };

  return (
    <div className="adm-look">
      <Seg label="Background type" value={shownType} options={BG_TYPES} onChange={setType} />

      <div className="adm-look-split">
        <div className="adm-look-fields">
          {shownType === "none" && <p className="adm-hint adm-hint--tight">{noneHint}</p>}

          {value?.type === "color" && (
            <Row label="Color">
              <ColorField label="Background color" value={value.color} onChange={(color) => onChange({ ...value, color })} />
            </Row>
          )}

          {value?.type === "gradient" && (
            <>
              <Row label="Direction">
                <Range label="Gradient angle" value={value.angle} min={0} max={360} step={5} suffix="°" onChange={(angle) => onChange({ ...value, angle })} />
              </Row>
              {value.stops.map((s, i) => (
                <Row key={i} label={`Color ${i + 1}`}>
                  <ColorField
                    label={`Gradient color ${i + 1}`}
                    value={s.color}
                    onChange={(color) => onChange({ ...value, stops: value.stops.map((x, j) => (j === i ? { ...x, color } : x)) })}
                  />
                  <Range
                    label={`Position of color ${i + 1}`}
                    value={s.pos}
                    min={0}
                    max={100}
                    step={1}
                    suffix="%"
                    onChange={(p) => onChange({ ...value, stops: value.stops.map((x, j) => (j === i ? { ...x, pos: p } : x)) })}
                  />
                  {value.stops.length > 2 && (
                    <button
                      type="button"
                      className="adm-mini adm-mini--danger"
                      onClick={() => onChange({ ...value, stops: value.stops.filter((_, j) => j !== i) })}
                    >
                      Remove
                    </button>
                  )}
                </Row>
              ))}
              {value.stops.length < 5 && (
                <button
                  type="button"
                  className="adm-btn adm-btn--sm"
                  onClick={() => onChange({ ...value, stops: [...value.stops, { color: "#8e5b3f", pos: 100 }] })}
                >
                  + Add color
                </button>
              )}
            </>
          )}

          {value?.type === "pattern" && (
            <>
              <div className="adm-patterns" role="radiogroup" aria-label="Pattern">
                {PATTERNS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={value.id === p.id}
                    className={`adm-pattern ${value.id === p.id ? "is-on" : ""}`}
                    onClick={() => onChange({ ...value, id: p.id })}
                  >
                    <span style={backgroundStyle({ ...value, id: p.id, opacity: Math.max(0.35, value.opacity) })} />
                    <b>{p.label}</b>
                  </button>
                ))}
              </div>
              <Row label="Lines">
                <ColorField label="Pattern color" value={value.color} onChange={(color) => onChange({ ...value, color })} />
              </Row>
              <Row label="Background">
                <ColorField label="Pattern background" value={value.bg} onChange={(bg) => onChange({ ...value, bg })} />
              </Row>
              <Row label="Scale">
                <Range label="Pattern scale" value={value.scale} min={0.25} max={4} step={0.05} suffix="×" onChange={(scale) => onChange({ ...value, scale })} />
              </Row>
              <Row label="Strength">
                <Range label="Pattern opacity" value={value.opacity} min={0.02} max={1} step={0.01} onChange={(opacity) => onChange({ ...value, opacity })} />
              </Row>
            </>
          )}

          {shownType === "image" && (
            <>
              {value?.type === "image" && (
                <div className="adm-look-thumb">
                  <img src={assetUrl(value.image.url)} alt="" style={{ objectPosition: pos(value.image) }} />
                </div>
              )}
              <ImagePick
                images={images}
                onPick={(image) => {
                  setWantImage(false);
                  onChange(
                    value?.type === "image"
                      ? { ...value, image }
                      : { type: "image", image, fit: "cover", overlay: "#181916", overlayOpacity: 0 },
                  );
                }}
              >
                {value?.type === "image" && (
                  <button type="button" className="adm-btn adm-btn--sm" onClick={() => setRefocus(true)}>
                    Adjust position
                  </button>
                )}
              </ImagePick>
              {refocus && value?.type === "image" && (
                <ImageFocusDialog
                  src={assetUrl(value.image.url)}
                  kind="page"
                  initial={{ x: value.image.x, y: value.image.y }}
                  onApply={(x, y) => {
                    onChange({ ...value, image: { ...value.image, x, y } });
                    setRefocus(false);
                  }}
                  onCancel={() => setRefocus(false)}
                />
              )}
              {value?.type === "image" && (
                <>
                  <Row label="Fit">
                    <Seg
                      label="Image fit"
                      value={value.fit}
                      options={[
                        { id: "cover", label: "Cover" },
                        { id: "contain", label: "Whole image" },
                        { id: "tile", label: "Tile" },
                      ]}
                      onChange={(fit) => onChange({ ...value, fit })}
                    />
                  </Row>
                  <Row label="Shade">
                    <ColorField label="Shade color" value={value.overlay || "#181916"} onChange={(overlay) => onChange({ ...value, overlay })} />
                    <Range
                      label="Shade strength"
                      value={value.overlayOpacity}
                      min={0}
                      max={1}
                      step={0.05}
                      onChange={(overlayOpacity) => onChange({ ...value, overlay: value.overlay || "#181916", overlayOpacity })}
                    />
                  </Row>
                  <p className="adm-hint adm-hint--tight">
                    The position point of the image decides which part stays visible. A shade of 45% or more makes the text color
                    follow it (light text on a dark shade).
                  </p>
                </>
              )}
            </>
          )}
        </div>

        <div className="adm-bg-preview" style={previewStyle} aria-hidden="true">
          <b>Aa</b>
          <small>{tone === "dark" ? "Light text" : tone === "light" ? "Dark text" : "Text as on the page"}</small>
        </div>
      </div>
    </div>
  );
}

// ---------- Разделители ----------

const SIDES: { id: Divider["side"]; label: string }[] = [
  { id: "top", label: "↑ Top" },
  { id: "bottom", label: "↓ Bottom" },
  { id: "left", label: "← Left" },
  { id: "right", label: "→ Right" },
];

export function DividersField({ value, onChange }: { value: Divider[]; onChange: (v: Divider[]) => void }) {
  const set = (i: number, d: Partial<Divider>) => onChange(value.map((x, j) => (j === i ? { ...x, ...d } : x)));
  const free = SIDES.find((s) => !value.some((d) => d.side === s.id))?.id ?? "bottom";

  return (
    <div className="adm-look">
      {value.length === 0 && <p className="adm-hint adm-hint--tight">No dividers. A divider is a line along one edge of the slide.</p>}
      {value.map((d, i) => (
        <div key={i} className="adm-block">
          <div className="adm-block-head">
            <span>Divider {i + 1}</span>
            <button type="button" className="adm-mini adm-mini--danger" onClick={() => onChange(value.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
          <div className="adm-look-split">
            <div className="adm-look-fields">
              <Row label="Edge">
                <Seg label="Divider edge" value={d.side} options={SIDES} onChange={(side) => set(i, { side })} />
              </Row>
              <Row label="Style">
                <Seg
                  label="Divider style"
                  value={DIVIDER_STYLES.some((s) => s.id === d.style) ? d.style : "line"}
                  options={DIVIDER_STYLES}
                  onChange={(style) => set(i, { style })}
                />
              </Row>
              <Row label="Color">
                <ColorField label="Divider color" value={d.color} onChange={(color) => set(i, { color })} />
              </Row>
              <Row label="Thickness">
                <Range label="Divider thickness" value={d.width} min={0.5} max={12} step={0.5} suffix="px" onChange={(width) => set(i, { width })} />
              </Row>
            </div>
            <DividerPreview d={d} />
          </div>
        </div>
      ))}
      {value.length < 4 && (
        <button
          type="button"
          className="adm-btn adm-btn--sm"
          onClick={() => onChange([...value, { style: "line", side: free, color: "#242621", width: 1 }])}
        >
          + Add divider
        </button>
      )}
      {value.some((d) => d.side === "left" || d.side === "right") && (
        <p className="adm-hint adm-hint--tight">Left and right dividers are hidden on phones: the margins there are too narrow.</p>
      )}
    </div>
  );
}

function DividerPreview({ d }: { d: Divider }) {
  const v = dividerView(d, 0);
  return (
    <div className="adm-dv-preview" aria-hidden="true">
      <span className={`pp-dv pp-dv--${v.side} pp-dv--${v.style}`} style={v.css} />
    </div>
  );
}

// ---------- Рисунок-декор ----------

const CLIP_LABELS: Record<ClipSide, string> = { t: "↑ Top", b: "↓ Bottom", l: "← Left", r: "Right →" };

/** Быстрые места рисунка на слайде: центр рисунка в % слайда */
const DECOR_SPOTS: { id: string; label: string; x: number; y: number }[] = [
  { id: "tl", label: "↖", x: 12, y: 15 },
  { id: "t", label: "↑ Top", x: 50, y: 10 },
  { id: "tr", label: "↗", x: 88, y: 15 },
  { id: "l", label: "← Left", x: 10, y: 50 },
  { id: "c", label: "Center", x: 50, y: 50 },
  { id: "r", label: "Right →", x: 90, y: 50 },
  { id: "bl", label: "↙", x: 12, y: 85 },
  { id: "b", label: "↓ Bottom", x: 50, y: 90 },
  { id: "br", label: "↘", x: 88, y: 85 },
];

export function DecorField({
  value,
  onChange,
  layout,
  images,
  order,
  onOrder,
  orderMin,
  orderMax,
  options,
  onOption,
}: {
  value: Decor | null | undefined;
  onChange: (v: Decor | null) => void;
  layout: string;
  images: AdminImage[];
  /** Номер слоя рисунка: у кого больше, тот выше (среди рисунков того же слоя) */
  order: number;
  onOrder: (v: number) => void;
  orderMin: number;
  orderMax: number;
  /** Опции слайда: там рисунок на телефоне, края, прозрачность поверх текста (projectPage/slideLook.ts) */
  options: Record<string, string | number | boolean>;
  onOption: (key: string, value: string | number | undefined) => void;
}) {
  const phone = decorPhone({ options });
  const phonePlace = value ? decorPhonePlace({ options, decor: value }) : null;
  const clip = decorClip({ options });
  const fade = decorFade({ options });
  const edge = decorEdge({ options });
  const setPhonePlace = (p: Partial<DecorPhonePlace>) => phonePlace && onOption(DECOR_P_KEY, packDecorPlace({ ...phonePlace, ...p }));
  const toggleClip = (side: ClipSide) => {
    const next = new Set(clip);
    if (next.has(side)) next.delete(side);
    else next.add(side);
    onOption(DECOR_CLIP_KEY, CLIP_SIDES.filter((s) => next.has(s)).join("") || undefined);
  };
  const slideRef = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const clipKey = CLIP_SIDES.filter((s) => clip.has(s)).join("");
  // Схема справа: «Shrink» показываем так же, как на сайте
  useDecorFit(slideRef, clipKey, !!value && edge === "fit", [value?.image.url, value?.size, value?.x, value?.y, value?.rotate]);

  const moveTo = (e: PointerEvent<HTMLDivElement>) => {
    const r = slideRef.current?.getBoundingClientRect();
    if (!r || !value) return;
    const x = Math.round(Math.min(200, Math.max(-100, ((e.clientX - r.left) / r.width) * 100)));
    const y = Math.round(Math.min(200, Math.max(-100, ((e.clientY - r.top) / r.height) * 100)));
    onChange({ ...value, x, y });
  };

  const pick = (image: AdminImage) =>
    onChange(value ? { ...value, image } : { image, size: 30, rotate: 0, opacity: 1, layer: "below", x: 80, y: 30 });

  return (
    <div className="adm-look">
      <ImagePick images={images} onPick={pick} focus={false} accept="image/png,image/jpeg,image/webp,image/svg+xml">
        {value && (
          <button type="button" className="adm-btn adm-btn--sm" onClick={() => onChange(null)}>
            Remove drawing
          </button>
        )}
      </ImagePick>
      {!value && (
        <p className="adm-hint adm-hint--tight">
          A decorative drawing over or under the slide content: a sketch, a plan fragment, a north arrow. PNG with transparency
          or SVG works best. It is not clickable and screen readers skip it.
        </p>
      )}
      {value && (
        <div className="adm-look-split">
          <div className="adm-look-fields">
            <Row label="Size">
              <Range label="Drawing width" value={value.size} min={1} max={150} step={1} suffix="% of slide width" onChange={(size) => onChange({ ...value, size })} />
            </Row>
            <Row label="Rotation">
              <Range label="Drawing rotation" value={value.rotate} min={-180} max={180} step={1} suffix="°" onChange={(rotate) => onChange({ ...value, rotate })} />
            </Row>
            <Row label="Opacity">
              <Range label="Drawing opacity" value={value.opacity} min={0.05} max={1} step={0.05} onChange={(opacity) => onChange({ ...value, opacity })} />
            </Row>
            <Row label="Layer">
              <Seg
                label="Drawing layer"
                value={value.layer}
                options={[
                  { id: "below", label: "Under the content" },
                  { id: "above", label: "Over the content" },
                ]}
                onChange={(layer) => onChange({ ...value, layer })}
              />
            </Row>
            <Row label="Place">
              <div className="adm-decor-spots" role="group" aria-label="Quick place of the drawing">
                {DECOR_SPOTS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`adm-mini ${value.x === s.x && value.y === s.y ? "adm-mini--on" : ""}`}
                    onClick={() => onChange({ ...value, x: s.x, y: s.y })}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </Row>
            <Row label="Left ↔ right">
              <Range label="Drawing horizontal position" value={value.x} min={-50} max={150} step={1} suffix="%" onChange={(x) => onChange({ ...value, x })} />
            </Row>
            <Row label="Up ↕ down">
              <Range label="Drawing vertical position" value={value.y} min={-50} max={150} step={1} suffix="%" onChange={(y) => onChange({ ...value, y })} />
            </Row>
            <Row label="Order">
              <Range label="Drawing order" value={order} min={orderMin} max={orderMax} step={1} onChange={(n) => onOrder(Math.round(n))} />
            </Row>
            <Row label="Stay inside">
              <div className="adm-decor-spots adm-decor-clip" role="group" aria-label="Edges of the slide the drawing does not cross">
                {CLIP_SIDES.map((side) => (
                  <button
                    key={side}
                    type="button"
                    className={`adm-mini ${clip.has(side) ? "adm-mini--on" : ""}`}
                    aria-pressed={clip.has(side)}
                    onClick={() => toggleClip(side)}
                  >
                    {CLIP_LABELS[side]}
                  </button>
                ))}
              </div>
            </Row>
            {clip.size > 0 && (
              <Row label="At the edge">
                <Seg
                  label="What happens at the marked edges"
                  value={edge}
                  options={[
                    { id: "cut", label: "Cut" },
                    { id: "fit", label: "Shrink" },
                  ]}
                  onChange={(v) => onOption(DECOR_EDGE_KEY, v === "fit" ? "fit" : undefined)}
                />
              </Row>
            )}
            <p className="adm-hint adm-hint--tight">
              {clip.size === 0
                ? "Mark edges of the slide the drawing must not cross (any mix: e.g. bottom + right). Unmarked edges let it reach past the slide."
                : edge === "cut"
                  ? "Cut: the marked edges of the slide cut the drawing. Unmarked edges let it reach past the slide."
                  : "Shrink: the drawing moves inside the marked edges and gets smaller only if it is bigger than the slide. Works on computers and phones."}
            </p>
            <Row label="On phones">
              <Seg
                label="Drawing on phones"
                value={phone}
                options={[
                  { id: "auto", label: "Auto" },
                  { id: "custom", label: "Own size and place" },
                  { id: "hide", label: "Hidden" },
                ]}
                onChange={(v) => {
                  onOption(DECOR_PHONE_KEY, v === "auto" ? undefined : v);
                  // Своё место начинаем с того, что было в «Auto»
                  if (v === "custom" && phonePlace && options[DECOR_P_KEY] === undefined) onOption(DECOR_P_KEY, packDecorPlace(phonePlace));
                }}
              />
            </Row>
            {phone === "auto" && (
              <p className="adm-hint adm-hint--tight">
                Auto: the same place, {autoPhoneSize(value.size)}% of the phone screen width (a phone is 3–4 times narrower, so
                the drawing takes a bigger share of it).
              </p>
            )}
            {phone === "custom" && phonePlace && (
              <>
                <Row label="Phone size">
                  <Range label="Drawing width on phones" value={phonePlace.size} min={5} max={150} step={1} suffix="% of screen width" onChange={(size) => setPhonePlace({ size })} />
                </Row>
                <Row label="Phone ↔">
                  <Range label="Drawing horizontal position on phones" value={phonePlace.x} min={-50} max={150} step={1} suffix="%" onChange={(x) => setPhonePlace({ x })} />
                </Row>
                <Row label="Phone ↕">
                  <Range label="Drawing vertical position on phones" value={phonePlace.y} min={-50} max={150} step={1} suffix="%" onChange={(y) => setPhonePlace({ y })} />
                </Row>
              </>
            )}
            {phone !== "hide" && (
              <>
                <Row label="Over text">
                  <Seg
                    label="Fade the drawing over text on phones"
                    value={fade > 0 ? "on" : "off"}
                    options={[
                      { id: "on", label: "Fade on phones" },
                      { id: "off", label: "Off" },
                    ]}
                    onChange={(v) => onOption(DECOR_FADE_KEY, v === "on" ? undefined : 0)}
                  />
                </Row>
                {fade > 0 && (
                  <Row label="Fade by">
                    <Range
                      label="How much more transparent the drawing gets over text"
                      value={fade}
                      min={10}
                      max={90}
                      step={5}
                      suffix="%"
                      onChange={(n) => onOption(DECOR_FADE_KEY, Math.round(n) === DECOR_FADE_DEFAULT ? undefined : Math.round(n))}
                    />
                  </Row>
                )}
                <p className="adm-hint adm-hint--tight">
                  On phones, when the drawing covers text (of this slide or a neighbouring one), it becomes this much more
                  transparent, so the text stays readable.
                </p>
              </>
            )}
            <p className="adm-hint adm-hint--tight">
              Position is the center of the drawing in % of the slide: 0 is the left or top edge, 100 the right or bottom edge.
              You can also drag the drawing on the scheme. It may go past the slide edge: sideways the page edge cuts it, up and
              down it reaches the neighbouring slides and lies over their backgrounds, but never over the cover image.
            </p>
            <p className="adm-hint adm-hint--tight">
              Order: when drawings of two slides overlap, the one with the bigger number is on top (like layers). A drawing “over
              the content” is always above drawings “under the content”, whatever the numbers.
            </p>
          </div>
          <div
            className="adm-decor-stage"
            onPointerDown={(e) => {
              drag.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              moveTo(e);
            }}
            onPointerMove={(e) => drag.current && moveTo(e)}
            onPointerUp={() => (drag.current = false)}
            onPointerCancel={() => (drag.current = false)}
          >
            <div ref={slideRef} className="adm-decor-slide" style={{ clipPath: edge === "cut" ? clipPathOf(clip) : undefined }}>
              <LayoutScheme id={layout} />
              <img
                className={`adm-decor-img ${value.layer === "above" ? "is-above" : ""}`}
                src={assetUrl(value.image.url)}
                alt=""
                draggable={false}
                style={{
                  left: `${value.x}%`,
                  top: `${value.y}%`,
                  width: `${value.size}%`,
                  opacity: value.opacity,
                  transform: decorTransform(value.rotate),
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Цвет текста, ширина текста, отступы ----------

/** Цвет из поля без «|» (им разделены цвет текста и заголовков в опции tColor) */
const noBar = (v: string) => v.replace(/|/g, "");

export function TextLookField({
  options,
  onOption,
  hasText,
}: {
  options: Record<string, string | number | boolean>;
  onOption: (key: string, value: string | number | undefined) => void;
  /** У раскладки есть текстовые блоки: тогда показываем ширину текста */
  hasText: boolean;
}) {
  // Сырые значения (поле цвета может быть недописанным), проверенные — в textColors
  const raw = typeof options[TEXT_COLOR_KEY] === "string" ? String(options[TEXT_COLOR_KEY]).split("|") : [];
  const text = raw[0] ?? "";
  const heading = raw[1] ?? "";
  const colorOn = typeof options[TEXT_COLOR_KEY] === "string";
  const width = textWidth({ options });
  const pad = slidePadding({ options });
  const setColors = (tc: string, hc: string) => onOption(TEXT_COLOR_KEY, packTextColors(noBar(tc), noBar(hc)));
  const setPad = (top: number | null, bottom: number | null) => onOption(PAD_KEY, packPadding(top, bottom));

  return (
    <div className="adm-look">
      <div className="adm-look-fields">
        <Row label="Text color">
          <Seg
            label="Text color"
            value={colorOn ? "own" : "auto"}
            options={[
              { id: "auto", label: "Auto" },
              { id: "own", label: "Own color" },
            ]}
            onChange={(v) => (v === "auto" ? onOption(TEXT_COLOR_KEY, undefined) : setColors(TEXT_DARK, ""))}
          />
        </Row>
        {!colorOn && (
          <p className="adm-hint adm-hint--tight">Auto: dark text on light backgrounds and light text on dark ones.</p>
        )}
        {colorOn && (
          <>
            <Row label="Text">
              <ColorField label="Text color" value={text} onChange={(v) => setColors(v, heading)} />
            </Row>
            <Row label="Headings">
              <Seg
                label="Heading color"
                value={heading ? "own" : "same"}
                options={[
                  { id: "same", label: "Same as text" },
                  { id: "own", label: "Own color" },
                ]}
                onChange={(v) => setColors(text, v === "own" ? text || TEXT_DARK : "")}
              />
            </Row>
            {heading && (
              <Row label="">
                <ColorField label="Heading color" value={heading} onChange={(v) => setColors(text, v || text)} />
              </Row>
            )}
            <p className="adm-hint adm-hint--tight">
              Captions, labels and thin lines take the text color, a little paler. Text over a full-width image stays light.
            </p>
          </>
        )}

        {hasText && (
          <>
            <Row label="Text width">
              <Seg
                label="Text width"
                value={width === null ? "auto" : "own"}
                options={[
                  { id: "auto", label: "Auto" },
                  { id: "own", label: "Own width" },
                ]}
                onChange={(v) => onOption(TEXT_WIDTH_KEY, v === "auto" ? undefined : 100)}
              />
            </Row>
            {width !== null && (
              <Row label="">
                <Range label="Text width" value={width} min={10} max={100} step={5} suffix="%" onChange={(n) => onOption(TEXT_WIDTH_KEY, Math.round(n))} />
              </Row>
            )}
            <p className="adm-hint adm-hint--tight">
              {width === null
                ? "Auto: the width set by the layout (text lines stay comfortable to read)."
                : "Share of the slide width; in layouts with an image beside the text, share of the text column."}{" "}
              On phones the text always takes the full width.
            </p>
          </>
        )}

        <Row label="Space above">
          <PadField label="Space above the slide" value={pad.top} onChange={(v) => setPad(v, pad.bottom)} />
        </Row>
        <Row label="Space below">
          <PadField label="Space below the slide" value={pad.bottom} onChange={(v) => setPad(pad.top, v)} />
        </Row>
        <p className="adm-hint adm-hint--tight">
          In % of the usual space (100%). The space between two slides is the bottom of the upper one plus the top of the lower
          one. On phones the same share of the smaller phone spacing.
        </p>
      </div>
    </div>
  );
}

function PadField({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <span className="adm-pad-field">
      <Seg
        label={label}
        value={value === null ? "auto" : "own"}
        options={[
          { id: "auto", label: "Auto" },
          { id: "own", label: "Own" },
        ]}
        onChange={(v) => onChange(v === "auto" ? null : 100)}
      />
      {value !== null && (
        <Range label={label} value={value} min={0} max={200} step={5} suffix="%" onChange={(n) => onChange(Math.round(n))} />
      )}
    </span>
  );
}

// ---------- Анимация появления ----------

export function AnimField({ value, onChange, layout }: { value: string; onChange: (v: string) => void; layout: string }) {
  const [play, setPlay] = useState(0);
  const known = ANIMATIONS.find((a) => a.id === value);
  return (
    <div className="adm-look">
      <div className="adm-look-split">
        <div className="adm-look-fields">
          <Seg
            label="Animation"
            value={known ? value : "none"}
            options={ANIMATIONS}
            onChange={(v) => {
              onChange(v);
              setPlay((n) => n + 1);
            }}
          />
          <p className="adm-hint adm-hint--tight">
            {known
              ? known.hint
              : `“${value}” comes from a newer version of the site and is not shown. Choose another animation.`}{" "}
            It plays once, when the slide scrolls into view. Visitors who turned off animations in their system see the slide at
            once.
          </p>
        </div>
        <div className="adm-anim-box">
          <div key={play} className="adm-anim-demo" data-anim={value}>
            <LayoutScheme id={layout} />
            <span className="adm-anim-line" />
          </div>
          <button type="button" className="adm-mini" onClick={() => setPlay((n) => n + 1)} disabled={!known || value === "none"}>
            ▶ Play
          </button>
        </div>
      </div>
    </div>
  );
}
