/** Rules for a menu item photo, in plain words. No browser or network here, so they can be tested. */

/** The longest side of a kept item photo. Big enough for a sharp tile, small enough for a slow connection. */
export const PHOTO_LONGEST_SIDE = 800;
/** The server refuses anything smaller than this on its shorter side. */
export const PHOTO_MIN_SIDE = 120;
const PHOTO_TYPES = ["image/png", "image/jpeg", "image/webp"];

/** Why this file cannot be a photo, in plain words, or null when it can. */
export function photoProblem(file: { type: string; size: number }): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return "Choose a JPEG, PNG or WebP picture.";
  if (file.size <= 0) return "That file is empty.";
  if (file.size > 25 * 1024 * 1024) return "That picture is too big. Choose one under 25 MB.";
  return null;
}

/** True when a picture of this size is large enough for the server. */
export const bigEnough = (w: number, h: number): boolean => Math.min(w, h) >= PHOTO_MIN_SIDE;

