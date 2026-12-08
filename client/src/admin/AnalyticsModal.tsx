import { useEffect, useMemo, useState } from "react";
import { Modal } from "./Modal";
import {
  AnalyticsAccessError,
  AnalyticsHttpError,
  getAnalyticsStats,
  type AnalyticsStats,
  type NamedCount,
  type SeriesPoint,
  type StatsRange,
} from "../api/analytics";
import { HBars, SplitBar, TrendChart, type BarItem } from "./AnalyticsCharts";
import { AnalyticsVisits } from "./AnalyticsVisits";
import { AnalyticsDelete } from "./AnalyticsDelete";
import {
  LOCALE,
  SUSPICIOUS_REASONS,
  T,
  botReasonLabel,
  contactLabel,
  countryLabel,
  formatBucketFull,
  formatDuration,
  formatNumber,
  formatPercent,
  languageLabel,
  regionLabel,
  socialLabel,
} from "./analyticsText";

type PeriodId = "today" | "days" | "weeks" | "months" | "all";

// Last 24 h = by hour, Daily = 30 days by day, Weekly = 13 weeks, Monthly = 12 months, All time = since the first visit
const PERIODS: ReadonlyArray<{ id: PeriodId; range: StatsRange; label: string }> = [
  { id: "today", range: "day", label: T.periods.today },
  { id: "days", range: "month", label: T.periods.days },
  { id: "weeks", range: "quarter", label: T.periods.weeks },
  { id: "months", range: "year", label: T.periods.months },
  { id: "all", range: "all", label: T.periods.all },
];

interface AnalyticsModalProps {
  onClose: () => void;
  /**
   * Проекты сайта (из черновика админки), в том числе спрятанные: названия для рейтинга.
   * Проекта, которого здесь нет (удалён), в рейтинге не показываем; спрятанный остаётся с пометкой.
   * Без списка рейтинг показывает все id как есть.
   */
  projects?: AnalyticsProject[];
}

export interface AnalyticsProject {
  id: string;
  title: string;
  hidden: boolean;
  /** Адрес страницы проекта (/project/<slug>): в истории визитов «перешёл на страницу “Название”» */
  slug?: string;
}

interface LoadState {
  data: AnalyticsStats | null;
  loading: boolean;
  error: string | null;
  updatedAt: Date | null;
}

function describeError(error: unknown): string {
  if (error instanceof AnalyticsAccessError) return T.errors.access;
  if (error instanceof AnalyticsHttpError) return T.errors.http(error.status);
  if (error instanceof TypeError) return T.errors.network; // fetch не достучался до сервера
  return T.errors.generic;
}

function sum(items: NamedCount[]): number {
  return items.reduce((total, item) => total + item.count, 0);
}

function findExtremes(series: SeriesPoint[]): { peak: SeriesPoint; quiet: SeriesPoint | null } | null {
  const first = series[0];
  if (!first || series.every((p) => p.humans === 0)) return null;

  const peak = series.reduce((best, p) => (p.humans > best.humans ? p : best), first);

  // «Реже всего» ищем только после первого дня с посетителями (раньше данных просто не было)
  // и без последнего интервала, который ещё не закончился и почти всегда выглядит «тихим»
  const start = series.findIndex((p) => p.humans > 0);
  const end = series.length > 2 ? series.length - 1 : series.length;
  const complete = series.slice(start, end);
  if (complete.length < 2) return { peak, quiet: null };

  const quiet = complete.reduce((best, p) => (p.humans < best.humans ? p : best), complete[0] ?? first);
  return { peak, quiet: quiet.bucket === peak.bucket ? null : quiet };
}

function toBars(items: NamedCount[], label: (key: string) => string, total: number): BarItem[] {
  return items.map((item) => ({
    key: item.key,
    label: label(item.key),
    value: item.count,
    note: formatPercent(item.count, total),
  }));
}

export function AnalyticsModal({ onClose, projects }: AnalyticsModalProps) {
  const projectById = useMemo(() => (projects ? new Map(projects.map((p) => [p.id, p])) : null), [projects]);
  const [period, setPeriod] = useState<PeriodId>("days");
  // Overview — сводка за период, Visits — история визитов по дням (AnalyticsVisits.tsx)
  const [tab, setTab] = useState<"overview" | "visits">("overview");
  const [reloadKey, setReloadKey] = useState(0);
  /** Открыта панель удаления статистики (вместо вкладок) */
  const [deleting, setDeleting] = useState(false);
  const [showBots, setShowBots] = useState(false);
  const [botDetails, setBotDetails] = useState(false);
  const [state, setState] = useState<LoadState>({ data: null, loading: true, error: null, updatedAt: null });

  const range: StatsRange = PERIODS.find((p) => p.id === period)?.range ?? "month";

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));

    getAnalyticsStats(range, controller.signal)
      .then((data) => setState({ data, loading: false, error: null, updatedAt: new Date() }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState((s) => ({ ...s, loading: false, error: describeError(error) }));
      });

    return () => controller.abort();
  }, [range, reloadKey]);

  const { data, loading, error, updatedAt } = state;

  const view = useMemo(() => {
    if (!data) return null;

    const copies = sum(data.contacts.copies);
    const clicks = sum(data.contacts.clicks);

    let known = 0;
    let suspicious = 0;
    for (const reason of data.humanVsBot.botReasons) {
      if (SUSPICIOUS_REASONS.has(reason.key)) suspicious += reason.count;
      else known += reason.count;
    }

    return {
      copies,
      clicks,
      known,
      suspicious,
      extremes: findExtremes(data.series),
      suspiciousReasons: data.humanVsBot.botReasons.filter((r) => SUSPICIOUS_REASONS.has(r.key)),
      knownReasons: data.humanVsBot.botReasons.filter((r) => !SUSPICIOUS_REASONS.has(r.key)).slice(0, 6),
    };
  }, [data]);

  const footer = (
    <>
      {!deleting && (
        <button type="button" className="adm-btn adm-btn--sm an-del-open" onClick={() => setDeleting(true)}>
          Delete statistics…
        </button>
      )}
      {updatedAt && <span className="an-updated">{T.updatedAt(updatedAt.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" }))}</span>}
      <button type="button" className="adm-btn adm-btn--sm" onClick={() => setReloadKey((k) => k + 1)} disabled={loading}>
        {T.refresh}
      </button>
      <button type="button" className="adm-btn adm-btn--sm adm-btn--solid" onClick={onClose}>
        {T.close}
      </button>
    </>
  );

  return (
    <Modal title={T.title} onClose={onClose} wide className="adm-modal--analytics" footer={footer}>
      <div className="an" aria-busy={loading}>
        {deleting ? (
          <AnalyticsDelete onBack={() => setDeleting(false)} onDeleted={() => setReloadKey((k) => k + 1)} />
        ) : (
        <>
        <div className="an-views" role="tablist" aria-label={T.viewsLabel}>
          {(["overview", "visits"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={v === tab}
              className={`an-view ${v === tab ? "is-active" : ""}`}
              onClick={() => setTab(v)}
            >
              {T.views[v]}
            </button>
          ))}
        </div>

        {tab === "visits" ? (
          <AnalyticsVisits projects={projects} reloadKey={reloadKey} />
        ) : (
        <>
        <div className="adm-tabs" role="tablist" aria-label={T.periodsLabel}>
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={p.id === period}
              className={`adm-tab ${p.id === period ? "is-active" : ""}`}
              onClick={() => setPeriod(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="an-error" role="alert">
            <span>{error}</span>
            <button type="button" className="adm-btn adm-btn--sm" onClick={() => setReloadKey((k) => k + 1)}>
              {T.errors.retry}
            </button>
          </div>
        )}

        {!data && loading && <p className="an-loading">{T.loading}</p>}

        {data && view && (
          <div className={`an-content ${loading ? "is-loading" : ""}`}>
            {/* ---------- KPI ---------- */}
            <div className="an-kpis">
              <div className="an-kpi">
                <span className="an-kpi-label">{T.kpi.unique}</span>
                <b className="an-kpi-value">{formatNumber(data.totals.uniqueVisitors)}</b>
                <span className="an-kpi-sub">{T.kpi.uniqueSub(formatNumber(data.totals.humans))}</span>
              </div>

              <div className="an-kpi">
                <span className="an-kpi-label">{T.kpi.humansVsBots}</span>
                <b className="an-kpi-value">
                  {formatNumber(data.humanVsBot.humans)}
                  <i> / </i>
                  {formatNumber(data.humanVsBot.bots)}
                </b>
                <SplitBar humans={data.humanVsBot.humans} bots={data.humanVsBot.bots} />
                <span className="an-kpi-sub">
                  {T.kpi.humansShort} · {T.kpi.botsShort} ({data.totals.botShare.toLocaleString(LOCALE)}%)
                </span>
                {data.humanVsBot.bots === 0 ? (
                  <span className="an-pill">{T.bots.noneFound}</span>
                ) : (
                  <button
                    type="button"
                    className="an-pill an-pill--button"
                    aria-expanded={botDetails}
                    onClick={() => setBotDetails((v) => !v)}
                  >
                    {T.bots.suspicious(formatNumber(view.suspicious))} ·{" "}
                    {botDetails ? T.bots.hideDetails : T.bots.showDetails}
                  </button>
                )}
              </div>

              <div className="an-kpi">
                <span className="an-kpi-label">{T.kpi.avgTime}</span>
                <b className="an-kpi-value">
                  {data.totals.avgSessionMs === null ? "—" : formatDuration(data.totals.avgSessionMs)}
                </b>
                <span className="an-kpi-sub">
                  {data.totals.avgSessionMs === null ? T.kpi.avgTimeNone : T.kpi.avgTimeSub}
                </span>
              </div>

              <div className="an-kpi">
                <span className="an-kpi-label">{T.kpi.contacts}</span>
                <b className="an-kpi-value">{formatNumber(view.copies + view.clicks)}</b>
                <span className="an-kpi-sub">
                  {T.kpi.contactsSub(formatNumber(view.copies), formatNumber(view.clicks))}
                </span>
              </div>
            </div>

            {botDetails && data.humanVsBot.bots > 0 && (
              <div className="an-note">
                <p>
                  <b>{T.bots.known(formatNumber(view.known))}</b> {T.bots.knownHint}
                </p>
                {view.knownReasons.length > 0 && (
                  <ul className="an-tags">
                    {view.knownReasons.map((r) => (
                      <li key={r.key}>
                        {botReasonLabel(r.key)} <b>{formatNumber(r.count)}</b>
                      </li>
                    ))}
                  </ul>
                )}
                <p>
                  <b>{T.bots.suspiciousTitle(formatNumber(view.suspicious))}</b> {T.bots.suspiciousHint}
                </p>
                {view.suspiciousReasons.length > 0 && (
                  <ul className="an-tags">
                    {view.suspiciousReasons.map((r) => (
                      <li key={r.key}>
                        {botReasonLabel(r.key)} <b>{formatNumber(r.count)}</b>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="an-note-foot">{T.bots.note}</p>
              </div>
            )}

            {data.totals.visits === 0 && <p className="an-empty an-empty--big">{T.emptyPeriod}</p>}

            {/* ---------- Динамика ---------- */}
            <section className="an-section">
              <div className="an-section-head">
                <h3>{T.trend.title}</h3>
                <label className="adm-check adm-check--tight">
                  <input type="checkbox" checked={showBots} onChange={(e) => setShowBots(e.target.checked)} />
                  {T.trend.showBots}
                </label>
              </div>

              <ul className="an-legend">
                <li>
                  <i className="an-swatch an-swatch--humans" />
                  {T.trend.visits}
                </li>
                <li>
                  <i className="an-swatch an-swatch--unique" />
                  {T.trend.unique}
                </li>
                {showBots && (
                  <li>
                    <i className="an-swatch an-swatch--bots" />
                    {T.trend.bots}
                  </li>
                )}
              </ul>

              <TrendChart series={data.series} bucket={data.bucket} showBots={showBots} />

              {view.extremes && (
                <p className="an-hint">
                  {T.trend.peakLine(
                    formatBucketFull(view.extremes.peak.bucket, data.bucket),
                    formatNumber(view.extremes.peak.humans),
                  )}
                  {view.extremes.quiet && (
                    <>
                      {"; "}
                      {T.trend.quietLine(
                        formatBucketFull(view.extremes.quiet.bucket, data.bucket),
                        formatNumber(view.extremes.quiet.humans),
                      )}
                    </>
                  )}
                  . {T.trend.utcNote}
                </p>
              )}
            </section>

            {/* ---------- Проекты ---------- */}
            <section className="an-section">
              <div className="an-section-head">
                <h3>{T.projects.title}</h3>
              </div>
              <p className="an-hint">{T.projects.hint}</p>
              <HBars
                empty={T.projects.empty}
                formatValue={formatDuration}
                items={data.topProjects
                  // Удалённые проекты из рейтинга убираем (их нет среди проектов сайта), спрятанные оставляем
                  .filter((p) => !projectById || projectById.has(p.projectId))
                  .map((p) => {
                    const project = projectById?.get(p.projectId);
                    const title = project?.title || p.projectId;
                    return {
                      key: p.projectId,
                      label: project?.hidden ? `${title} ${T.projects.hiddenMark}` : title,
                      value: p.totalTimeMs,
                      note: T.projects.note(p.views, formatDuration(p.avgTimeMs), p.uniqueViewers),
                    };
                  })}
              />
            </section>

            {/* ---------- Контакты ---------- */}
            <section className="an-section">
              <div className="an-section-head">
                <h3>{T.contacts.title}</h3>
              </div>
              <div className="an-cols an-cols--3">
                <div>
                  <h4>{T.contacts.copies}</h4>
                  <HBars
                    empty={T.contacts.empty}
                    items={data.contacts.copies.map((c) => ({ key: c.key, label: contactLabel(c.key), value: c.count }))}
                  />
                </div>
                <div>
                  <h4>{T.contacts.clicks}</h4>
                  <HBars
                    empty={T.contacts.empty}
                    items={data.contacts.clicks.map((c) => ({ key: c.key, label: contactLabel(c.key), value: c.count }))}
                  />
                </div>
                <div>
                  <h4>{T.contacts.socials}</h4>
                  <HBars
                    empty={T.contacts.empty}
                    items={data.socials.map((c) => ({ key: c.key, label: socialLabel(c.key), value: c.count }))}
                  />
                </div>
              </div>
              <p className="an-hint">{T.contacts.selfHint}</p>
            </section>

            {/* ---------- География и языки ---------- */}
            <section className="an-section">
              <div className="an-section-head">
                <h3>{T.geo.title}</h3>
              </div>
              <div className={`an-cols ${data.regions.length > 0 ? "an-cols--3" : "an-cols--2"}`}>
                <div>
                  <h4>{T.geo.countries}</h4>
                  <HBars empty={T.geo.empty} items={toBars(data.countries, countryLabel, data.totals.humans)} />
                </div>
                {data.regions.length > 0 && (
                  <div>
                    <h4>{T.geo.regions}</h4>
                    <HBars empty={T.geo.empty} items={toBars(data.regions, regionLabel, data.totals.humans)} />
                  </div>
                )}
                <div>
                  <h4>{T.geo.languages}</h4>
                  <HBars empty={T.geo.empty} items={toBars(data.languages, languageLabel, data.totals.humans)} />
                </div>
              </div>
              {data.countries.length > 0 && data.countries.every((c) => c.key === "unknown") && (
                <p className="an-hint">{T.geo.noGeoHint}</p>
              )}
            </section>
          </div>
        )}
        </>
        )}
        </>
        )}
      </div>
    </Modal>
  );
}
