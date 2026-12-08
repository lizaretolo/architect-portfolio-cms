import type { ContactKind } from "../utils/contacts";
import { uid } from "./ids";
import type { AdminContactRow } from "./types";

export const KIND_OPTIONS: { id: ContactKind; name: string }[] = [
  { id: "email", name: "Email" },
  { id: "phone", name: "Phone" },
  { id: "telegram", name: "Telegram" },
  { id: "whatsapp", name: "WhatsApp" },
  { id: "instagram", name: "Instagram" },
  { id: "facebook", name: "Facebook" },
  { id: "linkedin", name: "LinkedIn" },
  { id: "behance", name: "Behance" },
  { id: "address", name: "Address" },
  { id: "other", name: "Other (own label)" },
];

/** Автоматическая ссылка есть только у почты и телефона */
export const supportsAuto = (kind: ContactKind): boolean => kind === "email" || kind === "phone";

export function newContactRow(kind: ContactKind): AdminContactRow {
  return {
    id: uid(),
    kind,
    customLabel: {},
    sameText: kind !== "address",
    texts: {},
    linkMode: supportsAuto(kind) ? "auto" : kind === "address" ? "none" : "custom",
    url: "",
    inMenu: true,
    inFooter: kind === "linkedin" || kind === "instagram" || kind === "behance",
  };
}
