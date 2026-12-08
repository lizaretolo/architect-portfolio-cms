import { API_URL } from "../utils/apiUrl";

/** Значения параметра ?range= на бэкенде (day и week тоже есть, но в интерфейсе не используются). */
export type StatsRange = "day" | "month" | "quarter" | "year" | "all";

/** Шаг графика, который выбрал сервер. */
export type BucketKind = "hour" | "day" | "week" | "month";

export interface NamedCount {
  key: string;
  count: number;
}

export interface SeriesPoint {
  /** Начало интервала, ISO-строка в UTC */
  bucket: string;
  humans: number;
  bots: number;
  uniqueVisitors: number;
}

export interface TopProject {
  projectId: string;
  /** Сколько визитов смотрели проект */
  views: number;
  uniqueViewers: number;
  totalTimeMs: number;
  avgTimeMs: number;
}

export interface AnalyticsStats {
  range: string;
  rangeStart: string;
  rangeEnd: string;
  bucket: BucketKind;
  totals: {
    visits: number;
    humans: number;
    bots: number;
    botShare: number;
    uniqueVisitors: number;
    /** null, пока нет ни одного визита с замером длительности */
    avgSessionMs: number | null;
  };
  series: SeriesPoint[];
  humanVsBot: {
    humans: number;
    bots: number;
    botReasons: NamedCount[];
  };
  topProjects: TopProject[];
  contacts: {
    copies: NamedCount[];
    clicks: NamedCount[];
  };
  socials: NamedCount[];
  countries: NamedCount[];
  /** Ключ вида "PL-MZ" (страна-регион). Пусто, если прокси не передаёт регион. */
  regions: NamedCount[];
  languages: NamedCount[];
  referrers: NamedCount[];
}

/** 401/403: сессия администратора закончилась. */
export class AnalyticsAccessError extends Error {
  constructor() {
    super("Access denied");
    this.name = "AnalyticsAccessError";
  }
}

export class AnalyticsHttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`API error ${status}`);
    this.name = "AnalyticsHttpError";
    this.status = status;
  }
}

// ---------- История визитов (вкладка «Visits», GET /api/analytics/visits) ----------

export type VisitFilter = "humans" | "bots" | "all";

export interface VisitEvent {
  /** ISO, UTC. У новых визитов — момент события, у старых — время прихода пакета (до 30 с позже) */
  at: string;
  type: "project_view" | "contact_copy" | "contact_click" | "social_click" | "page_view" | string;
  projectId: string | null;
  timeSpentMs: number | null;
  contactType: string | null;
  /** social_click: имя соцсети; page_view: путь страницы */
  target: string | null;
}

export interface VisitRecord {
  id: number;
  start: string;
  end: string;
  durationMs: number;
  /** Короткая обезличенная метка посетителя: одинаковая у визитов одного человека (на рабочем сервере — в пределах дня) */
  visitor: string;
  returning: boolean;
  device: { type: "phone" | "tablet" | "desktop" | "bot" | "unknown"; os: string | null; browser: string | null };
  userAgent: string | null;
  path: string;
  referrerHost: string | null;
  referrer: string | null;
  language: string | null;
  country: string | null;
  region: string | null;
  isBot: boolean;
  botReason: string | null;
  interacted: boolean;
  events: VisitEvent[];
}

export interface VisitLog {
  from: string;
  to: string;
  total: number;
  /** Визитов больше 500: показаны самые поздние */
  truncated: boolean;
  visits: VisitRecord[];
}

export async function getVisits(from: Date, to: Date, who: VisitFilter, signal?: AbortSignal): Promise<VisitLog> {
  const q = new URLSearchParams({ from: from.toISOString(), to: to.toISOString(), who });
  const res = await fetch(`${API_URL}/api/analytics/visits?${q}`, { credentials: "include", signal });
  if (res.status === 401 || res.status === 403) throw new AnalyticsAccessError();
  if (!res.ok) throw new AnalyticsHttpError(res.status);
  return (await res.json()) as VisitLog;
}

export async function getAnalyticsStats(range: StatsRange, signal?: AbortSignal): Promise<AnalyticsStats> {
  const res = await fetch(`${API_URL}/api/analytics/stats?range=${encodeURIComponent(range)}`, {
    credentials: "include", // кука администратора
    signal,
  });

  if (res.status === 401 || res.status === 403) throw new AnalyticsAccessError();
  if (!res.ok) throw new AnalyticsHttpError(res.status);

  return (await res.json()) as AnalyticsStats;
}

// ---------- Удаление статистики (окно аналитики, POST /api/admin/analytics/delete) ----------
// Сервер: Endpoints/AnalyticsEndpoints.cs MapAnalyticsAdminEndpoints. Сначала dryRun — сколько будет удалено,
// потом удаление; для массового удаления сервер требует confirm = "DELETE"

export interface AnalyticsDeleteRequest {
  mode: "all" | "range" | "visit";
  /** Только боты (для all и range) */
  bots?: boolean;
  from?: string;
  to?: string;
  visitId?: number;
  dryRun: boolean;
  confirm?: string;
}

export interface AnalyticsDeleteResult {
  visits: number;
  events: number;
  deleted: boolean;
}

export async function deleteAnalytics(req: AnalyticsDeleteRequest, signal?: AbortSignal): Promise<AnalyticsDeleteResult> {
  const res = await fetch(`${API_URL}/api/admin/analytics/delete`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
    signal,
  });
  if (res.status === 401 || res.status === 403) throw new AnalyticsAccessError();
  if (!res.ok) throw new AnalyticsHttpError(res.status);
  return (await res.json()) as AnalyticsDeleteResult;
}
