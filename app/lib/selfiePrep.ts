import { dataUrlToBase64, SELFIE_SIDE } from "./attendanceText.ts";

/**
 * Turns the picture a phone camera gives (often 4 to 8 MB) into a small face photo of about 30 to 60 KB, as the text the server expects.
 * The photo is proof of who punched, not a portrait, so it is shrunk hard. Throws a readable message if the browser cannot read the picture.
 */
export async function prepareSelfie(file: File): Promise<{ base64: string; preview: string }> {
  if (!file.type.startsWith("image/")) throw new Error("Choose a photo.");
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error("This photo could not be read. Take it again."); }
  const scale = Math.min(1, SELFIE_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale)); const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This phone cannot prepare the photo.");
  ctx.drawImage(bitmap, 0, 0, w, h); bitmap.close?.();
  const url = canvas.toDataURL("image/jpeg", 0.72);
  return { base64: dataUrlToBase64(url), preview: url };
}

export interface Where { lat: number; lng: number }
/** Asks the phone where it is. The answer says why when it fails, in words a staff member understands. */
export function whereAmI(): Promise<Where> {
  return new Promise((ok, no) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return no(new Error("This phone cannot tell where it is."));
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => no(new Error(e.code === 1 ? "Allow the location for this page, then try again." : "Could not find your location. Go near a window and try again.")),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  });
}
