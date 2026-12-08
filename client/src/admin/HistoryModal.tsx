import { useEffect, useState } from "react";
import { listRevisions, restoreRevision, type RevisionInfo } from "./dataLayer";
import type { LoadedDocument } from "./loadDocument";
import { Modal } from "./Modal";

interface Props {
  /** Сколько правок сейчас не сохранено: при откате они пропадут */
  changeCount: number;
  onRestored: (loaded: LoadedDocument) => void;
  onClose: () => void;
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

function formatWho(by: string): string {
  if (by === "import") return "first version (imported)";
  return by;
}

export function HistoryModal({ changeCount, onRestored, onClose }: Props) {
  const [items, setItems] = useState<RevisionInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    listRevisions()
      .then((r) => {
        if (alive) setItems(r);
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : "Could not load the history.");
      });
    return () => {
      alive = false;
    };
  }, []);

  async function restore(item: RevisionInfo) {
    const warning =
      changeCount > 0 ? `\n\nYou have ${changeCount} unsaved change(s): they will be lost.` : "";
    if (!window.confirm(`Restore the version from ${formatWhen(item.createdUtc)}?${warning}`)) return;

    setBusyId(item.id);
    setError(null);
    try {
      onRestored(await restoreRevision(item.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Restoring failed.");
      setBusyId(null);
    }
  }

  return (
    <Modal
      title="Version history"
      onClose={onClose}
      wide
      footer={
        <button type="button" className="adm-btn" onClick={onClose}>
          Close
        </button>
      }
    >
      <p className="adm-hint">
        Every saved change is kept as a version (the last 50). Restoring a version makes it the current site; nothing
        is deleted, so you can go back and forth.
      </p>

      {error && (
        <p className="adm-errors" role="alert" style={{ padding: "0.9rem 1rem" }}>
          {error}
        </p>
      )}
      {!items && !error && <p className="adm-hint">Loading…</p>}

      {items && (
        <ul className="adm-history">
          {items.map((item) => (
            <li key={item.id} className={item.current ? "is-current" : ""}>
              <div className="adm-history-main">
                <b>{formatWhen(item.createdUtc)}</b>
                <span>{formatWho(item.createdBy)}</span>
                {item.summary && <span>{item.summary}</span>}
              </div>
              {item.current ? (
                <span className="adm-history-badge">Current</span>
              ) : (
                <button
                  type="button"
                  className="adm-btn adm-btn--sm"
                  disabled={busyId !== null}
                  onClick={() => restore(item)}
                >
                  {busyId === item.id ? "Restoring…" : "Restore"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
