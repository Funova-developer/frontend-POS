import { formatRupees } from "./money.ts";

/**
 * Turns the JSON of a report into words and cells. The many report endpoints of the server have different shapes,
 * so the screens describe them by their field names: `*_paise` is money, `*_bp` is a rate, ids are never shown.
 */
const HIDDEN = /^(id|key|hash|prev_hash|checksum|tenant_id|timezone|cutoff|group_by|basis)$|_ids?$/;
export const isHidden = (key: string) => HIDDEN.test(key);

const WORDS: Record<string, string> = { gst: "GST", vat: "VAT", upi: "UPI", qr: "QR", hsn: "HSN", sac: "SAC", pnl: "Profit and loss", cgst: "CGST", sgst: "SGST", igst: "IGST", b2b: "Business (B2B)", gstin: "GSTIN", z: "Z report", pos: "POS" };

export function label(key: string): string {
  // "food_cost_paise" and "food_cost_percent" must not get the same name. "closed_by_name" is just "Closed by".
  const words = key.replace(/_(paise|bp|percent)$/, "").replace(/_by_name$/, "_by").split("_").map((w) => WORDS[w] ?? w);
  const text = words.join(" ") + (key.endsWith("_percent") ? " %" : "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const CODE_KEYS = /(^|_)(method|kind|state|status|type|source|channel|what|severity|reason_code|confirmed_by|scope|class|purpose|delivery|template|with|report)$/;
const LANGUAGES: Record<string, string> = { en: "English", hi: "Hindi" };
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export const humanCode = (v: string) => (/^[a-z0-9]+(_[a-z0-9]+)*$/.test(v) ? label(v) : v);

export function cell(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    if (key.endsWith("_paise")) return formatRupees(value);
    if (key.endsWith("_bp")) return `${value / 100}%`;
    if (key.endsWith("_percent")) return `${value}%`;
    return value.toLocaleString("en-IN");
  }
  const text = String(value);
  if (key === "language") return LANGUAGES[text] ?? text;
  if (ISO_TIME.test(text)) return new Date(text).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  if (ISO_DAY.test(text)) return new Date(`${text}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  return CODE_KEYS.test(key) || key === "label" || key === "key" ? humanCode(text) : text;
}

export type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const flat = (v: unknown) => v === null || typeof v !== "object";

/** False for a section with nothing to show, such as `{ previous_day: null }`. */
export const hasSomething = (v: unknown): boolean => (Array.isArray(v) ? v.length > 0 : isRow(v) ? Object.entries(v).some(([k, x]) => !isHidden(k) && hasSomething(x)) : v !== null && v !== undefined);

export interface Parts {
  stats: [string, unknown][];
  tables: [string, Row[]][];
  lists: [string, unknown[]][];
  groups: [string, Row][];
}

/** The server marks money on the parent: `net_sales_paise: { now, before, change, change_percent }`. */
export function inheritMoney(key: string, value: Row): Row {
  if (!key.endsWith("_paise")) return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [typeof v === "number" && !/_(paise|percent|bp)$/.test(k) ? `${k}_paise` : k, v]));
}

/** Splits an object into number tiles, tables, plain lists and sections, leaving out what nobody needs to see. */
export function parts(data: Row, skip: string[] = []): Parts {
  const out: Parts = { stats: [], tables: [], lists: [], groups: [] };
  for (const [k, v] of Object.entries(data)) {
    // "Includes late data: No" is noise; it matters only when it is true.
    if (isHidden(k) || skip.includes(k) || (k === "includes_late_data" && !v)) continue;
    if (Array.isArray(v)) {
      if (v.length === 0) continue;
      if (v.every(isRow)) out.tables.push([k, v as Row[]]);
      else out.lists.push([k, v]);
    } else if (isRow(v)) { if (hasSomething(v)) out.groups.push([k, inheritMoney(k, v)]); }
    else if (v !== null) out.stats.push([k, v]);
  }
  return out;
}

const FIRST = ["business_date", "day", "name", "label", "register_name", "outlet", "method", "kind", "type", "bill_number", "source"];

/** The columns of a table: every visible field that holds one value, in the order the server sent them. */
export function columns(rows: Row[]): string[] {
  const seen: string[] = [];
  for (const r of rows) for (const [k, v] of Object.entries(r)) if (!isHidden(k) && flat(v) && !seen.includes(k)) seen.push(k);
  // Saved reports come back with their fields shuffled, so what names a row goes first. A column that is empty in every row says nothing.
  const rank = (k: string) => { const i = FIRST.indexOf(k); return i === -1 ? FIRST.length : i; };
  return seen.filter((k) => rows.some((r) => r[k] !== null && r[k] !== undefined && r[k] !== "")).sort((a, b) => rank(a) - rank(b));
}

export const isNumberKey = (rows: Row[], key: string) => rows.some((r) => typeof r[key] === "number");

export const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const daysAgoIso = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
