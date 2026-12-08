import { useState, type FormEvent, type ReactNode } from "react";
import { langLabel } from "../data/translations";
import { Modal } from "./Modal";
import { LANG_NAMES, LANGS, type AdminFooter, type FooterMail, type FooterText, type Lang, type LinkMode } from "./types";

interface Props {
  initial: AdminFooter;
  onSave: (footer: AdminFooter) => void;
  onClose: () => void;
}

const emptyText = (): FooterText => ({ eyebrow: "", titleStart: "", titleEm: "" });

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function FooterEditorModal({ initial, onSave, onClose }: Props) {
  const [footer, setFooter] = useState<AdminFooter>(initial);
  const [activeLang, setActiveLang] = useState<Lang>(() => LANGS.find((l) => initial.texts[l]) ?? "pl");
  const [submitted, setSubmitted] = useState(false);

  const enabled = LANGS.filter((l) => footer.texts[l]);
  const current: Lang | undefined = enabled.includes(activeLang) ? activeLang : enabled[0];
  const currentText = current ? footer.texts[current] : undefined;

  const errors: string[] = [];
  if (enabled.length === 0) errors.push("Choose at least one language");
  for (const l of enabled) {
    if (!footer.texts[l]!.titleStart.trim()) errors.push(`${langLabel(l)}: title (first line) is required`);
  }

  const mail = footer.mail;
  if (mail.linkMode === "custom") {
    const u = mail.url.trim();
    if (!u) errors.push("Email line: link address is empty");
    else if (!/^(https?:[/][/]|mailto:|tel:|#)/i.test(u)) {
      errors.push("Email line: the link must start with https://, mailto:, tel: or #");
    }
  }
  if (mail.linkMode === "auto" && !mail.text.trim()) errors.push("Email line: the automatic link needs a text");

  function setMail(patch: Partial<FooterMail>) {
    setFooter((f) => ({ ...f, mail: { ...f.mail, ...patch } }));
  }

  function setLink(on: boolean) {
    if (!on) setMail({ linkMode: "none" });
    else setMail({ linkMode: mail.text.includes("@") ? "auto" : "custom" });
  }

  function toggleLang(lang: Lang, on: boolean) {
    setFooter((f) => {
      const texts = { ...f.texts };
      if (on) {
        const source = LANGS.map((l) => texts[l]).find(Boolean);
        texts[lang] = source ? { ...source } : emptyText();
      } else {
        if (Object.keys(texts).length <= 1) return f;
        delete texts[lang];
      }
      return { ...f, texts };
    });
    if (on) setActiveLang(lang);
  }

  function setText(field: keyof FooterText, value: string) {
    if (!current) return;
    setFooter((f) => ({ ...f, texts: { ...f.texts, [current]: { ...f.texts[current]!, [field]: value } } }));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (errors.length > 0) {
      setSubmitted(true);
      return;
    }
    const texts: Partial<Record<Lang, FooterText>> = {};
    for (const l of enabled) {
      const t = footer.texts[l]!;
      texts[l] = { eyebrow: t.eyebrow.trim(), titleStart: t.titleStart.trim(), titleEm: t.titleEm.trim() };
    }
    onSave({ texts, mail: { ...footer.mail, text: footer.mail.text.trim(), url: footer.mail.url.trim() } });
  }

  return (
    <Modal
      title="Edit footer"
      onClose={onClose}
      changes={footer}
      wide
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="adm-footer-form" className="adm-btn adm-btn--solid">
            Apply changes
          </button>
        </>
      }
    >
      <form id="adm-footer-form" className="adm-form" onSubmit={handleSubmit} noValidate>
        <section className="adm-group">
          <h3>Languages</h3>
          <p className="adm-hint">
            Tick the languages the footer is translated into. If a visitor's language is missing, the site shows PL,
            then EN, then UK.
          </p>
          <div className="adm-chips">
            {LANGS.map((l) => {
              const on = !!footer.texts[l];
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
              <Field label="Small line above the title">
                <input
                  type="text"
                  value={currentText.eyebrow}
                  onChange={(e) => setText("eyebrow", e.target.value)}
                  placeholder="e.g. Kontakt"
                />
              </Field>
              <Field label="Title, first line">
                <input
                  type="text"
                  value={currentText.titleStart}
                  onChange={(e) => setText("titleStart", e.target.value)}
                  placeholder="e.g. Stwórzmy coś"
                />
              </Field>
              <Field label="Title, second line (italic)">
                <input
                  type="text"
                  value={currentText.titleEm}
                  onChange={(e) => setText("titleEm", e.target.value)}
                  placeholder="e.g. wartościowego."
                />
              </Field>
            </div>
          )}

          <p className="adm-hint" style={{ marginTop: "1.25rem" }}>
            The social links and the “© year Name” line are built automatically: links come from the contact rows
            marked “Show in the footer”, the name from the header settings.
          </p>
        </section>

        <section className="adm-group">
          <h3>Email line</h3>
          <div className="adm-fields">
            <Field label="Text (the big line above the links; leave empty to hide it)">
              <input
                type="text"
                value={mail.text}
                onChange={(e) => setMail({ text: e.target.value })}
                placeholder="e.g. hello@akowalska.pl"
              />
            </Field>
            <label className="adm-check adm-check--tight">
              <input type="checkbox" checked={mail.linkMode !== "none"} onChange={(e) => setLink(e.target.checked)} />
              <span>Make it a link</span>
            </label>
            {mail.linkMode !== "none" && (
              <Field label="Link type">
                <select
                  className="adm-select"
                  value={mail.linkMode}
                  onChange={(e) => setMail({ linkMode: e.target.value as LinkMode })}
                >
                  <option value="auto">Email link (mailto: built from the text)</option>
                  <option value="custom">Own link</option>
                </select>
              </Field>
            )}
            {mail.linkMode === "custom" && (
              <Field label="Link address">
                <input
                  type="text"
                  value={mail.url}
                  onChange={(e) => setMail({ url: e.target.value })}
                  placeholder="https://…"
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
