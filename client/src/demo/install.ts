// Демо-режим: подменяет сервер прямо в браузере. Подключается только в демо-сборке (vite --mode demo или VITE_DEMO=1,
// см. vite.config.ts): там точкой входа становится src/demo/entry.ts. В обычную сборку этот код не попадает.
//
// Перехватываются запросы к /api/*: сайт, вход, сохранение, история версий, загрузка картинок, статистика.
// Данные живут в IndexedDB этого браузера (store.ts), «Reset demo» возвращает исходные.
import type { AnalyticsDeleteRequest, StatsRange } from "../api/analytics";
import { normalizeDocument } from "../admin/normalize";
import type { AdminDocument } from "../admin/types";
import { demoDelete, demoStats, demoVisits } from "./analytics";
import { mountBadge } from "./badge";
import { addRevision, current, loadState, saveState } from "./store";

const SIGNED_OUT = "demo:signed-out";
const realFetch = window.fetch.bind(window);

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result as string);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

const SECTIONS: [keyof AdminDocument, string][] = [
  ["site", "site settings"],
  ["hero", "main screen"],
  ["about", "about"],
  ["cv", "experience"],
  ["profile", "profile"],
  ["contacts", "contacts"],
  ["footer", "footer"],
  ["oldProjects", "old projects link"],
  ["projects", "projects"],
];

/** Что изменилось, для списка версий («Edited: projects, footer») */
function summary(rawBefore: AdminDocument, rawAfter: AdminDocument): string {
  // сравниваем в одном виде: при сохранении админка дописывает значения по умолчанию и копии картинок
  const before = normalizeDocument(rawBefore);
  const after = normalizeDocument(rawAfter);
  const changed = SECTIONS.filter(([k]) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).map(([, label]) => label);
  return changed.length ? `Edited: ${changed.join(", ")}` : "Saved without changes";
}

async function handle(method: string, url: URL, init: RequestInit | undefined, request: Request | null): Promise<Response> {
  const path = url.pathname;
  const body = async () => (request ? await request.clone().text() : typeof init?.body === "string" ? init.body : "");

  // ---- вход ----
  if (path === "/api/auth/me") {
    return sessionStorage.getItem(SIGNED_OUT) ? json({ error: "unauthorized" }, 401) : json({ username: "demo" });
  }
  if (path === "/api/auth/login" && method === "POST") {
    sessionStorage.removeItem(SIGNED_OUT);
    await wait(250);
    return json({ username: "demo" });
  }
  if (path === "/api/auth/logout" && method === "POST") {
    sessionStorage.setItem(SIGNED_OUT, "1");
    return new Response(null, { status: 204 });
  }

  // ---- статистика посещений сайта: в демо никуда не отправляется ----
  if (path === "/api/analytics/track") return new Response(null, { status: 204 });

  const state = await loadState();

  // ---- сайт для посетителей: без скрытых проектов ----
  if (path === "/api/site" && method === "GET") {
    const doc = current(state).document;
    return json({ ...doc, projects: doc.projects.filter((p) => !p.hidden) });
  }

  // всё остальное только для «вошедшего» администратора
  if (sessionStorage.getItem(SIGNED_OUT)) return json({ error: "unauthorized" }, 401);

  if (path === "/api/admin/site" && method === "GET") {
    return json({ document: current(state).document, revision: state.revision });
  }

  if (path === "/api/admin/site" && method === "PUT") {
    const data = JSON.parse(await body()) as { baseRevision: number; document: AdminDocument };
    if (data.baseRevision !== state.revision) return json({ error: "conflict" }, 409);
    await wait(300);
    const next = addRevision(state, data.document, summary(current(state).document, data.document));
    try {
      await saveState(next);
    } catch {
      return json({ errors: ["The demo storage in this browser is full. Use “Reset demo” or smaller images."] }, 400);
    }
    return json({ document: data.document, revision: next.revision });
  }

  if (path === "/api/admin/revisions" && method === "GET") {
    return json(
      [...state.revisions]
        .reverse()
        .map(({ id, createdUtc, createdBy, summary }) => ({ id, createdUtc, createdBy, summary, current: id === state.revision })),
    );
  }

  const restore = /^\/api\/admin\/revisions\/(\d+)\/restore$/.exec(path);
  if (restore && method === "POST") {
    const rev = state.revisions.find((r) => r.id === Number(restore[1]));
    if (!rev) return json({ errors: ["This version no longer exists."] }, 400);
    const next = addRevision(state, rev.document, `Restored version #${rev.id}`);
    await saveState(next);
    return json({ document: rev.document, revision: next.revision });
  }

  // картинка хранится прямо в документе как data:-адрес
  if (path === "/api/admin/uploads" && method === "POST") {
    const blob = request ? await request.blob() : init?.body instanceof Blob ? init.body : null;
    if (!blob) return json({ error: "No image" }, 400);
    if (blob.size > 8 * 1024 * 1024) return new Response(null, { status: 413 });
    return json({ url: await readBlob(blob) });
  }

  if (path === "/api/analytics/stats" && method === "GET") {
    await wait(200);
    return json(demoStats((url.searchParams.get("range") ?? "month") as StatsRange, state.deletions));
  }

  if (path === "/api/analytics/visits" && method === "GET") {
    return json(demoVisits(url, state.deletions));
  }

  if (path === "/api/admin/analytics/delete" && method === "POST") {
    const req = JSON.parse(await body()) as AnalyticsDeleteRequest;
    const { result, deletions } = demoDelete(req, state.deletions);
    if (!req.dryRun) await saveState({ ...state, deletions });
    return json(result);
  }

  return json({ error: "Not available in the demo" }, 404);
}

window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = input instanceof Request ? input : null;
  const url = new URL(request ? request.url : String(input), location.href);
  if (!url.pathname.startsWith("/api/")) return realFetch(input, init);
  const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
  return handle(method, url, init, request);
};

// Статистика посещений отправляется через sendBeacon: в демо она никуда не уходит
const realBeacon = navigator.sendBeacon?.bind(navigator);
navigator.sendBeacon = (url: string | URL, data?: BodyInit | null) =>
  new URL(String(url), location.href).pathname.startsWith("/api/") ? true : (realBeacon?.(url, data) ?? false);

mountBadge();
