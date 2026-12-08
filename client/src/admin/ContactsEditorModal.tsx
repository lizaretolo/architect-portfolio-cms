import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { langLabel } from "../data/translations";
import { labelForKind, type ContactKind } from "../utils/contacts";
import { KIND_OPTIONS, newContactRow, supportsAuto } from "./contactKinds";
import { ImageFocusDialog } from "./ImageFocusDialog";
import { assetUrl } from "../utils/assets";
import { uid } from "./ids";
import { Modal } from "./Modal";
import { LANGS, type AdminContactRow, type AdminProfile, type Lang, type LinkMode } from "./types";

interface Props {
  profile: AdminProfile;
  contacts: AdminContactRow[];
  onSave: (profile: AdminProfile, contacts: AdminContactRow[]) => void;
  onClose: () => void;
}

interface Intake {
  url: string;
  file?: File;
  editId?: string;
  x: number;
  y: number;
}

type LangMap = Partial<Record<Lang, string>>;
type ProfileTextField = "names" | "headerRole" | "drawerLine";

const trimMap = (m: LangMap): LangMap => {
  const out: LangMap = {};
  for (const l of LANGS) {
    const v = m[l];
    if (v !== undefined) out[l] = v.trim();
  }
  return out;
};

const firstText = (r: AdminContactRow): string =>
  r.texts.pl ?? LANGS.map((l) => r.texts[l]).find(Boolean) ?? "";

const LINK_RE = /^(https?:\/\/|mailto:|tel:)/i;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function TextControl(props: {
  multiline: boolean;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return props.multiline ? (
    <textarea rows={2} value={props.value} placeholder={props.placeholder} onChange={(e) => props.onChange(e.target.value)} />
  ) : (
    <input type="text" value={props.value} placeholder={props.placeholder} onChange={(e) => props.onChange(e.target.value)} />
  );
}

export function ContactsEditorModal({ profile: initialProfile, contacts, onSave, onClose }: Props) {
  const [profile, setProfile] = useState<AdminProfile>(initialProfile);
  const [rows, setRows] = useState<AdminContactRow[]>(contacts);
  const [lang, setLang] = useState<Lang>("pl");
  const [newKind, setNewKind] = useState<ContactKind>("email");
  const [submitted, setSubmitted] = useState(false);
  const [intake, setIntake] = useState<Intake | null>(null);
  const [urlInput, setUrlInput] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // ---------- проверка ----------
  const errors: string[] = [];
  if (!profile.initials.trim()) errors.push("Initials are required");
  if (!LANGS.some((l) => (profile.names[l] ?? "").trim())) errors.push("Name is required (in at least one language)");
  rows.forEach((r, i) => {
    const n = i + 1;
    const hasText = LANGS.some((l) => (r.texts[l] ?? "").trim());
    const url = r.url.trim();
    if (r.linkMode === "custom" && !url) errors.push(`Row ${n}: link address is empty`);
    if (r.linkMode === "custom" && url && !LINK_RE.test(url)) {
      errors.push(`Row ${n}: link must start with https://, mailto: or tel:`);
    }
    if (r.linkMode === "auto" && !hasText) errors.push(`Row ${n}: the automatic link needs a text`);
    if (r.linkMode !== "custom" && !hasText) errors.push(`Row ${n}: add a text`);
    if (r.inFooter && r.linkMode === "none") errors.push(`Row ${n}: a row shown in the footer needs a link`);
    if (r.kind === "other" && !LANGS.some((l) => (r.customLabel[l] ?? "").trim())) {
      errors.push(`Row ${n}: add a label`);
    }
  });

  // ---------- профиль ----------
  function setProfileText(field: ProfileTextField, value: string) {
    setProfile((p) => ({ ...p, [field]: { ...p[field], [lang]: value } }));
  }

  // ---------- строки ----------
  const patchRow = (id: string, patch: Partial<AdminContactRow>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  function moveRow(id: string, dir: -1 | 1) {
    setRows((rs) => {
      const list = [...rs];
      const i = list.findIndex((r) => r.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return rs;
      [list[i], list[j]] = [list[j], list[i]];
      return list;
    });
  }

  function changeKind(r: AdminContactRow, kind: ContactKind) {
    patchRow(r.id, {
      kind,
      linkMode: r.linkMode === "auto" && !supportsAuto(kind) ? "custom" : r.linkMode,
    });
  }

  function toggleSame(r: AdminContactRow, same: boolean) {
    const v = firstText(r);
    patchRow(r.id, same ? { sameText: true, texts: { pl: v } } : { sameText: false, texts: { pl: v, en: v, uk: v } });
  }

  // ---------- фото ----------
  function pickFile(files: FileList | null) {
    const file = files && Array.from(files).find((f) => f.type.startsWith("image/"));
    if (!file) return;
    setIntake({ url: URL.createObjectURL(file), file, x: 50, y: 50 });
  }

  function addByUrl() {
    const value = (urlInput ?? "").trim();
    if (!/^(https?:\/\/|\/)/i.test(value)) return;
    setIntake({ url: value, x: 50, y: 50 });
    setUrlInput(null);
  }

  function applyIntake(cur: Intake, x: number, y: number) {
    if (cur.editId) {
      setProfile((p) => ({ ...p, avatar: p.avatar ? { ...p.avatar, x, y } : p.avatar }));
    } else {
      setProfile((p) => ({ ...p, avatar: { id: uid(), url: cur.url, file: cur.file, x, y } }));
    }
    setIntake(null);
  }

  function cancelIntake(cur: Intake) {
    if (cur.file && !cur.editId) URL.revokeObjectURL(cur.url);
    setIntake(null);
  }

  // ---------- сохранение окна ----------
  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (intake) return;
    if (errors.length > 0) {
      setSubmitted(true);
      return;
    }
    onSave(
      {
        ...profile,
        initials: profile.initials.trim(),
        names: trimMap(profile.names),
        headerRole: trimMap(profile.headerRole),
        drawerLine: trimMap(profile.drawerLine),
      },
      rows.map((r) => ({ ...r, url: r.url.trim(), texts: trimMap(r.texts), customLabel: trimMap(r.customLabel) }))
    );
  }

  return (
    <>
      <Modal
        title="Edit header & contacts"
        onClose={onClose}
        changes={[profile, rows]}
        wide
        footer={
          <>
            <button type="button" className="adm-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" form="adm-contacts-form" className="adm-btn adm-btn--solid">
              Apply changes
            </button>
          </>
        }
      >
        <form id="adm-contacts-form" className="adm-form" onSubmit={handleSubmit} noValidate>
          {/* ---- Профиль ---- */}
          <section className="adm-group">
            <h3>Header and menu title</h3>
            <p className="adm-hint">
              Used in the site header (circle with initials, name, profession) and at the top of the contacts menu.
              An empty field falls back to PL, then EN, then UK.
            </p>

            <div className="adm-fields adm-fields--2" style={{ marginBottom: "1.25rem" }}>
              <Field label="Initials in the circle">
                <input
                  type="text"
                  maxLength={3}
                  value={profile.initials}
                  onChange={(e) => setProfile((p) => ({ ...p, initials: e.target.value }))}
                  placeholder="AK"
                />
              </Field>
            </div>

            <div className="adm-tabs" role="tablist">
              {LANGS.map((l) => (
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
            </div>

            <div className="adm-fields">
              <Field label="Name">
                <input
                  type="text"
                  value={profile.names[lang] ?? ""}
                  onChange={(e) => setProfileText("names", e.target.value)}
                  placeholder="e.g. Aleksandra Kowalska"
                />
              </Field>
              <Field label="Profession in the header (under the name)">
                <input
                  type="text"
                  value={profile.headerRole[lang] ?? ""}
                  onChange={(e) => setProfileText("headerRole", e.target.value)}
                  placeholder="e.g. Architekt"
                />
              </Field>
              <Field label="Line under the name in the menu">
                <input
                  type="text"
                  value={profile.drawerLine[lang] ?? ""}
                  onChange={(e) => setProfileText("drawerLine", e.target.value)}
                  placeholder="e.g. Architektka / Warszawa"
                />
              </Field>
            </div>
          </section>

          {/* ---- Фото в меню ---- */}
          <section className="adm-group">
            <h3>Photo in the menu</h3>
            <div className="adm-main-image">
              <div className="adm-thumb adm-thumb--avatar">
                {profile.avatar ? (
                  <img
                    src={assetUrl(profile.avatar.url)}
                    alt=""
                    style={{ objectPosition: `${profile.avatar.x}% ${profile.avatar.y}%` }}
                  />
                ) : (
                  <span>No photo</span>
                )}
              </div>
              <div className="adm-actions">
                <button type="button" className="adm-btn adm-btn--sm" onClick={() => fileRef.current?.click()}>
                  {profile.avatar ? "Replace file" : "Choose file"}
                </button>
                <button type="button" className="adm-btn adm-btn--sm" onClick={() => setUrlInput("")}>
                  Use URL
                </button>
                {profile.avatar && (
                  <button
                    type="button"
                    className="adm-btn adm-btn--sm"
                    onClick={() =>
                      setIntake({
                        url: profile.avatar!.url,
                        editId: profile.avatar!.id,
                        x: profile.avatar!.x,
                        y: profile.avatar!.y,
                      })
                    }
                  >
                    Adjust position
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

          {/* ---- Контакты ---- */}
          <section className="adm-group">
            <h3>Contact rows</h3>
            <p className="adm-hint">
              Each row has a label on the left (set by its type) and a text on the right. The text can be a link, a
              plain text, or just a link. The copyright line at the bottom of the menu is fixed; only the year updates
              by itself.
            </p>

            <div className="adm-rows">
              {rows.map((r, i) => {
                const multiline = r.kind === "address" || r.kind === "other";
                return (
                  <div key={r.id} className="adm-rowcard">
                    <div className="adm-rowcard-head">
                      <select
                        className="adm-select"
                        value={r.kind}
                        onChange={(e) => changeKind(r, e.target.value as ContactKind)}
                        aria-label="Row type"
                      >
                        {KIND_OPTIONS.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </select>
                      <div className="adm-gitem-actions">
                        <button
                          type="button"
                          className="adm-mini"
                          disabled={i === 0}
                          onClick={() => moveRow(r.id, -1)}
                          aria-label="Move up"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="adm-mini"
                          disabled={i === rows.length - 1}
                          onClick={() => moveRow(r.id, 1)}
                          aria-label="Move down"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="adm-mini adm-mini--danger"
                          onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    {r.kind === "other" ? (
                      <div className="adm-fields adm-fields--3">
                        {LANGS.map((l) => (
                          <Field key={l} label={`Label (${langLabel(l)})`}>
                            <input
                              type="text"
                              value={r.customLabel[l] ?? ""}
                              onChange={(e) => patchRow(r.id, { customLabel: { ...r.customLabel, [l]: e.target.value } })}
                            />
                          </Field>
                        ))}
                      </div>
                    ) : (
                      <p className="adm-hint adm-hint--tight">
                        Label on the site: {LANGS.map((l) => `${langLabel(l)} ${labelForKind(r.kind, l)}`).join(" · ")}
                      </p>
                    )}

                    <div className="adm-fields">
                      {r.sameText ? (
                        <Field label="Text">
                          <TextControl
                            multiline={multiline}
                            value={firstText(r)}
                            onChange={(v) => patchRow(r.id, { texts: { pl: v } })}
                          />
                        </Field>
                      ) : (
                        <div className="adm-fields adm-fields--3">
                          {LANGS.map((l) => (
                            <Field key={l} label={`Text (${langLabel(l)})`}>
                              <TextControl
                                multiline={multiline}
                                value={r.texts[l] ?? ""}
                                onChange={(v) => patchRow(r.id, { texts: { ...r.texts, [l]: v } })}
                              />
                            </Field>
                          ))}
                        </div>
                      )}
                      <label className="adm-check adm-check--tight">
                        <input type="checkbox" checked={!r.sameText} onChange={(e) => toggleSame(r, !e.target.checked)} />
                        <span>Different text for each language</span>
                      </label>
                      <div className="adm-checks">
                        <label className="adm-check adm-check--tight">
                          <input
                            type="checkbox"
                            checked={r.inMenu}
                            onChange={(e) => patchRow(r.id, { inMenu: e.target.checked })}
                          />
                          <span>Show in the menu</span>
                        </label>
                        <label className="adm-check adm-check--tight">
                          <input
                            type="checkbox"
                            checked={r.inFooter}
                            onChange={(e) => patchRow(r.id, { inFooter: e.target.checked })}
                          />
                          <span>Show in the footer (as a link)</span>
                        </label>
                      </div>

                      <Field label="Link">
                        <select
                          className="adm-select"
                          value={r.linkMode}
                          onChange={(e) => patchRow(r.id, { linkMode: e.target.value as LinkMode })}
                        >
                          <option value="none">No link (plain text)</option>
                          <option value="custom">Own link</option>
                          {supportsAuto(r.kind) && (
                            <option value="auto">Automatic ({r.kind === "email" ? "mailto:" : "tel:"})</option>
                          )}
                        </select>
                      </Field>
                      {r.linkMode === "custom" && (
                        <Field label="Link address (the text may stay empty: the link is shown instead)">
                          <input
                            type="text"
                            value={r.url}
                            onChange={(e) => patchRow(r.id, { url: e.target.value })}
                            placeholder="https://…"
                          />
                        </Field>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="adm-actions">
              <select
                className="adm-select adm-select--inline"
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as ContactKind)}
                aria-label="Type of the new row"
              >
                {KIND_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="adm-btn adm-btn--sm adm-btn--solid"
                onClick={() => setRows((rs) => [...rs, newContactRow(newKind)])}
              >
                + Add row
              </button>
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

      {intake && (
        <ImageFocusDialog
          key={`${intake.url}|${intake.editId ?? "new"}`}
          src={assetUrl(intake.url)}
          kind="avatar"
          initial={{ x: intake.x, y: intake.y }}
          onApply={(x, y) => applyIntake(intake, x, y)}
          onCancel={() => cancelIntake(intake)}
        />
      )}
    </>
  );
}
