import { useState, type FormEvent, type ReactNode } from "react";
import { langLabel } from "../data/translations";
import { Modal } from "./Modal";
import { LANGS, type AdminOldProjects, type Lang } from "./types";

interface Props {
  initial: AdminOldProjects;
  onSave: (oldProjects: AdminOldProjects) => void;
  onClose: () => void;
}

const LINK_RE = /^https?:[/][/]\S+$/i;

const firstText = (op: AdminOldProjects): string =>
  op.texts.pl ?? LANGS.map((l) => op.texts[l]).find(Boolean) ?? "";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function OldProjectsEditorModal({ initial, onSave, onClose }: Props) {
  const [op, setOp] = useState<AdminOldProjects>(initial);
  const [submitted, setSubmitted] = useState(false);

  const url = op.url.trim();
  const hasText = op.sameText
    ? !!(op.texts.pl ?? "").trim()
    : LANGS.some((l) => !!(op.texts[l] ?? "").trim());

  const errors: string[] = [];
  if (url) {
    if (!LINK_RE.test(url)) errors.push("Link address must start with https:// or http:// and have no spaces");
    else if (url.length > 2000) errors.push("Link address is too long");
    if (!hasText) errors.push("Add the link text (or clear the address to hide the link)");
  }
  for (const l of LANGS) {
    if ((op.texts[l] ?? "").trim().length > 100) errors.push(`${langLabel(l)}: the text is too long (max 100 characters)`);
  }

  function toggleSame(same: boolean) {
    const v = firstText(op);
    setOp((o) =>
      same ? { ...o, sameText: true, texts: { pl: v } } : { ...o, sameText: false, texts: { pl: v, en: v, uk: v } }
    );
  }

  function setText(lang: Lang, value: string) {
    setOp((o) => ({ ...o, texts: { ...o.texts, [lang]: value } }));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (errors.length > 0) {
      setSubmitted(true);
      return;
    }
    const texts: Partial<Record<Lang, string>> = {};
    if (op.sameText) {
      texts.pl = (op.texts.pl ?? "").trim();
    } else {
      for (const l of LANGS) texts[l] = (op.texts[l] ?? "").trim();
    }
    onSave({ sameText: op.sameText, texts, url });
  }

  return (
    <Modal
      title="Edit link to old projects"
      onClose={onClose}
      changes={op}
      wide
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="adm-oldprojects-form" className="adm-btn adm-btn--solid">
            Apply changes
          </button>
        </>
      }
    >
      <form id="adm-oldprojects-form" className="adm-form" onSubmit={handleSubmit} noValidate>
        <section className="adm-group">
          <h3>Link text</h3>
          <p className="adm-hint">
            If a visitor's language is left empty, the site shows PL, then EN, then UA.
          </p>
          <div className="adm-fields">
            {op.sameText ? (
              <Field label="Text">
                <input
                  type="text"
                  value={op.texts.pl ?? ""}
                  onChange={(e) => setText("pl", e.target.value)}
                  placeholder="e.g. Starsze projekty"
                />
              </Field>
            ) : (
              <div className="adm-fields adm-fields--3">
                {LANGS.map((l) => (
                  <Field key={l} label={`Text (${langLabel(l)})`}>
                    <input type="text" value={op.texts[l] ?? ""} onChange={(e) => setText(l, e.target.value)} />
                  </Field>
                ))}
              </div>
            )}
            <label className="adm-check adm-check--tight">
              <input type="checkbox" checked={!op.sameText} onChange={(e) => toggleSame(!e.target.checked)} />
              <span>Different text for each language</span>
            </label>
          </div>
        </section>

        <section className="adm-group">
          <h3>Address</h3>
          <div className="adm-fields">
            <Field label="Link address (opens in a new tab; leave empty to hide the link)">
              <input
                type="text"
                value={op.url}
                onChange={(e) => setOp((o) => ({ ...o, url: e.target.value }))}
                placeholder="https://…"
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
  );
}
