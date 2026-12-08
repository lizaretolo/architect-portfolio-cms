import { API_URL } from "./apiUrl";

/**
 * Картинки, загруженные через админку, хранятся в базе как /uploads/имя.webp,
 * а лежат на сервере API. Для показа добавляем адрес сервера.
 */
export function assetUrl(url: string): string {
  return url.startsWith("/uploads/") ? `${API_URL}${url}` : url;
}
