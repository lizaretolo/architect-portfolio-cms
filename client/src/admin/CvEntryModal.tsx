import { useState, type FormEvent, type ReactNode } from "react";
import { langLabel } from "../data/translations";
import { uid } from "./ids";
import { Modal } from "./Modal";
import { LANG_NAMES, LANGS, type AdminCvEntry, type CvKind, type CvText, type Lang } from "./types";

interface Props {
  initial: AdminCvEntry | null;
  kind: CvKind;
  onSave: (entry: AdminCvEntry) => void;
  onClose: () => void;
}

const emptyText = (): CvText => ({ role: "", place: "" });
const YEAR_RE = /^\d{4}$/;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function CvEntryModal({ initial, kind, onSave, onClose }: Props) {
  const isNew = initial === null;
  const [entry, setEntry] = useState<AdminCvEntry>(
    () =>
      initial ?? {
        id: uid(),
        kind,
        startYear: String(new Date().getFullYear()),
        endYear: "",
        present: kind === "job",
        texts: { pl: emptyText() },
      }
  );
  const [activeLang, setActiveLang] = useState<Lang>(() => LANGS.find((l) => initial?.texts[l]) ?? "pl");
  const [submitted, setSubmitted] = useState(false);

  const isEdu = entry.kind === "education";
  const enabled = LANGS.filter((l) => entry.texts[l]);
  const current: Lang | undefined = enabled.includes(activeLang) ? activeLang : enabled[0];
  const currentText = current ? entry.texts[current] : undefined;

  const errors: string[] = [];
  if (!YEAR_RE.test(entry.startYear.trim())) errors.push("“From” must be a 4-digit year");
  if (!entry.present) {
    const end = entry.endYear.trim();
    if (!YEAR_RE.test(end)) errors.push("“To” must be a 4-digit year (or tick “Until now”)");
    else if (YEAR_RE.test(entry.startYear.trim()) && Number(end) < Number(entry.startYear.trim())) {
      errors.push("“To” cannot be earlier than “From”");
    }
  }
  for (const l of enabled) {
    if (!entry.texts[l]!.role.trim()) {
      errors.push(`${langLabel(l)}: ${isEdu ? "degree / field" : "position"} is required`);
    }
  }

  function toggleLang(lang: Lang, on: boolean) {
    setEntry((e) => {
      const texts = { ...e.texts };
      if (on) {
        const source = LANGS.map((l) => texts[l]).find(Boolean);
        texts[lang] = source ? { ...source } : emptyText();
      } else {
        if (Object.keys(texts).length <= 1) return e;
        delete texts[lang];
      }
      return { ...e, texts };
    });
    if (on) setActiveLang(lang);
  }

  function setText(field: keyof CvText, value: string) {
    if (!current) return;
    setEntry((e) => ({ ...e, texts: { ...e.texts, [current]: { ...e.texts[current]!, [field]: value } } }));
  }

  function handleSubmit(ev: FormEvent) {
    ev.preventDefault();
    if (errors.length > 0) {
      setSubmitted(true);
      return;
    }
    const texts: Partial<Record<Lang, CvText>> = {};
    for (const l of enabled) {
      const t = entry.texts[l]!;
      texts[l] = { role: t.role.trim(), place: t.place.trim() };
    }
    onSave({
      ...entry,
      texts,
      startYear: entry.startYear.trim(),
      endYear: entry.present ? "" : entry.endYear.trim(),
    });
  }

  return (
    <Modal
      title={`${isNew ? "Add" : "Edit"} ${isEdu ? "education" : "experience"}`}
      onClose={onClose}
      changes={entry}
      wide
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="adm-cv-form" className="adm-btn adm-btn--solid">
            {isNew ? "Add" : "Apply changes"}
          </button>
        </>
      }
    >
      <form id="adm-cv-form" className="adm-form" onSubmit={handleSubmit} noValidate>
        <section className="adm-group">
          <h3>Period</h3>
          <div className="adm-fields adm-fields--2">
            <Field label="From (year)">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={entry.startYear}
                onChange={(e) => setEntry((x) => ({ ...x, startYear: e.target.value }))}
              />
            </Field>
            <Field label="To (year)">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={entry.present ? "" : entry.endYear}
                disabled={entry.present}
                onChange={(e) => setEntry((x) => ({ ...x, endYear: e.target.value }))}
              />
            </Field>
          </div>
          <label className="adm-check">
            <input
              type="checkbox"
              checked={entry.present}
              onChange={(e) => setEntry((x) => ({ ...x, present: e.target.checked }))}
            />
            <span>Until now (shown as “obecnie”, “present” or “дотепер”, depending on the language)</span>
          </label>
        </section>

        <section className="adm-group">
          <h3>Languages</h3>
          <p className="adm-hint">
            Tick the languages this entry is translated into. If a visitor's language is missing, the site shows PL,
            then EN, then UK.
          </p>
          <div className="adm-chips">
            {LANGS.map((l) => {
              const on = !!entry.texts[l];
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
              <Field label={isEdu ? "Degree / field of study" : "Position"}>
                <input
                  type="text"
                  value={currentText.role}
                  onChange={(e) => setText("role", e.target.value)}
                  placeholder={isEdu ? "e.g. Architecture and Urban Planning" : "e.g. Senior Architect"}
                />
              </Field>
              <Field label={isEdu ? "School, city" : "Company, city"}>
                <input
                  type="text"
                  value={currentText.place}
                  onChange={(e) => setText("place", e.target.value)}
                  placeholder={isEdu ? "e.g. Warsaw University of Technology" : "e.g. Studio Forma, Warsaw"}
                />
              </Field>
            </div>
          )}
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
  );
}
