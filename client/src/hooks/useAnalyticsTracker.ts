import { useEffect } from "react";
import { API_URL } from "../utils/apiUrl";

/**
 * Лёгкий трекер посещаемости без сторонних сервисов.
 *
 * Что делает:
 *  - Отправляет визит только когда есть признак «живого» браузера: первое настоящее
 *    действие пользователя (движение, скролл, касание, клавиша) ИЛИ прошло 1,5 секунды.
 *    Простые боты без JS не дойдут даже до этого шага.
 *  - Считает время, которое карточка проекта находится в зоне видимости
 *    (элементы с атрибутом data-project-id, IntersectionObserver).
 *  - Ловит копирование и клики по контактам и клики по соцсетям.
 *  - Отправляет пакеты через navigator.sendBeacon, а если он недоступен, через fetch keepalive.
 *
 * Разметка (всё необязательно, кроме data-project-id):
 *   <article data-project-id={project.id}>…</article>           — карточка проекта
 *   <button data-copy-contact="email">Copy</button>             — кнопка «скопировать» (clipboard API
 *                                                                  не вызывает событие copy)
 *   <div data-contact-type="telegram">…<a data-href="…">        — явный тип строки контакта (ContactRow.kind:
 *                                                                  instagram/facebook/linkedin/behance идут в соцсети,
 *                                                                  "other" — как без атрибута); действует и на копирование
 *   <a data-social="instagram" href="…">                        — явное имя соцсети
 * Ссылки — и <a href>, и ссылки сайта SiteLink (<a data-href>, без href).
 * Без атрибутов: mailto:/tel:/t.me/wa.me — контакты, instagram.com/behance.net/… — соцсети
 * (по домену), а скопированный текст распознаётся как email / @telegram / телефон.
 *
 * Отключить на своём устройстве: localStorage.setItem("analytics:ignore", "1")
 */

type EventType = "project_view" | "contact_copy" | "contact_click" | "social_click" | "page_view";

interface TrackEvent {
  type: EventType;
  projectId?: string;
  timeSpentMs?: number;
  contactType?: string;
  target?: string;
  /** page_view: путь страницы */
  path?: string;
  /** Когда случилось (Date.now()). Сервер берёт только разницу с sentAt пакета: неверные часы устройства не мешают */
  t: number;
}

interface TrackPayload {
  sid: string;
  path: string;
  referrer?: string;
  language?: string;
  interacted: boolean;
  elapsedMs: number;
  webdriver: boolean;
  /** Honeypot: у людей всегда пустая строка, ботам, заполняющим все поля, не повезёт. */
  hp: string;
  /** Date.now() в момент отправки: по нему сервер переводит t событий в своё время */
  sentAt: number;
  events: TrackEvent[];
}

export interface AnalyticsTrackerOptions {
  /** По умолчанию true. Передайте false в режиме админки. */
  enabled?: boolean;
}

const ENDPOINT = `${API_URL}/api/analytics/track`;

const READY_DELAY_MS = 1500;       // через сколько отправляем визит, если действий не было
const MIN_PROJECT_VIEW_MS = 1000;  // короче — случайный пролёт мимо карточки
const FLUSH_INTERVAL_MS = 30_000;  // периодическая отправка накопленного
const MAX_BATCH = 40;              // сервер принимает не больше 40 событий в пакете
const SESSION_KEY = "analytics:sid";
/** Последняя записанная страница этой вкладки (page_view) */
let lastPagePath = "";
const IGNORE_KEY = "analytics:ignore";

const INTERACTION_EVENTS = ["pointermove", "pointerdown", "touchstart", "scroll", "wheel", "keydown"] as const;

// Домен (или его суффикс) -> имя соцсети
const SOCIAL_HOSTS: Array<[string, string]> = [
  ["instagram.com", "instagram"],
  ["facebook.com", "facebook"],
  ["fb.com", "facebook"],
  ["linkedin.com", "linkedin"],
  ["behance.net", "behance"],
  ["pinterest.com", "pinterest"],
  ["youtube.com", "youtube"],
  ["youtu.be", "youtube"],
  ["twitter.com", "x"],
  ["x.com", "x"],
  ["tiktok.com", "tiktok"],
  ["threads.net", "threads"],
];

// ---------- Вспомогательные функции ----------

function readStorage(storage: "sessionStorage" | "localStorage", key: string): string | null {
  try {
    return window[storage].getItem(key);
  } catch {
    return null; // приватный режим или запрет cookie
  }
}

function writeStorage(storage: "sessionStorage" | "localStorage", key: string, value: string): void {
  try {
    window[storage].setItem(key, value);
  } catch {
    /* не страшно: просто не запомним */
  }
}

function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();

  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Одна вкладка = один визит; перезагрузка страницы визит не дублирует. */
function getSessionId(): string {
  const existing = readStorage("sessionStorage", SESSION_KEY);
  if (existing) return existing;
  const sid = newId();
  writeStorage("sessionStorage", SESSION_KEY, sid);
  return sid;
}

function socialFromHost(hostname: string): string | null {
  const host = hostname.toLowerCase();
  for (const [suffix, name] of SOCIAL_HOSTS) {
    if (host === suffix || host.endsWith(`.${suffix}`)) return name;
  }
  return null;
}

// Типы строк контактов (ContactRow.kind), которые на самом деле соцсети
const SOCIAL_KINDS = new Set(["instagram", "facebook", "linkedin", "behance"]);

/**
 * Адрес ссылки. Ссылки сайта (SiteLink) — это <a data-href="…"> без href
 * (чтобы браузер не показывал адрес внизу слева), обычные <a href> тоже поддерживаем.
 */
function linkHref(link: HTMLElement): string {
  return link.getAttribute("href") ?? link.dataset.href ?? "";
}

/** Явный тип строки контакта (data-contact-type = ContactRow.kind); "other" и пустое — не явный */
function explicitKind(el: Element | null | undefined): string | null {
  const kind = el?.closest<HTMLElement>("[data-contact-type]")?.dataset.contactType?.trim().toLowerCase();
  return kind && kind !== "other" ? kind : null;
}

/** mailto:, tel:, t.me, wa.me -> тип контакта; иначе null */
function contactFromLink(href: string): string | null {
  const lower = href.trim().toLowerCase();
  if (lower.startsWith("mailto:")) return "email";
  if (lower.startsWith("tel:")) return "phone";

  try {
    const host = new URL(href, window.location.href).hostname.toLowerCase();
    if (host === "t.me" || host === "telegram.me" || host.endsWith(".telegram.org")) return "telegram";
    if (host === "wa.me" || host === "whatsapp.com" || host.endsWith(".whatsapp.com")) return "whatsapp";
  } catch {
    /* некорректный href */
  }
  return null;
}

/** По тексту скопированного фрагмента: email, @telegram или телефон. */
function classifyCopiedText(text: string): string | null {
  const t = text.trim();
  if (t.length === 0 || t.length > 100) return null;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t)) return "email";
  if (/^@\w{4,32}$/.test(t) || /(^|\/\/)(t|telegram)\.me\//i.test(t)) return "telegram";
  if (/^\+?[\d\s().-]{7,20}$/.test(t)) return "phone";
  return null;
}

function send(payload: TrackPayload): void {
  const body = JSON.stringify(payload);

  // text/plain: «простой» запрос, браузер не делает предварительный CORS-запрос,
  // а на странице, которую закрывают, лишний запрос мог бы не успеть уйти
  try {
    if (
      typeof navigator.sendBeacon === "function" &&
      navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "text/plain;charset=UTF-8" }))
    ) {
      return;
    }
  } catch {
    /* переходим к fetch */
  }

  void fetch(ENDPOINT, {
    method: "POST",
    body,
    keepalive: true,
    credentials: "include",
    headers: { "Content-Type": "text/plain;charset=UTF-8" },
  }).catch(() => undefined);
}

// ---------- Хук ----------

export function useAnalyticsTracker({ enabled = true }: AnalyticsTrackerOptions = {}): void {
  useEffect(() => {
    if (!enabled) return;
    if (readStorage("localStorage", IGNORE_KEY) === "1") return;

    const sid = getSessionId();
    const loadedAt = performance.now();

    const queue: TrackEvent[] = [];
    /** Событие в очередь с моментом, когда оно случилось (для истории визитов в админке) */
    const track = (e: Omit<TrackEvent, "t">) => queue.push({ ...e, t: Date.now() });
    let ready = false;              // можно ли уже отправлять
    let interacted = false;          // было ли настоящее действие пользователя
    let interactionReported = false; // сообщили ли серверу о действии
    let visitSent = false;

    // ----- Время просмотра карточек проектов -----
    interface ViewState {
      id: string;
      acc: number;           // накопленное время, мс
      since: number | null;  // момент, с которого карточка видна (null = не видна)
    }
    const views = new Map<Element, ViewState>();
    const inView = new Set<Element>();
    const seen = new WeakSet<Element>();

    const openView = (el: Element, t: number) => {
      const s = views.get(el);
      if (s && s.since === null && document.visibilityState === "visible") s.since = t;
    };
    const closeView = (el: Element, t: number) => {
      const s = views.get(el);
      if (s && s.since !== null) {
        s.acc += t - s.since;
        s.since = null;
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        const t = performance.now();
        for (const entry of entries) {
          const el = entry.target;
          const id = (el as HTMLElement).dataset.projectId;
          if (!id) continue;
          if (!views.has(el)) views.set(el, { id, acc: 0, since: null });

          // «Видна» = закрывает хотя бы 40% карточки или половину высоты экрана (для высоких карточек)
          const rootHeight = entry.rootBounds?.height ?? window.innerHeight;
          const visible =
            entry.isIntersecting &&
            (entry.intersectionRatio >= 0.4 || entry.intersectionRect.height >= rootHeight * 0.5);

          if (visible) {
            inView.add(el);
            openView(el, t);
          } else {
            inView.delete(el);
            closeView(el, t);
          }
        }
      },
      { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] },
    );

    /** Переносит накопленное время в очередь событий project_view. */
    const collectProjectTime = () => {
      const t = performance.now();
      const totals = new Map<string, number>();

      for (const [el, s] of views) {
        if (s.since !== null) {
          s.acc += t - s.since;
          s.since = t; // продолжаем отсчёт
        }
        totals.set(s.id, (totals.get(s.id) ?? 0) + s.acc);
        if (!el.isConnected && s.since === null) views.delete(el);
      }

      for (const [id, total] of totals) {
        if (total < MIN_PROJECT_VIEW_MS) continue; // слишком мало: время остаётся копиться
        track({ type: "project_view", projectId: id, timeSpentMs: Math.round(total) });
        for (const s of views.values()) if (s.id === id) s.acc = 0;
      }
    };

    // Карточки появляются после загрузки данных с сервера, поэтому следим за DOM
    let scanQueued = false;
    let scanFrame = 0;
    // Переходы по страницам сайта (без перезагрузки): адрес проверяем при каждом изменении DOM.
    // Первая страница тоже записывается. Якоря (#…) не считаются: pathname у них тот же.
    // lastPagePath общий для всех экземпляров хука (главная и страница проекта), чтобы переход не записался дважды
    const notePage = () => {
      const path = window.location.pathname;
      if (path === lastPagePath) return;
      lastPagePath = path;
      track({ type: "page_view", path });
    };
    const scan = () => {
      scanQueued = false;
      notePage();
      document.querySelectorAll<HTMLElement>("[data-project-id]").forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        io.observe(el);
      });
    };
    const scheduleScan = () => {
      if (scanQueued) return;
      scanQueued = true;
      scanFrame = requestAnimationFrame(scan);
    };
    const mutations = new MutationObserver(scheduleScan);
    mutations.observe(document.body, { childList: true, subtree: true });
    scan();

    // ----- Отправка -----
    const buildPayload = (events: TrackEvent[]): TrackPayload => ({
      sid,
      path: window.location.pathname,
      referrer: visitSent ? undefined : document.referrer || undefined,
      language: navigator.language || undefined,
      interacted,
      elapsedMs: Math.round(performance.now() - loadedAt),
      webdriver: navigator.webdriver === true,
      hp: "",
      sentAt: Date.now(),
      events,
    });

    /** heartbeat = true: отправить пакет, даже если событий нет (так сервер узнаёт, когда вкладка была жива в последний раз). */
    const flush = (heartbeat = false) => {
      if (!ready) return;
      collectProjectTime();

      const needInteractionReport = interacted && !interactionReported;
      if (visitSent && queue.length === 0 && !needInteractionReport && !heartbeat) return;

      do {
        send(buildPayload(queue.splice(0, MAX_BATCH)));
        visitSent = true;
        if (interacted) interactionReported = true;
      } while (queue.length > 0);
    };

    // ----- Готовность: действие пользователя или 1,5 секунды -----
    const onInteract = (e: Event) => {
      if (!e.isTrusted) return; // события, созданные скриптом, не считаем
      interacted = true;
      removeInteractionListeners();
      ready = true;
      window.clearTimeout(readyTimer);
      flush();
    };
    const removeInteractionListeners = () => {
      for (const name of INTERACTION_EVENTS) window.removeEventListener(name, onInteract, true);
    };
    for (const name of INTERACTION_EVENTS) {
      window.addEventListener(name, onInteract, { passive: true, capture: true });
    }

    const readyTimer = window.setTimeout(() => {
      ready = true;
      flush();
    }, READY_DELAY_MS);

    // ----- Контакты и соцсети -----
    const onClick = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (!el) return;

      // Кнопка «скопировать»
      const copyBtn = el.closest<HTMLElement>("[data-copy-contact]");
      if (copyBtn?.dataset.copyContact) {
        track({ type: "contact_copy", contactType: copyBtn.dataset.copyContact.toLowerCase() });
        return;
      }

      // Соцсеть по явному атрибуту
      const socialEl = el.closest<HTMLElement>("[data-social]");
      if (socialEl?.dataset.social) {
        track({ type: "social_click", target: socialEl.dataset.social.toLowerCase() });
        return;
      }

      const link = el.closest<HTMLElement>("a[href], a[data-href]");
      if (!link) return;
      const href = linkHref(link);
      if (!href || href.startsWith("#")) return; // якоря меню — не контакты

      // Строка контактов с явным типом: соцсеть или контакт
      const kind = explicitKind(link);
      if (kind && SOCIAL_KINDS.has(kind)) {
        track({ type: "social_click", target: kind });
        return;
      }

      // Контакт по явному типу или по виду ссылки
      const contact = kind ?? contactFromLink(href);
      if (contact) {
        track({ type: "contact_click", contactType: contact });
        return;
      }

      // Соцсеть по домену
      try {
        const social = socialFromHost(new URL(href, window.location.href).hostname);
        if (social) track({ type: "social_click", target: social });
      } catch {
        /* некорректный href */
      }
    };

    const onAuxClick = (e: MouseEvent) => {
      if (e.button === 1) onClick(e); // средняя кнопка: открытие в новой вкладке
    };

    const onCopy = () => {
      const selection = window.getSelection();
      const text = selection?.toString() ?? "";
      if (!text.trim()) return;

      const anchor = selection?.anchorNode;
      const host = anchor instanceof Element ? anchor : anchor?.parentElement;
      const contact = explicitKind(host) ?? classifyCopiedText(text);
      if (contact) track({ type: "contact_copy", contactType: contact });
    };

    document.addEventListener("click", onClick, true);
    document.addEventListener("auxclick", onAuxClick, true);
    document.addEventListener("copy", onCopy, true);

    // ----- Скрытие вкладки / закрытие страницы -----
    const pauseViews = () => {
      const t = performance.now();
      for (const el of inView) closeView(el, t);
    };
    const resumeViews = () => {
      const t = performance.now();
      for (const el of inView) openView(el, t);
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        pauseViews();
        flush(true);
      } else {
        resumeViews();
      }
    };
    const onPageHide = () => {
      pauseViews();
      flush(true);
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);

    const flushTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") flush(true);
    }, FLUSH_INTERVAL_MS);

    return () => {
      window.clearTimeout(readyTimer);
      window.clearInterval(flushTimer);
      cancelAnimationFrame(scanFrame);
      removeInteractionListeners();
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("auxclick", onAuxClick, true);
      document.removeEventListener("copy", onCopy, true);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      mutations.disconnect();

      pauseViews();
      flush(true); // на размонтировании отправит накопленное, если визит уже «созрел»
      // Не «созрел» — очередь пропадает вместе с этим экземпляром. Тогда страницу запишет следующий экземпляр
      // (двойной запуск эффекта в StrictMode, уход со страницы раньше 1,5 с)
      if (!ready && queue.some((e) => e.type === "page_view" && e.path === lastPagePath)) lastPagePath = "";
      io.disconnect();
    };
  }, [enabled]);
}
