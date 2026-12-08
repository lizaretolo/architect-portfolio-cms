import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Modal } from "./Modal";

export type FocusKind = "main" | "gallery" | "hero" | "avatar" | "page";

interface Frame {
  id: string;
  label: string;
  aspect: string;
  width: number;
  overlays: boolean;
  round?: boolean;
}

// Рамки повторяют реальные пропорции блоков на сайте
const FRAMES: Record<FocusKind, Frame[]> = {
  main: [
    { id: "landscape", label: "Card · landscape", aspect: "1.45 / 1", width: 270, overlays: true },
    { id: "portrait", label: "Card · portrait (every 2nd card)", aspect: "1 / 1.15", width: 210, overlays: true },
  ],
  gallery: [
    { id: "thumb", label: "Gallery menu thumbnail", aspect: "1.5 / 1", width: 260, overlays: false },
  ],
  // Фото в меню контактов показывается в круге
  avatar: [
    { id: "circle", label: "Menu photo (circle)", aspect: "1 / 1", width: 170, overlays: false, round: true },
  ],
  // Картинка на странице проекта: на первом экране она во весь экран, в рядах обрезается по выбранной форме
  page: [
    { id: "page-wide", label: "Cover · computer", aspect: "16 / 9", width: 300, overlays: false },
    { id: "page-phone", label: "Cover · phone", aspect: "9 / 19", width: 120, overlays: false },
    { id: "page-43", label: "Image shape 4:3", aspect: "4 / 3", width: 210, overlays: false },
    { id: "page-11", label: "Square", aspect: "1 / 1", width: 160, overlays: false },
  ],
  // Фон главного экрана занимает весь экран: на компьютере горизонтальный, на телефоне вертикальный
  hero: [
    { id: "desktop", label: "Computer screen", aspect: "16 / 9", width: 340, overlays: true },
    { id: "phone", label: "Phone screen", aspect: "9 / 19", width: 140, overlays: true },
  ],
};

// В режиме "Stretch" миниатюры шире, и форма немного зависит от ширины экрана
const STRETCH_FRAMES: Frame[] = [
  { id: "stretch-a", label: "Stretched thumbnail (typical)", aspect: "1.8 / 1", width: 280, overlays: false },
  { id: "stretch-b", label: "Stretched, short last row (wider)", aspect: "2.6 / 1", width: 340, overlays: false },
];

interface Props {
  src: string;
  kind: FocusKind;
  initial: { x: number; y: number };
  galleryLayout?: "aligned" | "even" | "fill";
  onApply: (x: number, y: number) => void;
  onCancel: () => void;
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));
const round = (n: number) => Math.round(n * 10) / 10;

export function ImageFocusDialog({ src, kind, initial, galleryLayout, onApply, onCancel }: Props) {
  const [pos, setPos] = useState(initial);
  const [showOverlays, setShowOverlays] = useState(true);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const frames = kind === "gallery" && galleryLayout === "fill" ? STRETCH_FRAMES : FRAMES[kind];
  const hasOverlays = frames.some((f) => f.overlays);

  const updateFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPos({
      x: round(clamp(((e.clientX - rect.left) / rect.width) * 100)),
      y: round(clamp(((e.clientY - rect.top) / rect.height) * 100)),
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    setPos((p) => ({ x: round(clamp(p.x + m[0])), y: round(clamp(p.y + m[1])) }));
  };

  return (
    <Modal
      title="Adjust image position"
      onClose={onCancel}
      changes={pos}
      wide
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="adm-btn" onClick={() => setPos({ x: 50, y: 50 })}>
            Center
          </button>
          <button type="button" className="adm-btn adm-btn--solid" onClick={() => onApply(pos.x, pos.y)}>
            Apply
          </button>
        </>
      }
    >
      <p className="adm-hint">
        Click or drag on the picture to mark the part that must stay visible (arrow keys also work).
        The previews below show exactly how the site will crop it.
      </p>

      <div className="adm-stage-wrap">
        <div
          className="adm-stage"
          ref={stageRef}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onPointerDown={(e) => {
            dragging.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromPointer(e);
          }}
          onPointerMove={(e) => {
            if (dragging.current) updateFromPointer(e);
          }}
          onPointerUp={() => {
            dragging.current = false;
          }}
          onPointerCancel={() => {
            dragging.current = false;
          }}
        >
          <img src={src} alt="" draggable={false} />
          <span className="adm-focus-dot" style={{ left: `${pos.x}%`, top: `${pos.y}%` }} />
        </div>
      </div>

      <div className="adm-frames">
        {frames.map((f) => (
          <figure key={f.id} className="adm-frame">
            <div className="adm-frame-box" style={{ width: f.width, aspectRatio: f.aspect, borderRadius: f.round ? "50%" : undefined }}>
              <img src={src} alt="" style={{ objectPosition: `${pos.x}% ${pos.y}%` }} />
              {f.overlays && showOverlays && (
                kind === "hero" ? (
                  <>
                    <span className="adm-ov adm-ov--herofade" />
                    <span className="adm-ov adm-ov--header" />
                    <span className="adm-ov adm-ov--caption" />
                  </>
                ) : (
                  <>
                    <span className="adm-ov adm-ov--arrow" />
                    <span className="adm-ov adm-ov--caption" />
                  </>
                )
              )}
            </div>
            <figcaption>{f.label}</figcaption>
          </figure>
        ))}
      </div>

      {hasOverlays && (
        <label className="adm-check">
          <input type="checkbox" checked={showOverlays} onChange={(e) => setShowOverlays(e.target.checked)} />
          <span>
            {kind === "hero"
              ? "Show what covers the image (header at the top, fade to the page color at the bottom, photo credit)"
              : "Show areas covered by the site UI (arrow button, photo credit)"}
          </span>
        </label>
      )}
    </Modal>
  );
}
