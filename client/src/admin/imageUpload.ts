import { API_URL } from "../utils/apiUrl";

/** Самая длинная сторона после уменьшения. Для экрана 4K с запасом. */
const MAX_SIDE = 2400;

/** PNG (схемы, чертежи, планы) загружается без потерь: самая длинная сторона и размер файла (как на сервере) */
const PNG_MAX_SIDE = 10000;
const PNG_MAX_BYTES = 30 * 1024 * 1024;

const isPng = (file: File) => file.type === "image/png" || /\.png$/i.test(file.name);

/**
 * PNG без потерь: файл уходит на сервер как есть (каждый пиксель как в оригинале), сайт показывает уменьшенные копии,
 * а лупа — этот оригинал. Если картинка больше 10000 px, она уменьшается, но остаётся PNG (тоже без сжатия с потерями).
 * Место съёмки и прочие данные из PNG не удаляются (у схем их обычно нет).
 */
async function prepareLosslessPng(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`“${file.name}” can’t be read as an image (use JPEG, PNG or WebP).`);
  }
  const longest = Math.max(bitmap.width, bitmap.height);
  if (longest <= PNG_MAX_SIDE) {
    bitmap.close();
    if (file.size > PNG_MAX_BYTES) {
      throw new Error(`“${file.name}” is too large for a lossless PNG (max 30 MB). Save it with fewer colours or smaller.`);
    }
    return file.type === "image/png" ? file : new Blob([file], { type: "image/png" });
  }

  const scale = PNG_MAX_SIDE / longest;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser can’t process images.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const png = await canvasToBlob(canvas, "image/png", 1);
  if (!png) throw new Error(`Could not prepare “${file.name}”.`);
  if (png.size > PNG_MAX_BYTES) throw new Error(`“${file.name}” is too large for a lossless PNG (max 30 MB).`);
  return png;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Готовит картинку к загрузке: уменьшает до разумного размера и сжимает (WebP).
 * Заодно пропадают скрытые данные из фото (например, место съёмки).
 * PNG (без своего maxSide, как у значка сайта) не сжимается: см. prepareLosslessPng.
 */
export async function prepareImage(file: File, maxSide?: number): Promise<Blob> {
  if (maxSide === undefined && isPng(file)) return prepareLosslessPng(file);
  maxSide ??= MAX_SIDE;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`“${file.name}” can’t be read as an image (use JPEG, PNG or WebP).`);
  }

  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser can’t process images.");

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const webp = await canvasToBlob(canvas, "image/webp", 0.86);
  if (webp && webp.type === "image/webp") return webp;

  // Браузер не умеет WebP: JPEG на белом фоне
  const flat = document.createElement("canvas");
  flat.width = width;
  flat.height = height;
  const flatCtx = flat.getContext("2d");
  if (!flatCtx) throw new Error("Your browser can’t process images.");
  flatCtx.fillStyle = "#fff";
  flatCtx.fillRect(0, 0, width, height);
  flatCtx.drawImage(canvas, 0, 0);

  const jpeg = await canvasToBlob(flat, "image/jpeg", 0.88);
  if (!jpeg) throw new Error(`Could not prepare “${file.name}”.`);
  return jpeg;
}

/** Отправляет подготовленную картинку на сервер, возвращает её адрес вида /uploads/… */
export async function uploadImage(blob: Blob): Promise<string> {
  const res = await fetch(`${API_URL}/api/admin/uploads`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": blob.type || "application/octet-stream" },
    body: blob,
  });

  if (res.status === 401 || res.status === 403) throw new Error("Your session has expired. Sign in again.");
  if (res.status === 413) {
    // Старый сервер принимает до 8 МБ; новый — PNG до 30 МБ (и nginx должен пропускать столько же)
    throw new Error(
      blob.type === "image/png"
        ? "The PNG is too large for the server (max 30 MB; an older server or nginx may allow only 8 MB)."
        : "The image is too large (max 8 MB)."
    );
  }
  if (res.status === 400) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? "The server rejected the image.");
  }
  if (!res.ok) throw new Error(`Image upload failed (${res.status}).`);

  const data = await res.json();
  return data.url as string;
}
