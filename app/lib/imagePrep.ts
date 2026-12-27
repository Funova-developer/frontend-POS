import { fitWithin, MAX_FILE_BYTES } from "./expenseText.ts";

/** The longest side of a bill photo that is kept. Big enough to read every line of a bill. */
const LONGEST_SIDE = 1800;
/** Pictures at or below this size are sent as they are. */
const LEAVE_ALONE = 1.2 * 1024 * 1024;

/**
 * Makes a bill picture light enough to send from a phone on a slow connection: a camera picture of 6 MB becomes about 400 KB and stays readable.
 * A PDF and a small picture are not touched. If the browser cannot do it, the original is sent (and the server refuses it only if it is over 8 MB).
 */
export async function prepareBill(file: File): Promise<File> {
  if (file.type === "application/pdf") return file;
  if (file.size <= LEAVE_ALONE && file.type !== "image/png") return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const { w, h } = fitWithin(bitmap.width, bitmap.height, LONGEST_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

/** Is this file small enough for the server? Checked before sending, so the person hears it at once. */
export const fitsServer = (f: { size: number }): boolean => f.size > 0 && f.size <= MAX_FILE_BYTES;
