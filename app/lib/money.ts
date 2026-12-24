/** Money is whole paise everywhere in the backend. People type and read rupees. Never use floating point maths on paise. */

/** "280.5" -> 28050. Returns null when the text is not a valid amount (letters, 3 decimals, negative). */
export function rupeesToPaise(text: string): number | null {
  const t = text.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  const [whole, frac = ""] = t.split(".");
  const paise = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  return Number.isSafeInteger(paise) ? paise : null;
}

/** 28050 -> "280.50" (no symbol, for input boxes). */
export function paiseToInput(paise: number | null | undefined): string {
  if (paise === null || paise === undefined || !Number.isFinite(paise)) return "";
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(paise));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** 28050 -> "₹280.50" and 28000 -> "₹280" (for reading). */
export function formatRupees(paise: number | null | undefined): string {
  if (paise === null || paise === undefined || !Number.isFinite(paise)) return "—";
  const s = paiseToInput(paise);
  const trimmed = s.endsWith(".00") ? s.slice(0, -3) : s;
  const [w, f] = trimmed.split(".");
  const neg = w.startsWith("-");
  const digits = neg ? w.slice(1) : w;
  // Indian grouping: last three digits, then groups of two.
  const grouped = digits.length > 3 ? digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + digits.slice(-3) : digits;
  return `${neg ? "-" : ""}₹${grouped}${f ? "." + f : ""}`;
}

/** 500 -> "5%", 1850 -> "18.5%". */
export function formatBp(bp: number | null | undefined): string {
  if (bp === null || bp === undefined) return "—";
  const v = bp / 100;
  return `${Number.isInteger(v) ? v : v.toFixed(2).replace(/0+$/, "")}%`;
}

/** "5" -> 500, "2.5" -> 250. Null when not a valid percentage with at most 2 decimals. */
export function percentToBp(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  const [w, f = ""] = t.split(".");
  return Number(w) * 100 + Number((f + "00").slice(0, 2));
}
