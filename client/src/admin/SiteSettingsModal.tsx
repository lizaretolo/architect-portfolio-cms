import { useRef, useState, type FormEvent } from "react";
import { assetUrl } from "../utils/assets";
import { uid } from "./ids";
import { Modal } from "./Modal";
import type { AdminSite } from "./types";

interface Props {
  initial: AdminSite;
  onSave: (site: AdminSite) => void;
  onClose: () => void;
}

export function SiteSettingsModal({ initial, onSave, onClose }: Props) {
  const [site, setSite] = useState<AdminSite>(initial);
  const [urlInput, setUrlInput] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const errors: string[] = [];
  if (!site.title.trim()) errors.push("The site name is required");

  function pickFile(files: FileList | null) {
    const file = files && Array.from(files).find((f) => f.type.startsWith("image/"));
    if (!file) return;
    setSite((s) => ({ ...s, favicon: { id: uid(), url: URL.createObjectURL(file), file, x: 50, y: 50 } }));
  }

  function addByUrl() {
    const value = (urlInput ?? "").trim();
    if (!/^(https?:[/][/]|[/])/i.test(value)) return;
    setSite((s) => ({ ...s, favicon: { id: uid(), url: value, x: 50, y: 50 } }));
    setUrlInput(null);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (errors.length > 0) {
      setSubmitted(true);
      return;
    }
    onSave({ title: site.title.trim(), favicon: site.favicon });
  }

  return (
    <Modal
      title="Site settings"
      onClose={onClose}
      changes={site}
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="adm-site-form" className="adm-btn adm-btn--solid">
            Apply changes
          </button>
        </>
      }
    >
      <form id="adm-site-form" className="adm-form" onSubmit={handleSubmit} noValidate>
        <section className="adm-group">
          <h3>Site name</h3>
          <p className="adm-hint">Shown in the browser tab and in search results.</p>
          <label className="adm-field">
            <span>Name</span>
            <input
              type="text"
              maxLength={100}
              value={site.title}
              onChange={(e) => setSite((s) => ({ ...s, title: e.target.value }))}
              placeholder="e.g. Aleksandra Kowalska"
            />
          </label>
        </section>

        <section className="adm-group">
          <h3>Icon next to the name</h3>
          <p className="adm-hint">
            A square picture works best (it is shown very small). It is reduced automatically. Some browsers keep
            the old icon for a while after a change.
          </p>
          <div className="adm-main-image">
            <div className="adm-favicon">
              {site.favicon ? <img src={assetUrl(site.favicon.url)} alt="" /> : <span>No icon</span>}
            </div>
            <div className="adm-actions">
              <button type="button" className="adm-btn adm-btn--sm" onClick={() => fileRef.current?.click()}>
                {site.favicon ? "Replace file" : "Choose file"}
              </button>
              <button type="button" className="adm-btn adm-btn--sm" onClick={() => setUrlInput("")}>
                Use URL
              </button>
              {site.favicon && (
                <button
                  type="button"
                  className="adm-btn adm-btn--sm"
                  onClick={() => setSite((s) => ({ ...s, favicon: null }))}
                >
                  Remove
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

          {urlInput !== null && (
            <div className="adm-urlbox">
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
