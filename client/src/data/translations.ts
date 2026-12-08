export type Language = "pl" | "en" | "uk";

/**
 * Подпись языка для людей (кнопки, списки). Внутренний код остаётся "uk" (так украинский называют
 * браузеры и стандарты, на нём держатся переводы и данные), а показываем "UA", чтобы не путать с Великобританией.
 */
export function langLabel(code: string): string {
  const lower = code.toLowerCase();
  return lower === "uk" ? "UA" : lower.toUpperCase();
}

export const translations = {
  pl: {
    header: {
      profession: "Architekt",
      projects: "Projekty",
      about: "O mnie",
      experience: "Doświadczenie",
      talk: "Porozmawiajmy",
    },
    hero: {
      index: "Portfolio — 2025",
      eyebrow: "Architektura / Urbanistyka / Wnętrza",
      titleStart: "Projektuję miejsca,",
      titleEm: "na dłużej.",
      desc: "Architektka z Warszawy. Łączę prostotę formy z uważnością na kontekst, światło i potrzeby człowieka.",
    },
    projects: {
      eyebrow: "Wybrane realizacje",
      title: "Projekty",
      more: "Zobacz więcej",
    },
    about: {
      eyebrow: "O mnie",
      quoteStart: "Wierzę, że dobra architektura zaczyna się od ",
      quoteEm: "słuchania.",
      bio: "Jestem architektką z 7-letnim doświadczeniem w projektowaniu przestrzeni mieszkaniowych, publicznych i komercyjnych. Interesuje mnie architektura odpowiedzialna — osadzona w miejscu, trwała i bliska ludziom.",
      more: "Więcej Informacji",
    },
    cv: {
      education: "Edukacja",
      experience: "Doświadczenie",
      title: "CV",
      eduDegree: "Ukończone studia architektoniczne",
      eduCity: "Szczecin",
      jobs: [
        { period: "2021 — obecnie", role: "Senior Architect", place: "Studio Forma, Warszawa" },
        { period: "2018 — 2021", role: "Architect", place: "WXCA, Warszawa" },
        { period: "2016 — 2018", role: "Junior Architect", place: "Atelier Nord, Kopenhaga" },
        { period: "2010 — 2016", role: "Architektura i Urbanistyka", place: "Politechnika Warszawska" },
      ]
    },
    footer: {
      eyebrow: "Nowe projekty / Współpraca",
      titleStart: "Stwórzmy coś",
      titleEm: "wartościowego.",
      copyright: "© 2025 Aleksandra Kowalska",
      toTop: "Do góry ↑",
    },
    drawer: {
      navWord: "Nawigacja & ",
      contact: "Kontakt",
      roleCity: "Architektka / Warszawa",
      labels: {
        mail: "Poczta",
        phone: "Telefon",
        telegram: "Telegram",
        whatsapp: "WhatsApp",
        instagram: "Instagram",
        facebook: "Facebook",
        address: "Adres",
        linkedin: "LinkedIn",
      },
      writeWhatsApp: "Napisz na WhatsApp",
      addressText: "ul. Mokotowska 15/4\n00-640 Warszawa",
      copyright: "© 2025 Wszystkie prawa zastrzeżone",
    }
  },
  en: {
    header: {
      profession: "Architect",
      projects: "Projects",
      about: "About me",
      experience: "Experience",
      talk: "Let's talk",
    },
    hero: {
      index: "Portfolio — 2025",
      eyebrow: "Architecture / Urbanism / Interiors",
      titleStart: "Designing spaces that",
      titleEm: "endure.",
      desc: "Architect based in Warsaw. Combining minimalism with sensitivity to context, natural light, and human needs.",
    },
    projects: {
      eyebrow: "Selected Works",
      title: "Projects",
      more: "View more",
    },
    about: {
      eyebrow: "About me",
      quoteStart: "I believe that good architecture begins with ",
      quoteEm: "listening.",
      bio: "I am an architect with 7 years of experience in residential, public, and commercial spaces. I focus on responsible architecture — rooted in its place, durable, and human-centered.",
      more: "More Details",
    },
    cv: {
      education: "Education",
      experience: "Work Experience",
      title: "CV",
      eduDegree: "Degree in Architecture",
      eduCity: "Szczecin",
      jobs: [
        { period: "2021 — present", role: "Senior Architect", place: "Studio Forma, Warsaw" },
        { period: "2018 — 2021", role: "Architect", place: "WXCA, Warsaw" },
        { period: "2016 — 2018", role: "Junior Architect", place: "Atelier Nord, Copenhagen" },
        { period: "2010 — 2016", role: "Architecture & Urban Planning", place: "Warsaw University of Technology" },
      ]
    },
    footer: {
      eyebrow: "New Projects / Collaboration",
      titleStart: "Let's build something",
      titleEm: "meaningful.",
      copyright: "© 2025 Aleksandra Kowalska",
      toTop: "Back to top ↑",
    },
    drawer: {
      navWord: "Navigation & ",
      contact: "Contact",
      roleCity: "Architect / Warsaw",
      labels: {
        mail: "Email",
        phone: "Phone",
        telegram: "Telegram",
        whatsapp: "WhatsApp",
        instagram: "Instagram",
        facebook: "Facebook",
        address: "Address",
        linkedin: "LinkedIn",
      },
      writeWhatsApp: "Chat on WhatsApp",
      addressText: "ul. Mokotowska 15/4\n00-640 Warsaw",
      copyright: "© 2025 All rights reserved",
    }
  },
  uk: {
    header: {
      profession: "Архітекторка",
      projects: "Проєкти",
      about: "Про мене",
      experience: "Досвід",
      talk: "Поговорімо",
    },
    hero: {
      index: "Портфоліо — 2025",
      eyebrow: "Архітектура / Урбаністика / Інтер'єри",
      titleStart: "Створюю простори,",
      titleEm: "що залишаються надовго.",
      desc: "Архітекторка з Варшави. Поєдную простоту форми з увагою до контексту, природного світла та потреб людини.",
    },
    projects: {
      eyebrow: "Обрані реалізації",
      title: "Проєкти",
      more: "Показати більше",
    },
    about: {
      eyebrow: "Про мене",
      quoteStart: "Я вірю, що хороша архітектура починається з ",
      quoteEm: "уміння слухати.",
      bio: "Архітекторка з 7-річним досвідом проєктування житлових, громадських та комерційних об'єктів. Мене надихає відповідальна архітектура — довговічна, споріднена з місцем і близька людям.",
      more: "Детальніше",
    },
    cv: {
      education: "Освіта",
      experience: "Досвід роботи",
      title: "CV",
      eduDegree: "Закінчила архітектурний факультет",
      eduCity: "Щецин",
      jobs: [
        { period: "2021 — дотепер", role: "Senior Architect", place: "Studio Forma, Варшава" },
        { period: "2018 — 2021", role: "Architect", place: "WXCA, Варшава" },
        { period: "2016 — 2018", role: "Junior Architect", place: "Atelier Nord, Копенгаген" },
        { period: "2010 — 2016", role: "Архітектура та урбаністика", place: "Варшавська Політехніка" },
      ]
    },
    footer: {
      eyebrow: "Нові проєкти / Співпраця",
      titleStart: "Створімо щось",
      titleEm: "значуще.",
      copyright: "© 2025 Олександра Ковальська",
      toTop: "Вгору ↑",
    },
    drawer: {
      navWord: "Навігація & ",
      contact: "Контакти",
      roleCity: "Архітекторка / Варшава",
      labels: {
        mail: "Пошта",
        phone: "Телефон",
        telegram: "Telegram",
        whatsapp: "WhatsApp",
        instagram: "Instagram",
        facebook: "Facebook",
        address: "Адреса",
        linkedin: "LinkedIn",
      },
      writeWhatsApp: "Написати у WhatsApp",
      addressText: "вул. Мокотовська 15/4\n00-640 Варшава",
      copyright: "© 2025 Всі права захищені",
    }
  }
};