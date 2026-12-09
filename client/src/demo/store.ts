// Хранилище демо в браузере (IndexedDB): документ сайта, история версий, удалённая статистика.
// В IndexedDB места намного больше, чем в localStorage, поэтому загруженные картинки (data:-адреса) помещаются.
import { normalizeDocument } from "../admin/normalize";
import type { AdminDocument } from "../admin/types";
import { demoDocument } from "./data";

const DB_NAME = "portfolio-demo";
const STORE = "kv";
/** Больше версий не храним: у каждой своя копия документа с картинками */
export const MAX_REVISIONS = 30;

export interface DemoRevision {
  id: number;
  createdUtc: string;
  createdBy: string;
  summary: string;
  document: AdminDocument;
}

export interface DemoDeletions {
  all: { bots: boolean; at: string }[];
  ranges: { from: string; to: string; bots: boolean }[];
  visits: number[];
}

export interface DemoState {
  revision: number;
  revisions: DemoRevision[];
  deletions: DemoDeletions;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function idb<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = run(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result as T);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Storage is full"));
  });
}

function initial(): DemoState {
  return {
    revision: 1,
    revisions: [
      {
        id: 1,
        createdUtc: new Date(Date.now() - 3 * 86_400_000).toISOString(),
        createdBy: "demo",
        summary: "Demo content",
        document: normalizeDocument(demoDocument()),
      },
    ],
    deletions: { all: [], ranges: [], visits: [] },
  };
}

let cache: Promise<DemoState> | null = null;

export function loadState(): Promise<DemoState> {
  cache ??= idb<DemoState | undefined>("readonly", (s) => s.get("state"))
    .then((s) => s ?? initial())
    .catch(() => initial()); // приватный режим без IndexedDB: демо работает до перезагрузки
  return cache;
}

export async function saveState(state: DemoState): Promise<void> {
  cache = Promise.resolve(state);
  await idb("readwrite", (s) => s.put(state, "state"));
}

export async function resetState(): Promise<void> {
  cache = null;
  await idb("readwrite", (s) => s.delete("state")).catch(() => undefined);
}

export function current(state: DemoState): DemoRevision {
  return state.revisions.find((r) => r.id === state.revision) ?? state.revisions[state.revisions.length - 1];
}

/** Новая версия сайта (сохранение или откат) */
export function addRevision(state: DemoState, document: AdminDocument, summary: string): DemoState {
  const id = Math.max(...state.revisions.map((r) => r.id)) + 1;
  const revisions = [...state.revisions, { id, createdUtc: new Date().toISOString(), createdBy: "demo", summary, document }];
  return { ...state, revision: id, revisions: revisions.slice(-MAX_REVISIONS) };
}
