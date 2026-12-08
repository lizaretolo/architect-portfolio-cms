import { API_URL } from "../utils/apiUrl";
import type { AdminDocument } from "../admin/types";
import { normalizeDocument } from "../admin/normalize";
import type { HeroIconName } from "../components/ui/HeroIcon";
import type { Project } from "../types/project";
import type { ContactKind } from "../utils/contacts";


// ---------- Данные, которые получают компоненты сайта (уже на нужном языке) ----------

/** Слайд главного экрана, уже на нужном языке */
export interface HeroSlideView {
  id: string;
  /** Пусто: слайд показывает картинку по умолчанию (hero.imageUrl) */
  imageUrl: string;
  imagePosition?: string;
  tag: string;
  project: string;
  title: string;
  desc: string;
  /** Адрес страницы проекта для кнопки «Zobacz projekt»; нет: кнопка ведёт к списку проектов */
  projectHref?: string;
  /** Только заполненные блоки */
  features: { icon: HeroIconName; title: string; text: string }[];
}

export interface Hero {
  index: string;
  eyebrow: string;
  titleStart: string;
  titleEm: string;
  desc: string;
  imageUrl: string;
  imageAlt: string;
  credit: string;
  /** Точка фокуса фона, например "35% 60%" (CSS object-position) */
  imagePosition?: string;
  /** Слайды из админки. Пусто (старые версии сайта): показываются слайды по умолчанию */
  slides?: HeroSlideView[];
  /** Только для режима администратора */
  admin?: { languages: string[]; shownLang: string; requestedLang: string };
}

export interface About {
  quoteStart: string;
  quoteEm: string;
  bio: string;
  /** Ссылка кнопки: undefined = почта из контактов, пустая строка = кнопки нет */
  link?: string;
  /** Только для режима администратора */
  admin?: { languages: string[]; shownLang: string; requestedLang: string };
}

export interface CvEntry {
  id?: string;
  period: string;
  role: string;
  place: string;
  /** Только для режима администратора */
  admin?: { languages: string[]; shownLang: string; requestedLang: string };
}

export interface Cv {
  education: CvEntry[];
  jobs: CvEntry[];
}

/** Строка в меню контактов, уже на нужном языке */
export interface ContactRow {
  id: string;
  kind: ContactKind;
  label: string;
  text: string;
  /** Пусто, если строка без ссылки */
  url: string;
  /** Показывать в меню контактов */
  inMenu: boolean;
  /** Показывать ссылкой в футере (нужна ссылка) */
  inFooter: boolean;
}

/** Тексты футера, уже на нужном языке */
export interface FooterData {
  eyebrow: string;
  titleStart: string;
  titleEm: string;
  /** Большая строка с почтой. Нет, если текст пустой */
  mail?: { text: string; url: string };
  /** Только для режима администратора */
  admin?: { languages: string[]; shownLang: string; requestedLang: string };
}

/** Ссылка на сайт со старыми проектами, уже на нужном языке */
export interface OldProjects {
  text: string;
  /** Пусто: ссылку на сайте не показываем */
  url: string;
  /** Только для режима администратора */
  admin?: { languages: string[]; shownLang: string; requestedLang: string };
}

/** Данные для шапки и меню контактов, уже на нужном языке */
export interface Profile {
  initials: string;
  name: string;
  /** Вторая строка в шапке: «Architekt» */
  headerRole: string;
  /** Строка под именем в меню: «Architektka / Warszawa» */
  drawerLine: string;
  avatarUrl: string;
  avatarPosition?: string;
}

export interface Contact {
  rows: ContactRow[];
}

/** Название сайта и значок (вкладка браузера) */
export interface SiteInfo {
  title: string;
  faviconUrl: string;
}

export interface Portfolio {
  site?: SiteInfo;
  hero: Hero | null;
  projects: Project[];
  about: About | null;
  cv: Cv;
  contact: Contact | null;
  profile?: Profile | null;
  footer?: FooterData | null;
  oldProjects?: OldProjects;
}

// ---------- Загрузка сайта ----------

const SITE_TIMEOUT = 12_000;

/** Весь сайт одним документом (все языки сразу). Скрытые проекты сервер не отдаёт. */
export async function getSite(signal?: AbortSignal): Promise<AdminDocument> {
  let lastError: unknown;

  // Одна повторная попытка: на случай, если сервер ещё просыпается.
  // Каждая попытка не дольше SITE_TIMEOUT: зависший сервер не держит страницу загрузки бесконечно
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const stop = () => controller.abort();
    signal?.addEventListener("abort", stop);
    const timer = setTimeout(stop, SITE_TIMEOUT);
    try {
      const res = await fetch(`${API_URL}/api/site`, { signal: controller.signal });
      if (!res.ok) throw new Error(`API error ${res.status}`);
      return normalizeDocument((await res.json()) as AdminDocument);
    } catch (e) {
      if (signal?.aborted) throw e;
      lastError = controller.signal.aborted ? new Error("API timeout") : e;
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 400));
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
    }
  }

  throw lastError;
}
