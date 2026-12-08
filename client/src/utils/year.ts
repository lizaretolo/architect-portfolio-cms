/** Подставляет текущий год вместо любого года (19xx / 20xx) в тексте */
export function withCurrentYear(text: string): string {
  return text.replace(/\b(19|20)\d{2}\b/g, String(new Date().getFullYear()));
}
