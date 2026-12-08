import { translations, type Language } from "../data/translations";

export type ContactKind =
  | "email"
  | "phone"
  | "telegram"
  | "whatsapp"
  | "instagram"
  | "facebook"
  | "linkedin"
  | "behance"
  | "address"
  | "other";

const LABEL_KEYS: Partial<Record<ContactKind, keyof typeof translations.pl.drawer.labels>> = {
  email: "mail",
  phone: "phone",
  telegram: "telegram",
  whatsapp: "whatsapp",
  instagram: "instagram",
  facebook: "facebook",
  address: "address",
  linkedin: "linkedin",
};

/** Подпись слева («Poczta», «Telefon»…) на нужном языке */
export function labelForKind(kind: ContactKind, lang: Language, custom = ""): string {
  if (kind === "other") return custom;
  if (kind === "behance") return "Behance";
  const key = LABEL_KEYS[kind];
  return key ? translations[lang].drawer.labels[key] : custom;
}

/** Автоматическая ссылка для почты и телефона */
export function buildAutoUrl(kind: ContactKind, text: string): string {
  const t = text.trim();
  if (!t) return "";
  if (kind === "email") return `mailto:${t}`;
  if (kind === "phone") {
    const digits = t.replace(/[^\d+]/g, "");
    return digits ? `tel:${digits}` : "";
  }
  return "";
}

/** Ссылка без протокола: показывается, если у строки есть только ссылка */
export function prettyUrl(url: string): string {
  return url.replace(/^(https?:\/\/|mailto:|tel:)/i, "").replace(/\/$/, "");
}

export const isExternalUrl = (url: string): boolean => /^https?:\/\//i.test(url);
