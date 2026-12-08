import type { Language } from "../data/translations";

/**
 * Тексты интерфейса страницы проекта (все остальные тексты приходят из документа сайта).
 * Тексты «проект не найден» и ошибок загрузки — в components/status/strings.ts.
 */
export const pageStrings: Record<Language, { prev: string; next: string; switcherLabel: string }> = {
  pl: {
    prev: "Poprzedni",
    next: "Następny",
    switcherLabel: "Inne projekty",
  },
  en: {
    prev: "Previous",
    next: "Next",
    switcherLabel: "Other projects",
  },
  uk: {
    prev: "Попередній",
    next: "Наступний",
    switcherLabel: "Інші проєкти",
  },
};
