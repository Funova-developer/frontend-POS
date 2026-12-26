/** Makes a picture ready to be a logo: PNG or JPEG, at most 600 px wide and 300 KB. Runs in the browser. */
export const LOGO_MAX_BYTES = 300 * 1024;
export const LOGO_MAX_SIDE = 600;

export function logoFileProblem(file: { type: string; size: number }): string | null {
  if (!/^image\/(png|jpeg)$/.test(file.type)) return "Pick a PNG or JPEG picture. Other types (like SVG or WebP) cannot be used.";
  if (file.size > 12 * 1024 * 1024) return "That picture is very large. Pick one under 12 MB.";
  return null;
}

/** The size a picture is drawn at: the longest side is at most `max`, never enlarged. */
export function fitSize(w: number, h: number, max = LOGO_MAX_SIDE): { w: number; h: number } {
  if (w <= 0 || h <= 0) return { w: 1, h: 1 };
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

const blobOf = (c: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob | null>((ok) => c.toBlob(ok, type, q));
const base64Of = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] ?? ""); r.onerror = () => no(new Error("read")); r.readAsDataURL(b); });

export async function prepareLogo(file: File): Promise<{ base64: string; preview: string }> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error("That file could not be read as a picture.");
  const { w, h } = fitSize(bmp.width, bmp.height);
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); if (!g) throw new Error("Your browser cannot prepare the picture.");
  if (file.type === "image/jpeg") { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); }
  g.drawImage(bmp, 0, 0, w, h); bmp.close?.();
  let out = await blobOf(c, "image/png");
  for (const q of [0.9, 0.8, 0.65, 0.5]) {
    if (out && out.size <= LOGO_MAX_BYTES) break;
    const flat = document.createElement("canvas"); flat.width = w; flat.height = h;
    const f = flat.getContext("2d")!; f.fillStyle = "#fff"; f.fillRect(0, 0, w, h); f.drawImage(c, 0, 0);
    out = await blobOf(flat, "image/jpeg", q);
  }
  if (!out || out.size > LOGO_MAX_BYTES) throw new Error("The picture is still too big after shrinking. Try a simpler logo.");
  return { base64: await base64Of(out), preview: URL.createObjectURL(out) };
}

// ---------------------------------------------------------------------------------------------------------------- bill logo upload
import { fitInside, logoPickProblem, logoSizeProblem, LOGO_UPLOAD_MAX_BYTES } from "./billText.ts";

/** The longest side sent to the server. Printers are 576 dots wide at most, so more is wasted. */
const UPLOAD_MAX_SIDE = 1200;

/**
 * Makes a picked file ready for the bill logo: a PNG (or, if that is too big, a JPEG) under 1 MB, at most 1200 dots on the longest side.
 * A PNG that is already small enough is sent as it is, so its clear background stays clear. Runs in the browser.
 */
export async function prepareLogoUpload(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const problem = logoPickProblem(file);
  if (problem) throw new Error(problem);
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error("That file could not be opened as a picture. Try saving it again as a PNG.");
  try {
    const tooSmall = logoSizeProblem(bmp.width, bmp.height);
    if (tooSmall) throw new Error(tooSmall);
    const { w, h } = fitInside(bmp.width, bmp.height, UPLOAD_MAX_SIDE);
    if (file.type === "image/png" && file.size <= LOGO_UPLOAD_MAX_BYTES && w === bmp.width && h === bmp.height) return { blob: file, width: w, height: h };
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext("2d");
    if (!g) throw new Error("Your browser could not prepare the picture.");
    g.drawImage(bmp, 0, 0, w, h);
    const toBlob = (type: string, q?: number) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, q));
    let out = await toBlob("image/png");
    if (!out || out.size > LOGO_UPLOAD_MAX_BYTES) {
      const flat = document.createElement("canvas");
      flat.width = w; flat.height = h;
      const f = flat.getContext("2d")!;
      f.fillStyle = "#ffffff"; f.fillRect(0, 0, w, h); f.drawImage(canvas, 0, 0);
      out = null;
      for (const q of [0.92, 0.82, 0.7, 0.55]) {
        const b = await new Promise<Blob | null>((ok) => flat.toBlob(ok, "image/jpeg", q));
        if (b && b.size <= LOGO_UPLOAD_MAX_BYTES) { out = b; break; }
      }
    }
    if (!out) throw new Error("The picture is still too big after shrinking. Try a simpler logo.");
    return { blob: out, width: w, height: h };
  } finally {
    bmp.close?.();
  }
}
