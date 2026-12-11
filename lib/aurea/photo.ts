/**
 * Photos live inside the planner, so every sync carries them. These keep them small:
 * at most 720 px on the longest side, saved as WebP where the browser can (JPEG otherwise).
 */
export const PHOTO_MAX_SIDE = 720;
const QUALITY = 0.68;
/** A saved photo longer than this (characters of its data URL, about 90 KB) gets shrunk. */
export const PHOTO_SHRINK_THRESHOLD = 120_000;

function encode(canvas: HTMLCanvasElement) {
  const webp = canvas.toDataURL("image/webp", QUALITY);
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", QUALITY);
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not open image"));
    image.src = src;
  });
}

/** Draws an image no larger than `maxSide` and returns it as a compact data URL. Keeps the whole photo. */
export async function shrinkImageSrc(src: string, maxSide = PHOTO_MAX_SIDE) {
  const image = await loadImage(src);
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return encode(canvas);
}

export function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

/** For a photo already saved in the planner: a smaller copy, or null if it's already small or can't be shrunk. */
export async function shrinkSavedPhoto(dataUrl: string | undefined) {
  if (!dataUrl || !dataUrl.startsWith("data:image/") || dataUrl.length <= PHOTO_SHRINK_THRESHOLD) return null;
  try {
    const smaller = await shrinkImageSrc(dataUrl);
    return smaller.length < dataUrl.length * 0.9 ? smaller : null;
  } catch {
    return null;
  }
}

/** Saved photos that are bigger than they need to be. */
export function oversizedPhotos(photos: (string | undefined)[]) {
  return [...new Set(photos.filter((photo): photo is string => Boolean(photo && photo.startsWith("data:image/") && photo.length > PHOTO_SHRINK_THRESHOLD)))];
}
