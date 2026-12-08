/**
 * Адрес сервера API.
 *  - при разработке (npm run dev): http://localhost:5080
 *  - на сервере (npm run build): пустая строка = тот же сайт; nginx сам пересылает /api на бэкенд
 * Если API живёт на другом адресе, задайте VITE_API_URL при сборке (например, https://api.site.com).
 */
export const API_URL: string = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://localhost:5080" : "");
