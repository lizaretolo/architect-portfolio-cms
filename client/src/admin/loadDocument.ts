import { API_URL } from "../utils/apiUrl";
import { normalizeDocument } from "./normalize";
import type { AdminDocument } from "./types";


export interface LoadedDocument {
  doc: AdminDocument;
  /** Номер версии на сервере: нужен, чтобы при сохранении заметить правки с другого места */
  revision: number;
  /** Сохранено, но не всё: например, сервер старой версии не знает поле и отбросил его */
  warning?: string;
}

/** Сессия закончилась или вход не выполнен */
export class AuthError extends Error {}

/** Полная версия сайта для админки (со скрытыми проектами) */
export async function loadDocument(): Promise<LoadedDocument> {
  const res = await fetch(`${API_URL}/api/admin/site`, { credentials: "include" });

  if (res.status === 401 || res.status === 403) throw new AuthError("Session expired");
  if (!res.ok) throw new Error(`API error ${res.status}`);

  const data = await res.json();
  return { doc: normalizeDocument(data.document as AdminDocument), revision: data.revision as number };
}
