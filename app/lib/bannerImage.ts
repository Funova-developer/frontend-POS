import { fitWithin } from "./expenseText.ts";

/** Pictures of banners on the guest page: made ready before they are sent. Wide, upright, JPEG, at most about 1.8 MB. */
export const BANNER_WIDEST = 1200;
export const BANNER_MIN_W = 300;
export const BANNER_MIN_H = 100;
const MAX_BYTES = 1_800_000;

export async function prepareBannerPhoto(file: File): Promise<File> {
  if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) throw new Error("Use a PNG, JPEG or WebP picture.");
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch { throw new Error("This picture could not be opened. Try another one."); }
  if (bitmap.width < BANNER_MIN_W || bitmap.height < BANNER_MIN_H) { bitmap.close?.(); throw new Error(`That picture is too small. It must be at least ${BANNER_MIN_W} pixels wide and ${BANNER_MIN_H} high.`); }
  const { w, h } = fitWithin(bitmap.width, bitmap.height, BANNER_WIDEST);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) { bitmap.close?.(); throw new Error("This browser cannot prepare the picture."); }
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  for (const q of [0.86, 0.74, 0.62, 0.5]) {
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", q));
    if (blob && blob.size <= MAX_BYTES) return new File([blob], "banner.jpg", { type: "image/jpeg" });
  }
  throw new Error("The picture is still too big after shrinking. Try a simpler one.");
}
