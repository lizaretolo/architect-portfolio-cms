import { useEffect, useMemo, useState } from "react";
import { deleteAnalytics } from "../api/analytics";
import { deleteErrorText } from "./AnalyticsDelete";
import {
  AnalyticsAccessError,
  AnalyticsHttpError,
  getVisits,
  type VisitEvent,
  type VisitFilter,
  type VisitLog,
  type VisitRecord,
} from "../api/analytics";
import {
  LOCALE,
  T,
  botReasonLabel,
  contactLabel,
  countryLabel,
  formatDuration,
  languageLabel,
  socialLabel,
} from "./analyticsText";
import type { AnalyticsProject } from "./AnalyticsModal";

/**
 * Вкладка «Visits» окна аналитики: все визиты за выбранный день (в часовом поясе администратора),
 * у каждого время до секунды, устройство, система, браузер, страна, источник и раскрывающаяся хронология:
 * какие страницы открывал, какие проекты смотрел и сколько, какие контакты нажимал или копировал.
 * Данные: GET /api/analytics/visits (сервер: AnalyticsVisitLog).
 */

const V = T.visits;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const toInput = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromInput = (s: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const time = (iso: string) =>
  new Date(iso).toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit", second: "2-digit" });

const DEVICE_ICON: Record<VisitRecord["device"]["type"], string> = {
  phone: "📱",
  tablet: "📱",
  desktop: "💻",
  bot: "🤖",
  unknown: "❔",
};

/**
 * События для хронологии визита:
 *  - первая страница уже в строке «Opened …» (начало визита) — её page_view не повторяем;
 *  - просмотр проекта клиент шлёт кусками (раз в 30 с и при уходе): подряд идущие куски одного проекта
 *    складываем в одну строку с суммарным временем и временем первого куска.
 */
function timeline(v: VisitRecord): VisitEvent[] {
  const out: VisitEvent[] = [];
  let entrySkipped = false;
  for (const e of v.events) {
    if (!entrySkipped && e.type === "page_view") {
      entrySkipped = true;
      if (e.target === v.path) continue;
    }
    const prev = out[out.length - 1];
    if (e.type === "project_view" && prev?.type === "project_view" && prev.projectId === e.projectId) {
      out[out.length - 1] = { ...prev, timeSpentMs: (prev.timeSpentMs ?? 0) + (e.timeSpentMs ?? 0) };
      continue;
    }
    out.push(e);
  }
  return out;
}

function describeError(error: unknown): string {
  if (error instanceof AnalyticsAccessError) return T.errors.access;
  if (error instanceof AnalyticsHttpError) return error.status === 404 ? T.errors.oldServer : T.errors.http(error.status);
  if (error instanceof TypeError) return T.errors.network;
  return T.errors.generic;
}

interface Props {
  projects?: AnalyticsProject[];
  /** Растёт при нажатии «Refresh» */
  reloadKey: number;
}

export function AnalyticsVisits({ projects, reloadKey }: Props) {
  const [day, setDay] = useState(() => startOfDay(new Date()));
  const [who, setWho] = useState<VisitFilter>("humans");
  const [state, setState] = useState<{ data: VisitLog | null; loading: boolean; error: string | null }>({
    data: null,
    loading: true,
    error: null,
  });
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [removing, setRemoving] = useState<number | null>(null);

  /** Удалить один визит (с вопросом «безвозвратно?»), сервер: POST /api/admin/analytics/delete mode visit */
  const removeVisit = async (id: number) => {
    if (!window.confirm("Delete this visit and all its actions permanently? This cannot be undone.")) return;
    setRemoving(id);
    try {
      await deleteAnalytics({ mode: "visit", visitId: id, dryRun: false });
      setState((s) =>
        s.data ? { ...s, data: { ...s.data, total: Math.max(0, s.data.total - 1), visits: s.data.visits.filter((x) => x.id !== id) } } : s,
      );
    } catch (e) {
      window.alert(deleteErrorText(e));
    } finally {
      setRemoving(null);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    getVisits(day, addDays(day, 1), who, controller.signal)
      .then((data) => setState({ data, loading: false, error: null }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState((s) => ({ ...s, loading: false, error: describeError(error) }));
      });
    return () => controller.abort();
  }, [day, who, reloadKey]);

  // Название проекта по id и по адресу страницы (/project/<slug>)
  const names = useMemo(() => {
    const byId = new Map<string, string>();
    const bySlug = new Map<string, string>();
    for (const p of projects ?? []) {
      byId.set(p.id, p.title || p.id);
      if (p.slug) bySlug.set(p.slug, p.title || p.slug);
    }
    return { byId, bySlug };
  }, [projects]);

  const pageLabel = (path: string) => {
    if (path === "/" || path === "") return V.homePage;
    const m = /^\/project\/([^/]+)/.exec(path);
    if (m) {
      let slug = m[1];
      try {
        slug = decodeURIComponent(slug);
      } catch {
        /* как есть */
      }
      return V.projectPage(names.bySlug.get(slug) ?? slug);
    }
    return path;
  };

  const eventText = (e: VisitEvent): string | null => {
    switch (e.type) {
      case "page_view":
        return V.page(pageLabel(e.target ?? "/"));
      case "project_view":
        return V.viewed(names.byId.get(e.projectId ?? "") ?? e.projectId ?? "?", formatDuration(e.timeSpentMs ?? 0));
      case "contact_click":
        return V.clicked(contactLabel(e.contactType ?? "unknown"));
      case "contact_copy":
        return V.copied(contactLabel(e.contactType ?? "unknown"));
      case "social_click":
        return V.social(socialLabel(e.target ?? "unknown"));
      default:
        return null;
    }
  };

  const toggle = (id: number) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const { data, loading, error } = state;
  const today = startOfDay(new Date());
  const isToday = day.getTime() === today.getTime();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const people = data ? new Set(data.visits.map((v) => v.visitor)).size : 0;

  return (
    <div className="an-visits">
      <div className="an-visits-bar">
        <div className="an-day" role="group" aria-label={V.dayLabel}>
          <button type="button" className="adm-btn adm-btn--sm an-day-step" onClick={() => setDay((d) => addDays(d, -1))} aria-label={V.prevDay}>
            ‹
          </button>
          <input
            type="date"
            className="an-day-input"
            value={toInput(day)}
            max={toInput(today)}
            onChange={(e) => {
              const d = fromInput(e.target.value);
              if (d) setDay(d);
            }}
            aria-label={V.dayLabel}
          />
          <button
            type="button"
            className="adm-btn adm-btn--sm an-day-step"
            onClick={() => setDay((d) => addDays(d, 1))}
            disabled={isToday}
            aria-label={V.nextDay}
          >
            ›
          </button>
          {!isToday && (
            <button type="button" className="adm-btn adm-btn--sm" onClick={() => setDay(today)}>
              {V.today}
            </button>
          )}
        </div>
        <div className="adm-tabs an-who" role="tablist" aria-label={V.filterLabel}>
          {(["humans", "bots", "all"] as const).map((w) => (
            <button
              key={w}
              type="button"
              role="tab"
              aria-selected={w === who}
              className={`adm-tab ${w === who ? "is-active" : ""}`}
              onClick={() => setWho(w)}
            >
              {V.filter[w]}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="an-error" role="alert">
          <span>{error}</span>
        </div>
      )}
      {!data && loading && <p className="an-loading">{T.loading}</p>}

      {data && (
        <div className={`an-content ${loading ? "is-loading" : ""}`}>
          <p className="an-hint an-visits-summary">
            <b>{V.summary(V.visitsCount(data.total), V.peopleCount(people))}</b> · {V.tzNote(tz)}
            {data.truncated && <> {V.truncated(data.visits.length, data.total)}</>}
          </p>

          {data.visits.length === 0 ? (
            <p className="an-empty an-empty--big">{V.empty}</p>
          ) : (
            <ol className="an-visit-list">
              {data.visits.map((v) => {
                const isOpen = open.has(v.id);
                const pages = v.events.filter((e) => e.type === "page_view").length;
                const projectsSeen = new Set(v.events.filter((e) => e.type === "project_view").map((e) => e.projectId)).size;
                const contacts = v.events.filter((e) => e.type === "contact_click" || e.type === "contact_copy" || e.type === "social_click").length;
                const source = v.referrerHost ? V.from(v.referrerHost) : V.direct;
                const device = [V.device[v.device.type] ?? v.device.type, v.device.os, v.device.browser].filter(Boolean).join(" · ");
                const place = [v.country ? countryLabel(v.country) : null, v.language ? languageLabel(v.language.split("-")[0]) : null]
                  .filter(Boolean)
                  .join(", ");
                return (
                  <li key={v.id} className={`an-visit ${isOpen ? "is-open" : ""} ${v.isBot ? "is-bot" : ""}`}>
                    <button type="button" className="an-visit-row" aria-expanded={isOpen} onClick={() => toggle(v.id)}>
                      <span className="an-visit-time">{time(v.start)}</span>
                      <span className="an-visit-dur">{formatDuration(v.durationMs)}</span>
                      <span className="an-visit-device" title={v.userAgent ?? undefined}>
                        <i aria-hidden="true">{DEVICE_ICON[v.device.type] ?? "❔"}</i> {device}
                      </span>
                      <span className="an-visit-place">{place || T.unknown}</span>
                      <span className="an-visit-source">{source}</span>
                      <span className="an-visit-tags">
                        {pages > 1 && <em>{V.actions.pages(pages)}</em>}
                        {projectsSeen > 0 && <em>{V.actions.projects(projectsSeen)}</em>}
                        {contacts > 0 && <em className="is-accent">{V.actions.contacts(contacts)}</em>}
                        {v.returning && <em>{V.returning}</em>}
                        {v.isBot && <em>{botReasonLabel(v.botReason ?? "unknown")}</em>}
                        {!v.isBot && !v.interacted && <em>{V.noInteraction}</em>}
                      </span>
                      <span className="an-visit-caret" aria-hidden="true">
                        {isOpen ? "−" : "+"}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="an-visit-detail">
                        <h4>{V.timeline}</h4>
                        <ol className="an-timeline">
                          <li>
                            <time>{time(v.start)}</time>
                            <span>{V.arrived(pageLabel(v.path), v.referrerHost ? V.from(v.referrer ?? v.referrerHost) : "")}</span>
                          </li>
                          {timeline(v).map((e, i) => {
                            const text = eventText(e);
                            if (!text) return null;
                            return (
                              <li key={i} className={`is-${e.type}`}>
                                <time>{time(e.at)}</time>
                                <span>{text}</span>
                              </li>
                            );
                          })}
                          <li className="is-end">
                            <time>{time(v.end)}</time>
                            <span>{V.left}</span>
                          </li>
                        </ol>
                        <button type="button" className="adm-btn adm-btn--sm an-visit-del" disabled={removing === v.id} onClick={() => removeVisit(v.id)}>
                          {removing === v.id ? "Deleting…" : "Delete this visit"}
                        </button>
                        <p className="an-visit-meta">
                          <span title={V.visitorHint}>{V.visitorTag(v.visitor)}</span>
                          {v.userAgent && (
                            <>
                              {" · "}
                              {V.userAgent}: <code>{v.userAgent}</code>
                            </>
                          )}
                        </p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          <p className="an-hint">{V.oldDataNote}</p>
        </div>
      )}
    </div>
  );
}
