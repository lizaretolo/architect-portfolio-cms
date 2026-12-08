import type { Language } from "./translations";
import type { HeroIconName } from "../components/ui/HeroIcon";

/**
 * ВРЕМЕННЫЕ слайды главного экрана.
 * Позже их заменят данные из админки (картинка и тексты для каждого слайда).
 *
 * imageUrl: свой путь к картинке слайда. Если не указан, берётся главная картинка
 *           из данных сайта (hero.imageUrl), чтобы после замены в админке первый слайд менялся сам.
 * imagePosition: точка фокуса (CSS object-position).
 *
 * Пока у слайдов 2 и 3 нет своих картинок, они показывают ту же картинку с другим кадрированием,
 * чтобы переход было видно. Чтобы подставить настоящие фото, впиши сюда imageUrl, например "/hero/2.jpg".
 */
export interface HeroFeature {
  icon: HeroIconName;
  title: string;
  text: string;
}

export interface HeroSlideText {
  /** Маленькая метка над заголовком: направление работы (одно на слайд) */
  tag: string;
  /** Название проекта с картинки, надпись справа сверху */
  project: string;
  /** Главная надпись (над линией) */
  title: string;
  /** Второстепенный текст (под линией) */
  desc: string;
  /** Три блока с иконками */
  features: HeroFeature[];
}

/** Подпись кнопки «перейти на страницу проекта» */
export const HERO_VIEW_PROJECT: Record<Language, string> = {
  pl: "Zobacz projekt",
  en: "View project",
  uk: "Переглянути проєкт",
};

export interface HeroSlide {
  id: string;
  /**
   * Куда ведёт кнопка под названием проекта. Страниц проектов пока нет,
   * поэтому временно ведёт к списку проектов. Позже сюда подставится адрес страницы проекта.
   */
  projectHref?: string;
  imageUrl?: string;
  imagePosition?: string;
  text: Record<Language, HeroSlideText>;
}

export const TEMP_HERO_SLIDES: HeroSlide[] = [
  {
    id: "s1",
    text: {
      pl: {
        tag: "Architektura",
        project: "Rezydencja Leśna",
        title: "Domy wpisane w krajobraz",
        desc: "Projektuję rezydencje, które wyrastają z działki: światło, widoki i materiał są częścią koncepcji od pierwszego szkicu.",
        features: [
          { icon: "sun", title: "Analiza światła", text: "Symulacje nasłonecznienia już na etapie koncepcji" },
          { icon: "cube", title: "Modele BIM", text: "Spójna dokumentacja bez kolizji" },
          { icon: "eye", title: "Wizualizacje 3D", text: "Realistyczny obraz przed budową" },
        ],
      },
      en: {
        tag: "Architecture",
        project: "Forest Residence",
        title: "Houses set into the landscape",
        desc: "I design residences that grow out of the plot: light, views and material are part of the concept from the very first sketch.",
        features: [
          { icon: "sun", title: "Daylight analysis", text: "Sun studies from the concept stage" },
          { icon: "cube", title: "BIM models", text: "Coordinated documentation, no clashes" },
          { icon: "eye", title: "3D visualisation", text: "A realistic picture before building" },
        ],
      },
      uk: {
        tag: "Архітектура",
        project: "Лісова резиденція",
        title: "Будинки, вписані в ландшафт",
        desc: "Проєктую резиденції, що виростають із ділянки: світло, краєвиди й матеріал є частиною концепції від першого ескізу.",
        features: [
          { icon: "sun", title: "Аналіз світла", text: "Симуляції сонця вже на етапі концепції" },
          { icon: "cube", title: "BIM-моделі", text: "Узгоджена документація без колізій" },
          { icon: "eye", title: "3D-візуалізація", text: "Реалістичне зображення до будівництва" },
        ],
      },
    },
  },
  {
    id: "s2",
    imagePosition: "15% 55%",
    text: {
      pl: {
        tag: "Wnętrza",
        project: "Apartament Aurora",
        title: "Światło i cisza we wnętrzach",
        desc: "Spokojne wnętrza z naturalnych materiałów, w których światło dnia buduje nastrój, a detal pozostaje w tle.",
        features: [
          { icon: "leaf", title: "Naturalne materiały", text: "Drewno, kamień i len o trwałej jakości" },
          { icon: "layers", title: "Dopracowany detal", text: "Rysunki wykonawcze do każdego węzła" },
          { icon: "sun", title: "Oświetlenie", text: "Scenariusze światła dopasowane do pory dnia" },
        ],
      },
      en: {
        tag: "Interiors",
        project: "Aurora Apartment",
        title: "Light and silence in interiors",
        desc: "Calm interiors made of natural materials, where daylight sets the mood and the detail stays in the background.",
        features: [
          { icon: "leaf", title: "Natural materials", text: "Timber, stone and linen built to last" },
          { icon: "layers", title: "Refined detail", text: "Working drawings for every junction" },
          { icon: "sun", title: "Lighting design", text: "Light scenes that follow the time of day" },
        ],
      },
      uk: {
        tag: "Інтер’єри",
        project: "Апартаменти Аврора",
        title: "Світло і тиша в інтер’єрах",
        desc: "Спокійні інтер’єри з натуральних матеріалів, де денне світло створює настрій, а деталь залишається у тіні.",
        features: [
          { icon: "leaf", title: "Натуральні матеріали", text: "Дерево, камінь і льон тривалої якості" },
          { icon: "layers", title: "Опрацьована деталь", text: "Робочі креслення до кожного вузла" },
          { icon: "sun", title: "Освітлення", text: "Сценарії світла під пору доби" },
        ],
      },
    },
  },
  {
    id: "s3",
    imagePosition: "85% 40%",
    text: {
      pl: {
        tag: "Urbanistyka",
        project: "Osiedle Nadbrzeże",
        title: "Przestrzeń do życia",
        desc: "Układy funkcjonalne, które żyją razem z domownikami, i rozwiązania, które obniżają koszty utrzymania budynku.",
        features: [
          { icon: "ruler", title: "Funkcjonalne plany", text: "Układ dopasowany do codziennych nawyków" },
          { icon: "leaf", title: "Energooszczędność", text: "Pasywne rozwiązania i dobra izolacja" },
          { icon: "cube", title: "Dokumentacja", text: "Kompletny projekt gotowy do pozwolenia" },
        ],
      },
      en: {
        tag: "Urbanism",
        project: "Waterfront Quarter",
        title: "Space for living",
        desc: "Functional layouts that live alongside the household, and solutions that lower the running costs of the building.",
        features: [
          { icon: "ruler", title: "Functional plans", text: "Layouts shaped around daily habits" },
          { icon: "leaf", title: "Energy efficiency", text: "Passive solutions and good insulation" },
          { icon: "cube", title: "Documentation", text: "A complete design, permit-ready" },
        ],
      },
      uk: {
        tag: "Урбаністика",
        project: "Квартал Набережна",
        title: "Простір для життя",
        desc: "Функціональні планування, що живуть разом із мешканцями, та рішення, які знижують витрати на утримання будівлі.",
        features: [
          { icon: "ruler", title: "Функціональні плани", text: "Планування під щоденні звички" },
          { icon: "leaf", title: "Енергоефективність", text: "Пасивні рішення та якісна ізоляція" },
          { icon: "cube", title: "Документація", text: "Повний проєкт, готовий до дозволу" },
        ],
      },
    },
  },
];
