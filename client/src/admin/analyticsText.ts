import type { BucketKind } from "../api/analytics";

/** Все тексты дашборда в одном месте (как и вся админка, он на английском). */
export const LOCALE = "en-GB";

export const T = {
  openButton: "Analytics",
  openButtonDemo: "Not available in demo mode",
  title: "Visitor analytics",

  periods: { today: "Last 24 h", days: "Daily", weeks: "Weekly", months: "Monthly", all: "All time" },
  periodsLabel: "Period",

  views: { overview: "Overview", visits: "Visits" },
  viewsLabel: "Analytics view",

  visits: {
    prevDay: "Previous day",
    nextDay: "Next day",
    today: "Today",
    dayLabel: "Day",
    filterLabel: "Show",
    filter: { humans: "People", bots: "Bots", all: "Everyone" },
    summary: (visits: string, people: string) => `${visits} · ${people}`,
    visitsCount: (n: number) => `${n} ${n === 1 ? "visit" : "visits"}`,
    peopleCount: (n: number) => `${n} ${n === 1 ? "person" : "people"}`,
    truncated: (shown: number, total: number) => `Showing the latest ${shown} of ${total} visits.`,
    empty: "No visits on this day.",
    tzNote: (tz: string) => `Times are in your time zone (${tz}).`,
    oldDataNote:
      "Visits recorded before the analytics update show actions at the time they were sent (up to 30 s later) and no page changes.",
    device: { phone: "Phone", tablet: "Tablet", desktop: "Computer", bot: "Bot", unknown: "Unknown device" },
    direct: "Direct",
    from: (source: string) => `from ${source}`,
    returning: "Came back",
    noInteraction: "No interaction",
    actions: { projects: (n: number) => `${n} ${n === 1 ? "project" : "projects"}`, contacts: (n: number) => `${n} ${n === 1 ? "contact" : "contacts"}`, pages: (n: number) => `${n} ${n === 1 ? "page" : "pages"}` },
    timeline: "What happened",
    arrived: (path: string, source: string) => `Opened ${path} ${source}`,
    page: (label: string) => `Went to ${label}`,
    viewed: (title: string, time: string) => `Looked at “${title}” for ${time}`,
    clicked: (what: string) => `Clicked ${what}`,
    copied: (what: string) => `Copied ${what}`,
    social: (what: string) => `Opened ${what}`,
    left: "Last activity",
    homePage: "the home page",
    projectPage: (title: string) => `the “${title}” page`,
    userAgent: "Browser string",
    visitorTag: (tag: string) => `Visitor #${tag}`,
    visitorHint: "Same tag = same person (device and network). On the live server the tag changes every day.",
  },

  kpi: {
    unique: "Unique visitors",
    uniqueSub: (visits: string) => `${visits} human visits in total`,
    humansVsBots: "Humans vs bots",
    humansShort: "Humans",
    botsShort: "Bots",
    avgTime: "Avg. time on site",
    avgTimeSub: "Per visit, approximate",
    avgTimeNone: "No data yet",
    contacts: "Contacts",
    contactsSub: (copies: string, clicks: string) => `${copies} copied · ${clicks} clicked`,
  },

  bots: {
    noneFound: "No bots detected",
    suspicious: (n: string) => `Suspicious bots: ${n}`,
    showDetails: "Details",
    hideDetails: "Hide",
    known: (n: string) => `Known crawlers and services: ${n}.`,
    knownHint: "Googlebot, Bingbot, Ahrefs, link previews in messengers, curl, Python and similar.",
    suspiciousHint:
      "Detected by behaviour rather than by name: automated browsers, no user interaction, a missing language header, a triggered honeypot.",
    suspiciousTitle: (n: string) => `Suspicious: ${n}.`,
    note: "Bots are excluded from the charts, project ranking, contacts and geography. They only appear in the humans vs bots ratio.",
  },

  trend: {
    title: "Visits over time",
    visits: "Visits",
    unique: "Unique visitors",
    bots: "Bots",
    showBots: "Show bots",
    peakLine: (label: string, n: string) => `Busiest: ${label} (${n})`,
    quietLine: (label: string, n: string) => `quietest: ${label} (${n})`,
    tooltipPeak: "peak",
    chartLabel: "Visits chart",
    utcNote: "Days and weeks are counted in UTC.",
  },

  projects: {
    title: "Project attention",
    hint: "Total time each project card was on screen for human visitors.",
    empty: "No project views yet.",
    /** После названия спрятанного проекта (удалённые в рейтинге не показываются) */
    hiddenMark: "(hidden)",
    note: (views: number, avg: string, viewers: number) =>
      `${views} ${views === 1 ? "view" : "views"} · avg ${avg} · ${viewers} unique`,
  },

  contacts: {
    title: "Contacts and links",
    copies: "Copied",
    clicks: "Link clicks",
    socials: "Social networks",
    empty: "None yet.",
    // Сервер не считает визиты браузера, в котором выполнен вход в админку (AnalyticsEndpoints: IsAuthenticated → 204)
    selfHint:
      "Your own clicks are not counted: while this browser is signed in to the admin, the site does not record its visits. To test, open the site in a private window or another browser.",
  },

  geo: {
    title: "Geography and languages",
    countries: "Countries",
    regions: "Regions",
    languages: "Browser languages",
    empty: "No data yet.",
    noGeoHint:
      "Country comes from proxy headers (CF-IPCountry or X-Country-Code). If you only see \"Unknown\", the proxy is not sending them.",
  },

  unknown: "Unknown",
  loading: "Loading…",
  emptyPeriod: "No visits in the selected period yet.",
  refresh: "Refresh",
  close: "Close",
  updatedAt: (time: string) => `Updated at ${time}`,

  errors: {
    access: "No access. Log in to the admin again and retry.",
    network: "Could not reach the server. Check your connection and the backend.",
    http: (status: number) => `The server responded with error ${status}.`,
    generic: "Could not load statistics.",
    oldServer: "The server does not have the visit history yet. Update and restart the backend.",
    retry: "Retry",
  },
} as const;

// ---------- Числа и время ----------

const numberFormat = new Intl.NumberFormat(LOCALE);

export function formatNumber(n: number): string {
  return numberFormat.format(Math.round(n));
}

export function formatPercent(part: number, total: number): string {
  if (total <= 0 || part <= 0) return "0%";
  const pct = (part * 100) / total;
  return pct < 1 ? "<1%" : `${Math.round(pct)}%`;
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds} s`;

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return seconds ? `${minutes} min ${seconds} s` : `${minutes} min`;

  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes ? `${hours} h ${restMinutes} min` : `${hours} h`;
}

// ---------- Подписи интервалов графика ----------
// Часы показываем в местном времени, дни/недели/месяцы в UTC, как их считает сервер.

export function formatBucketShort(iso: string, bucket: BucketKind): string {
  const date = new Date(iso);
  switch (bucket) {
    case "hour":
      return date.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" });
    case "month":
      return date.toLocaleDateString(LOCALE, { month: "short", year: "numeric", timeZone: "UTC" });
    default:
      return date.toLocaleDateString(LOCALE, { day: "numeric", month: "short", timeZone: "UTC" });
  }
}

export function formatBucketFull(iso: string, bucket: BucketKind): string {
  const date = new Date(iso);
  switch (bucket) {
    case "hour":
      return date.toLocaleString(LOCALE, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    case "week":
      return `Week of ${date.toLocaleDateString(LOCALE, { day: "numeric", month: "long", timeZone: "UTC" })}`;
    case "month":
      return date.toLocaleDateString(LOCALE, { month: "long", year: "numeric", timeZone: "UTC" });
    default:
      return date.toLocaleDateString(LOCALE, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }
}

// ---------- Названия стран, языков, контактов ----------

function makeDisplayNames(type: "region" | "language"): Intl.DisplayNames | null {
  try {
    return new Intl.DisplayNames([LOCALE], { type });
  } catch {
    return null;
  }
}

const regionNames = makeDisplayNames("region");
const languageNames = makeDisplayNames("language");

function capitalize(text: string): string {
  return text.length === 0 ? text : text.charAt(0).toUpperCase() + text.slice(1);
}

export function countryLabel(code: string): string {
  if (code === "unknown") return T.unknown;
  try {
    return regionNames?.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

/** "PL-MZ" -> "Польша · MZ" */
export function regionLabel(key: string): string {
  const dash = key.indexOf("-");
  if (dash !== 2) return key;
  return `${countryLabel(key.slice(0, 2))} · ${key.slice(3)}`;
}

export function languageLabel(code: string): string {
  if (code === "unknown") return T.unknown;
  try {
    const name = languageNames?.of(code);
    return name ? capitalize(name) : code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

const CONTACT_LABELS: Record<string, string> = {
  email: "Email",
  phone: "Phone",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
};

export function contactLabel(key: string): string {
  return CONTACT_LABELS[key] ?? capitalize(key);
}

const SOCIAL_LABELS: Record<string, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  behance: "Behance",
  pinterest: "Pinterest",
  youtube: "YouTube",
  x: "X",
  tiktok: "TikTok",
  threads: "Threads",
};

export function socialLabel(key: string): string {
  return SOCIAL_LABELS[key] ?? capitalize(key);
}

// ---------- Боты ----------

/** Причины, определяемые по поведению. Остальные BotReason это имена известных ботов и утилит. */
export const SUSPICIOUS_REASONS: ReadonlySet<string> = new Set([
  "webdriver",
  "honeypot",
  "too-fast",
  "no-accept-language",
  "short-user-agent",
  "empty-user-agent",
  "suspicious-user-agent",
  "generic-bot",
  "HeadlessBrowser",
]);

const BOT_REASON_LABELS: Record<string, string> = {
  webdriver: "Automated browser",
  honeypot: "Honeypot triggered",
  "too-fast": "Too fast, no interaction",
  "no-accept-language": "No language header",
  "short-user-agent": "Very short User-Agent",
  "empty-user-agent": "Empty User-Agent",
  "suspicious-user-agent": "Suspicious User-Agent",
  "generic-bot": "Identifies as a bot",
  HeadlessBrowser: "Headless browser",
  unknown: "No reason",
};

export function botReasonLabel(key: string): string {
  return BOT_REASON_LABELS[key] ?? key;
}
