import { useEffect, useState } from "react";
import {
  AnalyticsAccessError,
  AnalyticsHttpError,
  deleteAnalytics,
  type AnalyticsDeleteRequest,
  type AnalyticsDeleteResult,
} from "../api/analytics";
import { formatNumber } from "./analyticsText";

/** Слово, которое нужно ввести, чтобы удалить статистику (то же проверяет сервер) */
const WORD = "DELETE";

const toInput = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromInput = (s: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

export function deleteErrorText(error: unknown): string {
  if (error instanceof AnalyticsAccessError) return "No access. Log in to the admin again and retry.";
  if (error instanceof AnalyticsHttpError) {
    if (error.status === 404 || error.status === 405) return "The server cannot delete statistics yet. Update and restart the backend.";
    if (error.status === 429) return "Too many delete requests. Wait a few minutes and try again.";
    return `The server responded with error ${error.status}.`;
  }
  if (error instanceof TypeError) return "Could not reach the server. Check your connection and the backend.";
  return "Something went wrong.";
}

/**
 * Удаление статистики (окно аналитики → «Delete statistics…»): всё, за период, только ботов.
 * Защита от случайного нажатия: сначала видно, сколько визитов и событий будет удалено (запрос dryRun),
 * красная кнопка работает, только когда введено слово DELETE. Удаление безвозвратное (копий статистики нет).
 */
export function AnalyticsDelete({ onBack, onDeleted }: { onBack: () => void; onDeleted: () => void }) {
  const today = new Date();
  const [mode, setMode] = useState<"all" | "range">("range");
  const [bots, setBots] = useState(false);
  const [from, setFrom] = useState(() => toInput(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7)));
  const [to, setTo] = useState(() => toInput(today));
  const [word, setWord] = useState("");
  const [count, setCount] = useState<{ result: AnalyticsDeleteResult | null; loading: boolean; error: string | null }>({
    result: null,
    loading: true,
    error: null,
  });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<AnalyticsDeleteResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Конец периода включительно: до полуночи следующего дня (часовой пояс администратора)
  const start = fromInput(from);
  const endDay = fromInput(to);
  const end = endDay ? new Date(endDay.getFullYear(), endDay.getMonth(), endDay.getDate() + 1) : null;
  const rangeBad = mode === "range" && (!start || !end || end <= start);

  const request = (dryRun: boolean): AnalyticsDeleteRequest => ({
    mode,
    bots,
    from: mode === "range" ? start?.toISOString() : undefined,
    to: mode === "range" ? end?.toISOString() : undefined,
    dryRun,
    confirm: dryRun ? undefined : word.trim(),
  });

  // Сколько будет удалено: пересчитывается при каждом изменении выбора
  useEffect(() => {
    if (rangeBad) {
      setCount({ result: null, loading: false, error: null });
      return;
    }
    const controller = new AbortController();
    setCount((c) => ({ ...c, loading: true, error: null }));
    const timer = window.setTimeout(() => {
      deleteAnalytics(request(true), controller.signal)
        .then((result) => setCount({ result, loading: false, error: null }))
        .catch((e: unknown) => {
          if (!controller.signal.aborted) setCount({ result: null, loading: false, error: deleteErrorText(e) });
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, bots, from, to, rangeBad, done]);

  const n = count.result?.visits ?? 0;
  const armed = word.trim() === WORD && n > 0 && !count.loading && !busy && !rangeBad;

  const run = async () => {
    if (!armed) return;
    setBusy(true);
    setError(null);
    try {
      const result = await deleteAnalytics(request(false));
      setDone(result);
      setWord("");
      onDeleted();
    } catch (e) {
      setError(deleteErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const what = `${bots ? "bot " : ""}visits ${mode === "all" ? "of all time" : `from ${from} to ${to}`}`;

  return (
    <div className="an-del">
      <button type="button" className="adm-btn adm-btn--sm an-del-back" onClick={onBack}>
        ← Back to statistics
      </button>
      <h3 className="an-del-title">Delete statistics</h3>
      <p className="an-hint">
        Deleted visits and their actions disappear from all charts and lists for good: there is no copy and no undo. To delete
        one visit, open it in the Visits tab.
      </p>

      <fieldset className="an-del-group">
        <legend>What to delete</legend>
        <label className="an-del-choice">
          <input type="radio" name="an-del-mode" checked={mode === "range"} onChange={() => setMode("range")} />
          Visits in a period
        </label>
        {mode === "range" && (
          <div className="an-del-dates">
            <label>
              From <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label>
              to <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
            </label>
            <small>both days included, your time zone</small>
          </div>
        )}
        <label className="an-del-choice">
          <input type="radio" name="an-del-mode" checked={mode === "all"} onChange={() => setMode("all")} />
          All statistics, from the very beginning
        </label>
        <label className="an-del-choice an-del-bots">
          <input type="checkbox" checked={bots} onChange={(e) => setBots(e.target.checked)} />
          Only bots (people’s visits stay)
        </label>
      </fieldset>

      <div className="an-del-count" aria-live="polite">
        {rangeBad
          ? "Choose a correct period: the start must not be after the end."
          : count.error
            ? count.error
            : count.loading || !count.result
              ? "Counting…"
              : n === 0
                ? `Nothing to delete: there are no ${what}.`
                : `${formatNumber(n)} ${n === 1 ? "visit" : "visits"} and ${formatNumber(count.result.events)} actions will be deleted permanently (${what}).`}
      </div>

      {done && (
        <p className="an-del-done" role="status">
          Deleted: {formatNumber(done.visits)} visits and {formatNumber(done.events)} actions.
        </p>
      )}
      {error && (
        <p className="an-error" role="alert">
          {error}
        </p>
      )}

      <label className="an-del-word">
        <span>
          To confirm, type <b>{WORD}</b>
        </span>
        <input
          type="text"
          value={word}
          autoComplete="off"
          spellCheck={false}
          placeholder={WORD}
          onChange={(e) => setWord(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
        />
      </label>
      <button type="button" className="adm-btn adm-btn--danger an-del-go" disabled={!armed} onClick={run}>
        {busy ? "Deleting…" : n > 0 ? `Delete ${formatNumber(n)} ${n === 1 ? "visit" : "visits"} permanently` : "Delete permanently"}
      </button>
    </div>
  );
}
