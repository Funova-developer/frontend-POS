/**
 * The words and rules of the bill settings screen: QR code kinds, what each one needs, what a link becomes,
 * and the look options (darkness, spacing, divider, logo). Plain functions, no React, so they can be tested.
 *
 * The rules here are the same ones the server checks (see Swagger, "Documents"). They run in the browser first so a
 * mistake is shown next to the field, and so the QR code on the screen is exactly the one that will print.
 */

export type QrKind = "google_review" | "instagram" | "facebook" | "feedback" | "website" | "custom" | "wifi" | "upi";
export type WifiSecurity = "WPA" | "WEP" | "nopass";

/** One QR code of the bill, as the server stores it. */
export interface QrEntry {
  type: QrKind;
  value: string;
  label?: string;
  description?: string;
  password?: string;
  security?: WifiSecurity;
  hidden?: boolean;
  enabled: boolean;
}

export const MAX_QR = 6;
export const LABEL_MAX = 60;
export const DESCRIPTION_MAX = 90;

export interface QrKindInfo {
  id: QrKind;
  name: string;
  /** What the guest does after scanning. */
  blurb: string;
  fieldLabel: string;
  placeholder: string;
  help: string;
  defaultLabel: string;
  defaultDescription: string;
}

/** The kinds a person can add. (A payment QR is managed later, so "upi" is not offered here.) */
export const QR_KINDS: QrKindInfo[] = [
  {
    id: "google_review", name: "Google review", blurb: "Guests land on your Google review box.",
    fieldLabel: "Google review link", placeholder: "https://g.page/r/your-code/review",
    help: "Open your business on Google Maps, tap Share, then copy the review link. It starts with https://.",
    defaultLabel: "Rate us on Google", defaultDescription: "It takes ten seconds",
  },
  {
    id: "instagram", name: "Instagram", blurb: "Guests open your Instagram page.",
    fieldLabel: "Instagram handle or link", placeholder: "@yourcafe",
    help: "Type your handle like @yourcafe, or paste the full link of your profile.",
    defaultLabel: "Follow us on Instagram", defaultDescription: "",
  },
  {
    id: "facebook", name: "Facebook", blurb: "Guests open your Facebook page.",
    fieldLabel: "Facebook page name or link", placeholder: "yourcafe",
    help: "Type the page name like yourcafe, or paste the full link of the page.",
    defaultLabel: "Like us on Facebook", defaultDescription: "",
  },
  {
    id: "feedback", name: "Feedback form", blurb: "Guests fill in your own feedback form.",
    fieldLabel: "Feedback form link", placeholder: "https://forms.gle/your-form",
    help: "Paste the link of a Google Form or any other feedback page. It must start with https://.",
    defaultLabel: "Tell us how we did", defaultDescription: "",
  },
  {
    id: "website", name: "Website", blurb: "Guests open your website.",
    fieldLabel: "Website link", placeholder: "https://www.yourcafe.in",
    help: "Your website address, starting with https://.",
    defaultLabel: "Visit our website", defaultDescription: "",
  },
  {
    id: "wifi", name: "Wi-Fi", blurb: "Guests join your Wi-Fi by scanning.",
    fieldLabel: "Wi-Fi network name", placeholder: "Cafe Guest",
    help: "The name guests see in their Wi-Fi list. Use your guest network: the password is printed (as a code) on every bill.",
    defaultLabel: "Scan to join our Wi-Fi", defaultDescription: "Free for guests",
  },
  {
    id: "custom", name: "Any link", blurb: "Any page you want, like a WhatsApp chat or an offer page.",
    fieldLabel: "Link", placeholder: "https://wa.me/919876543210",
    help: "Any link that starts with https://. For WhatsApp use https://wa.me/ followed by the number with country code.",
    defaultLabel: "Scan me", defaultDescription: "",
  },
];

const UPI_INFO: QrKindInfo = {
  id: "upi", name: "Payment (UPI)", blurb: "Guests pay by UPI.", fieldLabel: "UPI id", placeholder: "shop@okbank",
  help: "Payment codes are managed in a later update.", defaultLabel: "Scan to pay", defaultDescription: "",
};

export function kindInfo(kind: QrKind): QrKindInfo {
  return QR_KINDS.find((k) => k.id === kind) ?? UPI_INFO;
}

const HANDLE_RE = /^@?[A-Za-z0-9._]{1,60}$/;
const encoder = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;
const byteLength = (s: string) => (encoder ? encoder.encode(s).length : s.length);

/** What a Wi-Fi code holds: the standard text every phone camera understands. Returns an error text when it cannot be made. */
export function wifiPayload(e: { value: string; password?: string; security?: WifiSecurity; hidden?: boolean }): { ok: true; payload: string } | { ok: false; error: string } {
  const ssid = e.value.trim();
  const sec = e.security ?? "WPA";
  if (!ssid) return { ok: false, error: "Type the name of the Wi-Fi network." };
  if (byteLength(ssid) > 32) return { ok: false, error: "A Wi-Fi network name can have at most 32 characters." };
  const pw = e.password ?? "";
  if (sec === "WPA" && (pw.length < 8 || pw.length > 63)) return { ok: false, error: "A Wi-Fi password has 8 to 63 characters." };
  if (sec === "WEP" && (pw.length < 5 || pw.length > 26)) return { ok: false, error: "A WEP password has 5 to 26 characters." };
  const q = (x: string) => x.replace(/([\\;,:"])/g, "\\$1");
  return { ok: true, payload: `WIFI:T:${sec};S:${q(ssid)};${sec === "nopass" ? "" : `P:${q(pw)};`}${e.hidden ? "H:true;" : ""};` };
}

export type PayloadResult = { ok: true; payload: string } | { ok: false; error: string };

/** What the QR code of one entry holds, or why it cannot be made yet. Same rules as the server. */
export function qrPayload(e: Pick<QrEntry, "type" | "value" | "password" | "security" | "hidden">): PayloadResult {
  const v = e.value.trim();
  if (e.type === "wifi") return wifiPayload(e);
  if (!v) return { ok: false, error: `Fill in the ${kindInfo(e.type).fieldLabel.toLowerCase()}.` };
  if (e.type === "upi") return { ok: true, payload: v.toLowerCase().startsWith("upi://") ? v : `upi://pay?pa=${encodeURIComponent(v)}&cu=INR` };
  if ((e.type === "instagram" || e.type === "facebook") && !/^https?:\/\//i.test(v)) {
    if (!HANDLE_RE.test(v)) return { ok: false, error: `Type the ${e.type === "instagram" ? "Instagram" : "Facebook"} name like @yourcafe, or paste its link.` };
    return { ok: true, payload: `https://${e.type === "instagram" ? "instagram.com" : "facebook.com"}/${v.replace(/^@/, "")}` };
  }
  if (!/^https:\/\/[^\s]+$/i.test(v) || v.length > 500) {
    return { ok: false, error: /^http:\/\//i.test(v) ? "Use a secure link that starts with https:// (not http://)." : "Paste a link that starts with https:// and has no spaces." };
  }
  return { ok: true, payload: v };
}

export interface EntryProblem { field: "value" | "password" | "label" | "description"; message: string }

/** The first thing wrong with an entry, shown next to the right field. Null when it can be saved. */
export function entryProblem(e: QrEntry): EntryProblem | null {
  if ((e.label ?? "").trim().length > LABEL_MAX) return { field: "label", message: `The text under the code can have at most ${LABEL_MAX} characters.` };
  if ((e.description ?? "").trim().length > DESCRIPTION_MAX) return { field: "description", message: `The second line can have at most ${DESCRIPTION_MAX} characters.` };
  const r = qrPayload(e);
  if (r.ok) return null;
  const pw = e.type === "wifi" && /password/i.test(r.error);
  return { field: pw ? "password" : "value", message: r.error };
}

/** A clean copy ready to send: only the fields that belong to the kind, no empty texts. */
export function cleanEntry(e: QrEntry): QrEntry {
  const out: QrEntry = { type: e.type, value: e.value.trim(), enabled: e.enabled };
  const label = (e.label ?? "").trim();
  const description = (e.description ?? "").trim();
  if (label) out.label = label;
  if (description) out.description = description;
  if (e.type === "wifi") {
    const security = e.security ?? "WPA";
    out.security = security;
    if (security !== "nopass" && e.password) out.password = e.password;
    if (e.hidden) out.hidden = true;
  }
  return out;
}

/** A short line that says what the code points to, for the list. */
export function entrySummary(e: QrEntry): string {
  if (e.type === "wifi") return `Network "${e.value}"${e.security === "nopass" ? ", open" : ""}${e.hidden ? ", hidden" : ""}`;
  const r = qrPayload(e);
  const link = r.ok ? r.payload : e.value;
  return link.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

/** The text printed under the code: the person's own, or the default for the kind. */
export function entryLabel(e: Pick<QrEntry, "type" | "label">): string {
  return (e.label ?? "").trim() || kindInfo(e.type).defaultLabel;
}

export function emptyEntry(kind: QrKind): QrEntry {
  const info = kindInfo(kind);
  return { type: kind, value: "", label: info.defaultLabel, description: info.defaultDescription, security: kind === "wifi" ? "WPA" : undefined, enabled: true };
}

/** A list with one entry moved up (-1) or down (+1). Out-of-range moves return the list as it was. */
export function moveEntry<T>(list: T[], index: number, by: -1 | 1): T[] {
  const to = index + by;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return list;
  const next = list.slice();
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** Entries as the server stores them: nothing extra. Used to tell if the person changed anything. */
export function sameConfig(a: unknown, b: unknown): boolean {
  return stable(a) === stable(b);
}
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

/** True when only the on/off switches differ (what an outlet manager may change). */
export function onlySwitchesChanged(saved: QrEntry[], draft: QrEntry[]): boolean {
  if (saved.length !== draft.length) return false;
  return saved.every((s, i) => sameConfig({ ...s, enabled: true }, { ...draft[i], enabled: true }));
}

/** The switches that differ, in the form the server's quick-switch call takes. */
export function switchesToSend(saved: QrEntry[], draft: QrEntry[]): { index: number; enabled: boolean }[] {
  return draft.flatMap((d, i) => (saved[i] && saved[i].enabled !== d.enabled ? [{ index: i, enabled: d.enabled }] : []));
}

// ---------------------------------------------------------------------------------------------------------------- look

export const DARKNESS_LABEL: Record<number, { name: string; hint: string }> = {
  1: { name: "Lightest", hint: "Faint print, saves ribbon-less heat. Use if the slip looks too bold." },
  2: { name: "Light", hint: "A little lighter than usual." },
  3: { name: "Normal", hint: "Right for most printers." },
  4: { name: "Dark", hint: "Bolder text. Use if the print looks faded." },
  5: { name: "Darkest", hint: "Boldest print. Small text may look thick." },
};

export const SPACING_OPTIONS = [
  { id: "tight", name: "Tight", hint: "Saves paper" },
  { id: "normal", name: "Normal", hint: "Balanced" },
  { id: "relaxed", name: "Relaxed", hint: "Easier to read" },
] as const;

export const DIVIDER_OPTIONS = [
  { id: "dashed", name: "Dashed" },
  { id: "solid", name: "Solid" },
  { id: "dotted", name: "Dotted" },
  { id: "double", name: "Double" },
] as const;

export const LOGO_SIZE_OPTIONS = [
  { id: "small", name: "Small", hint: "About a third of the bill" },
  { id: "medium", name: "Medium", hint: "About half" },
  { id: "large", name: "Large", hint: "Two thirds" },
] as const;

export const LOGO_STYLE_OPTIONS = [
  { id: "crisp", name: "Sharp", hint: "Solid black and white. Best for text and simple marks." },
  { id: "shaded", name: "Shaded", hint: "Keeps greys as fine dots. Best for a photo-like logo." },
] as const;

export const PAPER_OPTIONS = [
  { id: "50mm", name: "50 mm roll" },
  { id: "58mm", name: "58 mm roll" },
  { id: "76mm", name: "76 mm roll" },
  { id: "80mm", name: "80 mm roll" },
  { id: "112mm", name: "112 mm roll" },
  { id: "a5", name: "A5 sheet" },
  { id: "a4", name: "A4 sheet" },
] as const;

export const LANGUAGE_OPTIONS = [
  { id: "en", name: "English" },
  { id: "hi", name: "हिन्दी" },
  { id: "bilingual", name: "Both" },
] as const;

/** What the bill can show, with plain names. The key is the server's field. */
export const SHOW_OPTIONS: { key: string; name: string; hint?: string }[] = [
  { key: "gstin", name: "GST number" },
  { key: "fssai", name: "FSSAI number" },
  { key: "order_no", name: "Order number" },
  { key: "table", name: "Table" },
  { key: "captain", name: "Served by" },
  { key: "customer", name: "Customer name" },
  { key: "hsn", name: "HSN codes", hint: "Needed on GST invoices for some businesses" },
  { key: "item_notes", name: "Notes on items" },
  { key: "tax_summary", name: "Tax summary" },
  { key: "amount_in_words", name: "Total in words" },
  { key: "payments", name: "How it was paid" },
  { key: "savings", name: "You saved" },
];

// ---------------------------------------------------------------------------------------------------------------- logo

export const LOGO_UPLOAD_MAX_BYTES = 1024 * 1024;
export const LOGO_UPLOAD_MIN_SIDE = 32;
const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];

/** Checked before the picture is prepared. The server checks again. */
export function logoPickProblem(file: { type: string; size: number }): string | null {
  if (!LOGO_TYPES.includes(file.type)) return "Pick a PNG, JPEG or WebP picture. Other kinds (like SVG or GIF) cannot be printed.";
  if (file.size > 20 * 1024 * 1024) return "That picture is very large. Pick one under 20 MB.";
  return null;
}

/** The size to draw a picture at so it is at most `max` on its longest side (never made bigger). */
export function fitInside(w: number, h: number, max: number): { w: number; h: number } {
  if (w <= 0 || h <= 0) return { w: 1, h: 1 };
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** Why a picture of this size cannot be a logo, or null. */
export function logoSizeProblem(w: number, h: number): string | null {
  if (Math.min(w, h) < LOGO_UPLOAD_MIN_SIDE) return `That picture is too small (${w} x ${h}). Use one at least ${LOGO_UPLOAD_MIN_SIDE} dots on each side, ideally 400 or more wide.`;
  return null;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Friendly words for the error codes the bill settings calls can answer with. */
export function billErrorText(code: string | undefined, fallback: string): string {
  switch (code) {
    case "VERSION_CONFLICT": return "Somebody else saved these settings while you were editing. Your changes are still here: reload to see theirs, then apply yours again.";
    case "LOGO_NOT_ALLOWED": return "Only the owner can change the logo of the whole business.";
    case "LOGO_TOO_BIG": return "That picture is too big. Use one under 1 MB.";
    case "LOGO_BAD_TYPE": return "That file is not a PNG, JPEG or WebP picture.";
    case "LOGO_BAD_SIZE": return "That picture is too small to print well.";
    case "LOGO_UNREADABLE": return "That picture could not be opened. Try saving it again as a PNG.";
    case "LOGO_EMPTY": return "That picture looks blank. Pick one that has your logo on it.";
    case "NO_LOGO": return "There is no logo to remove.";
    case "NO_QR": return "Save the bill settings once before switching codes.";
    case "PAYLOAD_TOO_LARGE": return "That file is too big. Use a picture under 1 MB.";
    default: return fallback;
  }
}

// ---------------------------------------------------------------------------------------------------------------- header and total lettering
export const NAME_SIZE_OPTIONS = [
  { id: "medium", name: "Medium" }, { id: "large", name: "Large" }, { id: "huge", name: "Huge" },
] as const;
export const TOTAL_SIZE_OPTIONS = [
  { id: "normal", name: "Normal" }, { id: "large", name: "Large" }, { id: "huge", name: "Huge" },
] as const;
export const DETAILS_SIZE_OPTIONS = [
  { id: "small", name: "Small" }, { id: "normal", name: "Normal" },
] as const;
export const ALIGN_OPTIONS = [
  { id: "center", name: "Centre" }, { id: "left", name: "Left" },
] as const;
export const IDS_LAYOUT_OPTIONS = [
  { id: "together", name: "One line", hint: "GSTIN and FSSAI side by side" },
  { id: "separate", name: "Separate lines", hint: "GSTIN on one line, FSSAI on the next" },
] as const;

/** The standard width a printer prints on this paper, from the catalog (null when unknown). */
export function standardWidth(papers: { id: string; printable_mm: number }[], paperId: string): number | null {
  return papers.find((p) => p.id === paperId)?.printable_mm ?? null;
}

/** A typed printable width: empty means "use the standard". Returns the number to send, or an error. */
export function widthProblem(text: string): { value: number | null; error: string | null } {
  const t = text.trim();
  if (!t) return { value: null, error: null };
  const n = Number(t);
  if (!Number.isFinite(n)) return { value: null, error: "Type the width in millimetres, like 72." };
  if (n < 30 || n > 200) return { value: null, error: "The width must be between 30 and 200 mm." };
  return { value: Math.round(n * 10) / 10, error: null };
}
