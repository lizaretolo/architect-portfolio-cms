// Фальшивая статистика для демо. Визиты придумываются по дням детерминированно (одинаковые при каждом открытии),
// а сводка считается из них же — поэтому графики, журнал визитов и удаление согласованы между собой.
import type { AnalyticsDeleteRequest, AnalyticsStats, BucketKind, NamedCount, StatsRange, VisitEvent, VisitRecord } from "../api/analytics";
import { DEMO_PROJECTS } from "./data";
import type { DemoDeletions } from "./store";

const DAY = 86_400_000;
/** С этого дня «сайт работает» */
const DATA_START = Date.UTC(2025, 8, 1);

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type R = () => number;
function pick<T>(r: R, items: [T, number][]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [v, w] of items) if ((x -= w) < 0) return v;
  return items[items.length - 1][0];
}

const COUNTRIES: [[string, string | null, string], number][] = [
  [["PL", "PL-MZ", "pl"], 30],
  [["PL", "PL-MA", "pl"], 8],
  [["PL", "PL-DS", "pl"], 6],
  [["PL", "PL-PM", "pl"], 5],
  [["PL", "PL-WP", "pl"], 4],
  [["UA", "UA-30", "uk"], 9],
  [["UA", "UA-46", "uk"], 4],
  [["DE", "DE-BE", "de"], 7],
  [["GB", "GB-ENG", "en"], 5],
  [["NL", "NL-NH", "en"], 4],
  [["US", "US-NY", "en"], 4],
  [["CZ", "CZ-10", "cs"], 3],
];

const REFERRERS: [string | null, number][] = [
  [null, 30],
  ["www.google.com", 32],
  ["www.linkedin.com", 14],
  ["l.instagram.com", 13],
  ["www.behance.net", 6],
  ["www.pinterest.com", 3],
  ["duckduckgo.com", 2],
];

const DEVICES: [{ type: VisitRecord["device"]["type"]; os: string; browser: string; ua: string }, number][] = [
  [{ type: "phone", os: "iOS", browser: "Safari", ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" }, 30],
  [{ type: "phone", os: "Android", browser: "Chrome", ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36" }, 24],
  [{ type: "desktop", os: "Windows", browser: "Chrome", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" }, 22],
  [{ type: "desktop", os: "macOS", browser: "Safari", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15" }, 12],
  [{ type: "desktop", os: "Windows", browser: "Edge", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0" }, 6],
  [{ type: "tablet", os: "iPadOS", browser: "Safari", ua: "Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" }, 6],
];

const BOTS: [{ reason: string; ua: string | null }, number][] = [
  [{ reason: "Googlebot", ua: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }, 30],
  [{ reason: "bingbot", ua: "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)" }, 14],
  [{ reason: "AhrefsBot", ua: "Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)" }, 12],
  [{ reason: "LinkedInBot", ua: "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)" }, 6],
  [{ reason: "too-fast", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36" }, 14],
  [{ reason: "HeadlessBrowser", ua: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/131.0 Safari/537.36" }, 10],
  [{ reason: "no-accept-language", ua: "python-requests/2.32.3" }, 8],
  [{ reason: "empty-user-agent", ua: null }, 4],
];

const visitorLabel = (i: number) => (Math.imul(i + 1, 2654435761) >>> 0).toString(16).padStart(8, "0").slice(0, 6);

const dayCache = new Map<number, VisitRecord[]>();

/** Все визиты одного дня (день = номер суток от 1970 года, UTC) */
function visitsOfDay(day: number): VisitRecord[] {
  const hit = dayCache.get(day);
  if (hit) return hit;
  const r = rng(day * 7919);
  const t0 = day * DAY;
  const weekday = new Date(t0).getUTCDay();
  const growth = 1 + Math.max(0, (t0 - DATA_START) / (365 * DAY)) * 0.8;
  const humans = Math.round((weekday === 0 || weekday === 6 ? 5 : 9) * growth * (0.6 + r() * 0.8));
  const bots = Math.round(3 + r() * 5);
  const out: VisitRecord[] = [];

  for (let k = 0; k < humans + bots; k++) {
    const isBot = k >= humans;
    // днём людей больше: время визита сдвинуто к 8–22 ч
    const hour = isBot ? r() * 24 : 7 + r() * 15;
    const start = t0 + Math.floor(hour * 3_600_000 + r() * 3_600_000) % DAY;
    const visitorIdx = r() < 0.25 ? Math.floor(r() * 40) : 1000 + Math.floor(r() * 100_000);
    const [country, region, lang] = pick(r, COUNTRIES);
    const events: VisitEvent[] = [];
    let path = "/";
    let durationMs: number;
    let device: VisitRecord["device"];
    let ua: string | null;
    let referrerHost: string | null = null;
    let botReason: string | null = null;

    if (isBot) {
      const b = pick(r, BOTS);
      botReason = b.reason;
      ua = b.ua;
      device = { type: "bot", os: null, browser: null };
      durationMs = Math.floor(r() * 3000);
      if (r() < 0.5) path = `/project/${pick(r, DEMO_PROJECTS.filter((p) => p.slug).map((p) => [p.slug, 1] as [string, number]))}`;
    } else {
      const d = pick(r, DEVICES);
      device = { type: d.type, os: d.os, browser: d.browser };
      ua = d.ua;
      referrerHost = pick(r, REFERRERS);
      durationMs = Math.floor(15_000 + r() * r() * 420_000);
      let at = start;
      const step = () => (at = Math.min(start + durationMs, at + Math.floor(3000 + r() * 40_000)));
      const seen = Math.floor(r() * 3.4);
      for (let i = 0; i < seen; i++) {
        const p = pick(r, DEMO_PROJECTS.map((x) => [x, x.weight] as [(typeof DEMO_PROJECTS)[number], number]));
        if (p.slug && r() < 0.6) events.push({ at: new Date(step()).toISOString(), type: "page_view", projectId: null, timeSpentMs: null, contactType: null, target: `/project/${p.slug}` });
        events.push({ at: new Date(step()).toISOString(), type: "project_view", projectId: p.id, timeSpentMs: Math.floor(4000 + r() * 90_000), contactType: null, target: null });
      }
      if (r() < 0.07) events.push({ at: new Date(step()).toISOString(), type: "contact_copy", projectId: null, timeSpentMs: null, contactType: r() < 0.7 ? "email" : "phone", target: null });
      if (r() < 0.06) events.push({ at: new Date(step()).toISOString(), type: "contact_click", projectId: null, timeSpentMs: null, contactType: pick(r, [["email", 5], ["phone", 2], ["whatsapp", 1]]), target: null });
      if (r() < 0.05) events.push({ at: new Date(step()).toISOString(), type: "social_click", projectId: null, timeSpentMs: null, contactType: null, target: r() < 0.6 ? "instagram" : "linkedin" });
    }

    out.push({
      id: day * 100 + k,
      start: new Date(start).toISOString(),
      end: new Date(start + durationMs).toISOString(),
      durationMs,
      visitor: visitorLabel(visitorIdx),
      returning: visitorIdx < 40 && r() < 0.8,
      device,
      userAgent: ua,
      path,
      referrerHost,
      referrer: referrerHost ? `https://${referrerHost}/` : null,
      language: isBot ? null : lang,
      country: isBot ? "US" : country,
      region: isBot ? null : region,
      isBot,
      botReason,
      interacted: !isBot && events.length > 0,
      events,
    });
  }
  out.sort((a, b) => a.start.localeCompare(b.start));
  dayCache.set(day, out);
  return out;
}

function isDeleted(v: VisitRecord, del: DemoDeletions): boolean {
  if (del.visits.includes(v.id)) return true;
  if (del.all.some((d) => v.start <= d.at && (!d.bots || v.isBot))) return true;
  return del.ranges.some((d) => v.start >= d.from && v.start < d.to && (!d.bots || v.isBot));
}

/** Визиты в промежутке [from, to), без удалённых */
function visitsBetween(from: number, to: number, del: DemoDeletions): VisitRecord[] {
  const now = Date.now();
  const out: VisitRecord[] = [];
  const a = Math.max(from, DATA_START);
  const b = Math.min(to, now);
  for (let day = Math.floor(a / DAY); day * DAY < b; day++) {
    for (const v of visitsOfDay(day)) {
      const t = Date.parse(v.start);
      if (t >= a && t < b && !isDeleted(v, del)) out.push(v);
    }
  }
  return out;
}

// ---------- GET /api/analytics/visits ----------

export function demoVisits(url: URL, del: DemoDeletions) {
  const from = Date.parse(url.searchParams.get("from") ?? "") || Date.now() - DAY;
  const to = Date.parse(url.searchParams.get("to") ?? "") || Date.now();
  const who = url.searchParams.get("who") ?? "humans";
  const all = visitsBetween(from, to, del).filter((v) => who === "all" || (who === "bots" ? v.isBot : !v.isBot));
  const visits = all.slice(-500).reverse();
  return { from: new Date(from).toISOString(), to: new Date(to).toISOString(), total: all.length, truncated: all.length > 500, visits };
}

// ---------- GET /api/analytics/stats ----------

function bucketStart(t: number, kind: BucketKind): number {
  const d = new Date(t);
  if (kind === "hour") return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours());
  if (kind === "day") return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  if (kind === "week") return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

function nextBucket(t: number, kind: BucketKind): number {
  const d = new Date(t);
  if (kind === "hour") return t + 3_600_000;
  if (kind === "day") return t + DAY;
  if (kind === "week") return t + 7 * DAY;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
}

function counts(keys: (string | null | undefined)[]): NamedCount[] {
  const m = new Map<string, number>();
  for (const k of keys) if (k) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
}

export function demoStats(range: StatsRange, del: DemoDeletions): AnalyticsStats {
  const end = Date.now();
  const spans: Record<StatsRange, [number, BucketKind]> = {
    day: [end - DAY, "hour"],
    month: [end - 30 * DAY, "day"],
    quarter: [end - 91 * DAY, "week"],
    year: [end - 365 * DAY, "month"],
    all: [DATA_START, "month"],
  };
  const [start, bucket] = spans[range] ?? spans.month;
  const visits = visitsBetween(start, end, del);
  const humans = visits.filter((v) => !v.isBot);
  const bots = visits.filter((v) => v.isBot);

  const series = [];
  for (let b = bucketStart(start, bucket); b < end; b = nextBucket(b, bucket)) {
    const next = nextBucket(b, bucket);
    const inB = visits.filter((v) => {
      const t = Date.parse(v.start);
      return t >= b && t < next;
    });
    const h = inB.filter((v) => !v.isBot);
    series.push({ bucket: new Date(b).toISOString(), humans: h.length, bots: inB.length - h.length, uniqueVisitors: new Set(h.map((v) => v.visitor)).size });
  }

  const events = humans.flatMap((v) => v.events.map((e) => ({ ...e, visit: v })));
  const topProjects = DEMO_PROJECTS.map((p) => {
    const views = events.filter((e) => e.type === "project_view" && e.projectId === p.id);
    const totalTimeMs = views.reduce((s, e) => s + (e.timeSpentMs ?? 0), 0);
    return {
      projectId: p.id,
      views: new Set(views.map((e) => e.visit.id)).size,
      uniqueViewers: new Set(views.map((e) => e.visit.visitor)).size,
      totalTimeMs,
      avgTimeMs: views.length ? Math.round(totalTimeMs / views.length) : 0,
    };
  })
    .filter((p) => p.views > 0)
    .sort((a, b) => b.views - a.views);

  return {
    range,
    rangeStart: new Date(start).toISOString(),
    rangeEnd: new Date(end).toISOString(),
    bucket,
    totals: {
      visits: visits.length,
      humans: humans.length,
      bots: bots.length,
      botShare: visits.length ? Math.round((bots.length / visits.length) * 1000) / 10 : 0,
      uniqueVisitors: new Set(humans.map((v) => v.visitor)).size,
      avgSessionMs: humans.length ? Math.round(humans.reduce((s, v) => s + v.durationMs, 0) / humans.length) : null,
    },
    series,
    humanVsBot: { humans: humans.length, bots: bots.length, botReasons: counts(bots.map((v) => v.botReason)) },
    topProjects,
    contacts: {
      copies: counts(events.filter((e) => e.type === "contact_copy").map((e) => e.contactType)),
      clicks: counts(events.filter((e) => e.type === "contact_click").map((e) => e.contactType)),
    },
    socials: counts(events.filter((e) => e.type === "social_click").map((e) => e.target)),
    countries: counts(humans.map((v) => v.country)),
    regions: counts(humans.map((v) => v.region)),
    languages: counts(humans.map((v) => v.language)),
    referrers: counts(humans.map((v) => v.referrerHost)),
  };
}

// ---------- POST /api/admin/analytics/delete ----------

export function demoDelete(req: AnalyticsDeleteRequest, del: DemoDeletions): { result: { visits: number; events: number; deleted: boolean }; deletions: DemoDeletions } {
  let target: VisitRecord[];
  let next: DemoDeletions;
  const now = Date.now();
  if (req.mode === "visit") {
    target = visitsBetween(DATA_START, now, del).filter((v) => v.id === req.visitId);
    next = { ...del, visits: [...del.visits, ...(req.visitId != null ? [req.visitId] : [])] };
  } else if (req.mode === "range") {
    const from = Date.parse(req.from ?? "") || DATA_START;
    const to = Date.parse(req.to ?? "") || now;
    target = visitsBetween(from, to, del).filter((v) => !req.bots || v.isBot);
    next = { ...del, ranges: [...del.ranges, { from: new Date(from).toISOString(), to: new Date(to).toISOString(), bots: !!req.bots }] };
  } else {
    target = visitsBetween(DATA_START, now, del).filter((v) => !req.bots || v.isBot);
    next = { ...del, all: [...del.all, { bots: !!req.bots, at: new Date(now).toISOString() }] };
  }
  const result = { visits: target.length, events: target.reduce((s, v) => s + v.events.length, 0), deleted: !req.dryRun };
  return { result, deletions: req.dryRun ? del : next };
}
