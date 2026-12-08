import { useState, type FormEvent, type ReactNode } from "react";
import { langLabel } from "../data/translations";
import { Modal } from "./Modal";
import { LANG_NAMES, LANGS, type AboutLinkMode, type AboutText, type AdminAbout, type Lang } from "./types";

interface Props {
  initial: AdminAbout;
  onSave: (about: AdminAbout) => void;
  onClose: () => void;
}

const emptyText = (): AboutText => ({ quoteStart: "", quoteEm: "", bio: "" });

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function AboutEditorModal({ initial, onSave, onClose }: Props) {
  const [about, setAbout] = useState<AdminAbout>(initial);
  const [activeLang, setActiveLang] = useState<Lang>(() => LANGS.find((l) => initial.texts[l]) ?? "pl");
  const [submitted, setSubmitted] = useState(false);

  const enabled = LANGS.filter((l) => about.texts[l]);
  const current: Lang | undefined = enabled.includes(activeLang) ? activeLang : enabled[0];
  const currentText = current ? about.texts[current] : undefined;

  const errors: string[] = [];
  if (enabled.length === 0) errors.push("Choose at least one language");
  for (const l of enabled) {
    const t = about.texts[l]!;
    if (!t.quoteStart.trim() && !t.bio.trim()) errors.push(`${langLabel(l)}: add the quote or the text`);
  }

  if (about.linkMode === "custom") {
    const u = about.url.trim();
    if (!u) errors.push("Button link is empty");
    else if (!/^(https?:[/][/]|mailto:|tel:|#)/i.test(u)) {
      errors.push("Button link must start with https://, mailto:, tel: or #");
    }
  }

  function toggleLang(lang: Lang, on: boolean) {
    setAbout((a) => {
      const texts = { ...a.texts };
      if (on) {
        // новый язык сразу заполняется текстом первого языка, чтобы его осталось перевести
        const source = LANGS.map((l) => texts[l]).find(Boolean);
        texts[lang] = source ? { ...source } : emptyText();
      } else {
        if (Object.keys(texts).length <= 1) return a;
        delete texts[lang];
      }
      return { ...a, texts };
    });
    if (on) setActiveLang(lang);
  }

  function setText(field: keyof AboutText, value: string) {
    if (!current) return;
    setAbout((a) => ({ ...a, texts: { ...a.texts, [current]: { ...a.texts[current]!, [field]: value } } }));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (errors.length > 0) {
      setSubmitted(true);
      return;
    }
    const texts: Partial<Record<Lang, AboutText>> = {};
    for (const l of enabled) {
      const t = about.texts[l]!;
      texts[l] = { quoteStart: t.quoteStart, quoteEm: t.quoteEm.trim(), bio: t.bio.trim() };
    }
    onSave({ ...about, texts, url: about.url.trim() });
  }

  return (
    <Modal
      title="Edit “About me”"
      onClose={onClose}
      changes={about}
      wide
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="adm-about-form" className="adm-btn adm-btn--solid">
            Apply changes
          </button>
        </>
      }
    >
      <form id="adm-about-form" className="adm-form" onSubmit={handleSubmit} noValidate>
        <section className="adm-group">
          <h3>Languages</h3>
          <p className="adm-hint">
            Tick the languages this block is translated into. If a visitor's language is missing, the site shows PL,
            then EN, then UK.
          </p>
          <div className="adm-chips">
            {LANGS.map((l) => {
              const on = !!about.texts[l];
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
              <Field label="Large quote, first part (keep the trailing space)">
                <input
                  type="text"
                  value={currentText.quoteStart}
                  onChange={(e) => setText("quoteStart", e.target.value)}
                  placeholder="e.g. Wierzę, że dobra architektura zaczyna się od "
                />
              </Field>
              <Field label="Large quote, last word(s) (italic, accent color)">
                <input
                  type="text"
                  value={currentText.quoteEm}
                  onChange={(e) => setText("quoteEm", e.target.value)}
                  placeholder="e.g. słuchania."
                />
              </Field>
              <Field label="Text">
                <textarea rows={6} value={currentText.bio} onChange={(e) => setText("bio", e.target.value)} />
              </Field>
            </div>
          )}
        </section>

        <section className="adm-group">
          <h3>Button “Więcej informacji”</h3>
          <div className="adm-fields">
            <Field label="Where the button leads">
              <select
                className="adm-select"
                value={about.linkMode}
                onChange={(e) => setAbout((a) => ({ ...a, linkMode: e.target.value as AboutLinkMode }))}
              >
                <option value="email">Email from the contact menu (default)</option>
                <option value="custom">Own link</option>
                <option value="none">No button</option>
              </select>
            </Field>
            {about.linkMode === "custom" && (
              <Field label="Link address">
                <input
                  type="text"
                  value={about.url}
                  onChange={(e) => setAbout((a) => ({ ...a, url: e.target.value }))}
                  placeholder="https://… or #projekty"
                />
              </Field>
            )}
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
