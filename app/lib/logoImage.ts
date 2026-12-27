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
