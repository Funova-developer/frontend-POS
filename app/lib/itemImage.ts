import { menuApi } from "./api/menuApi";
import { fitWithin } from "./expenseText.ts";
import { bigEnough, PHOTO_LONGEST_SIDE, PHOTO_MIN_SIDE, photoProblem } from "./itemPhotoText.ts";

/** Pictures of menu items: shrinking a camera photo before it is sent, and keeping the pictures already fetched. */

/** Makes a photo ready to send: upright, longest side 800 px, JPEG. Throws a readable message when it cannot. */
export async function prepareItemPhoto(file: File): Promise<File> {
  const bad = photoProblem(file);
  if (bad) throw new Error(bad);
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch { throw new Error("This picture could not be opened. Try another one."); }
  if (!bigEnough(bitmap.width, bitmap.height)) { bitmap.close?.(); throw new Error(`That picture is too small. It must be at least ${PHOTO_MIN_SIDE} pixels on each side.`); }
  const { w, h } = fitWithin(bitmap.width, bitmap.height, PHOTO_LONGEST_SIDE);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) { bitmap.close?.(); throw new Error("This browser cannot prepare the picture."); }
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.86));
  if (!blob) throw new Error("This browser cannot prepare the picture.");
  return new File([blob], "item.jpg", { type: "image/jpeg" });
}

// ---- pictures already fetched ------------------------------------------------------------------------------------------------
// A picture is looked up by item and version (`image_rev`). A new version is a new key, so a changed photo shows at once and an
// unchanged one is never fetched twice. At most a few are fetched at the same moment, so a menu of 200 items does not flood the server.
const done = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
const waiting: Array<() => void> = [];
let running = 0;
const MAX_AT_ONCE = 5;

const slot = () => new Promise<void>((go) => { if (running < MAX_AT_ONCE) { running += 1; go(); } else waiting.push(() => { running += 1; go(); }); });
const free = () => { running -= 1; waiting.shift()?.(); };

/** The address a browser can show for an item's picture, or null when it has none or could not be loaded. */
export function itemPictureUrl(itemId: string, rev: string, outletId?: string): Promise<string | null> {
  const key = `${itemId}:${rev}`;
  const have = done.get(key);
  if (have) return Promise.resolve(have);
  const going = inflight.get(key);
  if (going) return going;
  const p = (async () => {
    await slot();
    try {
      const blob = await menuApi.picture(itemId, outletId);
      const url = URL.createObjectURL(blob);
      done.set(key, url);
      return url;
    } catch { return null; }
    finally { free(); inflight.delete(key); }
  })();
  inflight.set(key, p);
  return p;
}

/** Forgets an item's pictures (after it is changed or removed). */
export function forgetItemPicture(itemId: string): void {
  for (const k of [...done.keys()]) if (k.startsWith(`${itemId}:`)) { URL.revokeObjectURL(done.get(k)!); done.delete(k); }
}
