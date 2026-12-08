import { useEffect, useState } from "react";
import { langLabel } from "../data/translations";
import type { CvEntry } from "../api/portfolio";
import { useAdmin } from "./adminStore";
import { LANGS, type CvKind } from "./types";

/** Кнопки под записью в образовании или опыте */
export function CvEntryControls({ entry }: { entry: CvEntry }) {
  const { openCvEdit, deleteCv, moveCv } = useAdmin();
  const [confirming, setConfirming] = useState(false);
  const meta = entry.admin;
  const id = entry.id ?? "";

  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 3500);
    return () => clearTimeout(t);
  }, [confirming]);

  if (!id) return null;

  return (
    <div className="adm-cv-controls">
      <button type="button" className="adm-mini" onClick={() => openCvEdit(id)}>
        Edit
      </button>
      <button
        type="button"
        className={`adm-mini ${confirming ? "adm-mini--solid-danger" : "adm-mini--danger"}`}
        onClick={() => {
          if (confirming) deleteCv(id);
          else setConfirming(true);
        }}
      >
        {confirming ? "Click again to delete" : "Delete"}
      </button>
      <button type="button" className="adm-mini" onClick={() => moveCv(id, -1)} aria-label="Move up">
        ↑
      </button>
      <button type="button" className="adm-mini" onClick={() => moveCv(id, 1)} aria-label="Move down">
        ↓
      </button>
      {meta &&
        LANGS.map((l) => (
          <b key={l} className={`adm-cvlang ${meta.languages.includes(l) ? "is-on" : ""}`}>
            {langLabel(l)}
          </b>
        ))}
      {meta && meta.shownLang !== meta.requestedLang && (
        <b className="adm-cvlang adm-cvlang--note">Showing {langLabel(meta.shownLang)}</b>
      )}
    </div>
  );
}

export function CvAddButton({ kind }: { kind: CvKind }) {
  const { openCvAdd } = useAdmin();
  return (
    <button type="button" className="adm-btn adm-btn--sm" onClick={() => openCvAdd(kind)}>
      {kind === "education" ? "+ Add education" : "+ Add experience"}
    </button>
  );
}
