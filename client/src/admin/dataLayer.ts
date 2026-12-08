import { API_URL } from "../utils/apiUrl";
import { prepareImage, uploadImage } from "./imageUpload";
import type { LoadedDocument } from "./loadDocument";
import { normalizeDocument, withHeroMainImages } from "./normalize";
import type { AdminDocument, AdminImage, AdminProject } from "./types";
import type { Background, ProjectPage } from "../projectPage/types";
import { projectTitle } from "../projectPage/resolve";


/** Сервер для админки подключён */
export const BACKEND_CONNECTED = true;

/** Уже загруженные файлы: если сохранение не удалось, повторная попытка не загружает их заново */
const uploadedCache = new WeakMap<File, string>();

/** Значок сайта маленький: большая картинка ему не нужна */
const FAVICON_MAX_SIDE = 256;

/** Загружает на сервер картинки, выбранные файлом, и подставляет их адреса в документ */
async function uploadPending(doc: AdminDocument, onStatus?: (text: string) => void): Promise<AdminDocument> {
  const pending: { img: AdminImage; maxSide?: number; keepSvg?: boolean }[] = [];
  const collect = (img: AdminImage | null | undefined, maxSide?: number, keepSvg?: boolean) => {
    if (!img) return;
    if (img.file) pending.push({ img, maxSide, keepSvg });
    else if (img.url.startsWith("blob:")) throw new Error("An image file was lost. Choose it again.");
  };

  collect(doc.site.favicon, FAVICON_MAX_SIDE);
  collect(doc.hero?.image);
  doc.hero?.slides.forEach((s) => collect(s.image));
  collect(doc.profile.avatar);
  doc.projects.forEach((p) => {
    collect(p.image);
    collect(p.cardImage);
    p.gallery.forEach((g) => collect(g));
    // картинки страницы проекта: слайды, фоны и рисунок-декор
    if (p.page) {
      collectBackground(p.page.background);
      collectBackground(p.page.switcher?.background);
      p.page.slides.forEach((sl) => {
        sl.images.forEach((img) => collect(img));
        collectBackground(sl.background);
        // рисунок-декор может быть SVG: он загружается как есть (сервер проверяет, что в нём нет опасного)
        collect(sl.decor?.image, undefined, true);
      });
    }
  });

  function collectBackground(bg: Background | null | undefined) {
    if (bg && bg.type === "image") collect(bg.image);
  }

  if (pending.length === 0) return doc;

  const urls = new Map<string, string>();
  for (let i = 0; i < pending.length; i++) {
    const { img, maxSide, keepSvg } = pending[i];
    const file = img.file!;
    onStatus?.(`Uploading image ${i + 1} of ${pending.length}…`);

    let url = uploadedCache.get(file);
    if (!url) {
      const svg = keepSvg && (file.type === "image/svg+xml" || /\.svg$/i.test(file.name));
      url = await uploadImage(svg ? new Blob([file], { type: "image/svg+xml" }) : await prepareImage(file, maxSide));
      uploadedCache.set(file, url);
    }
    urls.set(img.id, url);
  }
  onStatus?.("Saving…");

  const swap = <T extends AdminImage | null>(img: T): T =>
    img && urls.has(img.id) ? ({ ...img, url: urls.get(img.id)!, file: undefined } as T) : img;

  const swapBackground = (bg: Background | null | undefined) =>
    bg && bg.type === "image" ? { ...bg, image: swap(bg.image) } : bg;

  const swapPage = (page: ProjectPage | null | undefined): ProjectPage | null | undefined =>
    page
      ? {
          ...page,
          background: swapBackground(page.background),
          switcher: page.switcher ? { ...page.switcher, background: swapBackground(page.switcher.background) ?? null } : page.switcher,
          slides: page.slides.map((sl) => ({
            ...sl,
            images: sl.images.map((img) => swap(img)),
            background: swapBackground(sl.background),
            decor: sl.decor ? { ...sl.decor, image: swap(sl.decor.image) } : sl.decor,
          })),
        }
      : page;

  return {
    ...doc,
    site: { ...doc.site, favicon: swap(doc.site.favicon) },
    hero: doc.hero
      ? {
          ...doc.hero,
          image: swap(doc.hero.image),
          slides: doc.hero.slides.map((s) => ({ ...s, image: swap(s.image) })),
        }
      : null,
    profile: { ...doc.profile, avatar: swap(doc.profile.avatar) },
    projects: doc.projects.map((p) => ({
      ...p,
      image: swap(p.image),
      cardImage: p.cardImage ? swap(p.cardImage) : p.cardImage,
      gallery: p.gallery.map((g) => swap(g) as AdminImage),
      page: swapPage(p.page),
    })),
  };
}

/**
 * Единственное место, которое отправляет черновик на сервер (кнопка Save changes).
 * Сначала загружаются новые картинки, потом сервер проверяет данные и сохраняет новую версию сайта.
 */
export async function persistDocument(
  doc: AdminDocument,
  revision: number,
  onStatus?: (text: string) => void
): Promise<LoadedDocument> {
  // «Main image of the project» у слайдов главного экрана: сервер получает копию главной картинки проекта
  const ready = await uploadPending(withHeroMainImages(doc), onStatus);

  // поле file (выбранный файл) на сервер не отправляется
  const body = JSON.stringify(
    { baseRevision: revision, document: ready },
    (key, value) => (key === "file" ? undefined : value)
  );

  const res = await fetch(`${API_URL}/api/admin/site`, {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body,
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error("Your session has expired. Sign in again (your changes stay on this page).");
  }
  if (res.status === 409) {
    throw new Error("The site was changed elsewhere (another tab?). Reload this page to continue.");
  }
  if (res.status === 413) throw new Error("The data is too large to save.");
  if (res.status === 400) {
    const data = await res.json().catch(() => ({}));
    const errors: string[] = Array.isArray(data.errors) ? data.errors : [];
    throw new Error(
      errors.length > 0
        ? `Not saved: ${errors.slice(0, 3).map((e) => friendlyError(e, ready.projects)).join("; ")}${errors.length > 3 ? ` (and ${errors.length - 3} more)` : ""}`
        : "The server rejected the changes."
    );
  }
  if (!res.ok) throw new Error(`Saving failed (${res.status}). Try again.`);

  const data = await res.json();
  const saved = normalizeDocument(data.document as AdminDocument);
  // Сервер старой версии молча отбрасывает незнакомые поля: своя картинка карточки (cardImage) тогда пропадает
  const lostCard = ready.projects.some((p) => p.cardImage && !saved.projects.find((x) => x.id === p.id)?.cardImage);
  // То же с видом блока «предыдущий / следующий проект» (поле page.switcher появилось позже)
  const lostSwitcher = ready.projects.some((p) => p.page?.switcher && !saved.projects.find((x) => x.id === p.id)?.page?.switcher);
  const warnings = [
    lostCard && "Saved, but the server did not keep the card images (own card picture). Update the server and choose them again.",
    lostSwitcher &&
      "Saved, but the server did not keep the look of the project switcher (Page settings → Project switcher). Update the server and set it again.",
  ].filter(Boolean);
  return {
    doc: saved,
    revision: data.revision as number,
    warning: warnings.length > 0 ? warnings.join(" ") : undefined,
  };
}

/**
 * Ошибка сервера человеческим языком. Сервер называет место ошибки путём в документе:
 * «projects[3].page.slides[2].images[1].url: …». Номер проекта заменяем на его название, путь на слова.
 */
export function friendlyError(message: string, projects: AdminProject[]): string {
  const name = (n: string) => {
    const p = projects[Number(n) - 1];
    const title = p ? projectTitle(p, "pl") || projectTitle(p, "en") || projectTitle(p, "uk") : "";
    return title ? `“${title}”` : `project ${n}`;
  };
  return message
    .replace(/projects\[(\d+)\]\.previousSlugs/g, (_, n) => `${name(n)}, old page addresses`)
    .replace(/projects\[(\d+)\]\.slug/g, (_, n) => `${name(n)}, page address`)
    .replace(/projects\[(\d+)\]\.page/g, (_, n) => `${name(n)}, page`)
    .replace(/projects\[(\d+)\]/g, (_, n) => name(n))
    .replace(/\.slides\[(\d+)\]/g, (_, n) => `, slide ${n}`)
    .replace(/\.images\[(\d+)\]/g, (_, n) => `, image ${n}`)
    .replace(/\.blocks\[(\d+)\]/g, (_, n) => `, text block ${n}`)
    .replace(/\.texts\.(pl|en|uk)\b/g, (_, l: string) => ` (${l === "uk" ? "UA" : l.toUpperCase()})`);
}

// ---------- История версий ----------

export interface RevisionInfo {
  id: number;
  createdUtc: string;
  createdBy: string;
  summary: string;
  current: boolean;
}

export async function listRevisions(): Promise<RevisionInfo[]> {
  const res = await fetch(`${API_URL}/api/admin/revisions`, { credentials: "include" });
  if (res.status === 401 || res.status === 403) throw new Error("Your session has expired. Sign in again.");
  if (!res.ok) throw new Error(`Could not load the history (${res.status}).`);
  return (await res.json()) as RevisionInfo[];
}

/** Откат: выбранная версия становится новой актуальной версией сайта */
export async function restoreRevision(id: number): Promise<LoadedDocument> {
  const res = await fetch(`${API_URL}/api/admin/revisions/${id}/restore`, {
    method: "POST",
    credentials: "include",
  });
  if (res.status === 401 || res.status === 403) throw new Error("Your session has expired. Sign in again.");
  if (res.status === 400) {
    const data = await res.json().catch(() => ({}));
    const errors: string[] = Array.isArray(data.errors) ? data.errors : [];
    throw new Error(errors.length > 0 ? `Not restored: ${errors.slice(0, 2).join("; ")}` : "This version can’t be restored.");
  }
  if (!res.ok) throw new Error(`Restoring failed (${res.status}).`);

  const data = await res.json();
  return { doc: normalizeDocument(data.document as AdminDocument), revision: data.revision as number };
}
