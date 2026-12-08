import type { Language } from "../../data/translations";

/** Тексты страниц ошибок на языках сайта */
export type StatusKind = "notfound" | "noproject" | "offline" | "server" | "crash";

interface KindText {
  code: string;
  title: string;
  text: string;
}

interface StatusStrings extends Record<StatusKind, KindText> {
  home: string;
  retry: string;
  retrying: string;
  reload: string;
  suggest: string;
  /** Подпись под кнопкой: запрос повторяется сам */
  auto: (seconds: number) => string;
}

export const statusStrings: Record<Language, StatusStrings> = {
  pl: {
    notfound: {
      code: "Błąd 404",
      title: "Tej strony tu nie ma",
      text: "Adres mógł się zmienić albo strona została usunięta. Zacznij od strony głównej lub zajrzyj do jednego z projektów.",
    },
    noproject: {
      code: "Błąd 404",
      title: "Nie znaleziono projektu",
      text: "Ten projekt mógł zostać przeniesiony albo nie jest już publikowany. Zobacz pozostałe realizacje.",
    },
    offline: {
      code: "Brak połączenia",
      title: "Jesteś offline",
      text: "Sprawdź połączenie z internetem. Strona spróbuje ponownie sama, gdy tylko sieć wróci.",
    },
    server: {
      code: "Błąd serwera",
      title: "Serwer nie odpowiada",
      text: "Coś po naszej stronie chwilowo nie działa. Spróbuj ponownie za chwilę.",
    },
    crash: {
      code: "Błąd",
      title: "Coś poszło nie tak",
      text: "Strona napotkała nieoczekiwany problem. Zwykle pomaga jej odświeżenie.",
    },
    home: "Strona główna",
    retry: "Spróbuj ponownie",
    retrying: "Łączenie…",
    reload: "Odśwież stronę",
    suggest: "Może zainteresuje Cię",
    auto: (s) => `Ponawiamy połączenie automatycznie co ${s} sekund.`,
  },
  en: {
    notfound: {
      code: "Error 404",
      title: "This page isn’t here",
      text: "The address may have changed or the page was removed. Start from the home page or take a look at one of the projects.",
    },
    noproject: {
      code: "Error 404",
      title: "Project not found",
      text: "This project may have moved or is no longer published. Have a look at the other works.",
    },
    offline: {
      code: "No connection",
      title: "You are offline",
      text: "Check your internet connection. The page will try again by itself as soon as you are back online.",
    },
    server: {
      code: "Server error",
      title: "The server is not responding",
      text: "Something on our side is temporarily not working. Please try again in a moment.",
    },
    crash: {
      code: "Error",
      title: "Something went wrong",
      text: "The page ran into an unexpected problem. Reloading it usually helps.",
    },
    home: "Home page",
    retry: "Try again",
    retrying: "Connecting…",
    reload: "Reload the page",
    suggest: "You might like",
    auto: (s) => `We retry automatically every ${s} seconds.`,
  },
  uk: {
    notfound: {
      code: "Помилка 404",
      title: "Такої сторінки тут немає",
      text: "Адреса могла змінитися, або сторінку видалено. Почніть з головної або перегляньте один із проєктів.",
    },
    noproject: {
      code: "Помилка 404",
      title: "Проєкт не знайдено",
      text: "Цей проєкт могли перенести, або він більше не опублікований. Перегляньте інші роботи.",
    },
    offline: {
      code: "Немає з’єднання",
      title: "Ви офлайн",
      text: "Перевірте з’єднання з інтернетом. Сторінка спробує ще раз сама, щойно мережа повернеться.",
    },
    server: {
      code: "Помилка сервера",
      title: "Сервер не відповідає",
      text: "Щось на нашому боці тимчасово не працює. Спробуйте ще раз за хвилину.",
    },
    crash: {
      code: "Помилка",
      title: "Щось пішло не так",
      text: "Сторінка натрапила на неочікувану проблему. Зазвичай допомагає оновлення.",
    },
    home: "Головна сторінка",
    retry: "Спробувати ще раз",
    retrying: "З’єднання…",
    reload: "Оновити сторінку",
    suggest: "Можливо, вас зацікавить",
    auto: (s) => `Повторюємо з’єднання автоматично кожні ${s} секунд.`,
  },
};
