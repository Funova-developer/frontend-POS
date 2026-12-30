import type { BillType, ExpenseDetail, HistoryRow, PaidFrom } from "./api/expenseApi";
import { cashErrorText } from "./cashText.ts";
import { formatBp, formatRupees } from "./money.ts";

/** Words and small pieces of logic for the expenses screens. Plain English; no codes, no database words. */

export const PAID_FROM_ORDER: PaidFrom[] = ["main", "petty", "drawer", "upi", "card", "bank", "other"];
export const PAID_FROM_TEXT: Record<PaidFrom, { title: string; help: string; cash: boolean }> = {
  main: { title: "Cash from the safe", help: "The safe goes down by this amount, and the cash book shows it.", cash: true },
  petty: { title: "Cash from the petty box", help: "The petty box goes down by this amount.", cash: true },
  drawer: { title: "Cash from a counter's drawer", help: "Taken from the drawer of a counter that has a shift open now.", cash: true },
  upi: { title: "UPI", help: "Paid from the bank by UPI. The cash book is not touched.", cash: false },
  card: { title: "Card", help: "Paid by card. The cash book is not touched.", cash: false },
  bank: { title: "Bank transfer or cheque", help: "Paid from the bank. The cash book is not touched.", cash: false },
  other: { title: "Something else", help: "Paid some other way. The cash book is not touched.", cash: false },
};
export const isCash = (p: PaidFrom): boolean => PAID_FROM_TEXT[p].cash;

export const BILL_TEXT: Record<BillType, { title: string; help: string }> = {
  none: { title: "No bill", help: "Tea, a small shop, a tip. Just write what it was for." },
  non_gst: { title: "Bill without GST", help: "A paper bill that has no GST on it. Add a photo of it." },
  gst: { title: "GST bill", help: "A tax invoice with GST. A photo of the bill is enough. You can add the details now or later." },
};
export const BILL_ORDER: BillType[] = ["none", "non_gst", "gst"];

/** GST rates a shop meets. The last choice lets the person type the tax from the bill. */
export const GST_RATES = [0, 5, 12, 18, 28] as const;

export interface Split { taxable_paise: number; cgst_paise: number; sgst_paise: number; igst_paise: number }
/** The tax inside a bill amount (the amount includes the tax). Same working as the server, so what the form shows is what is saved. */
export function gstSplit(amountPaise: number, rateBp: number, interstate: boolean): Split {
  const taxable = Math.round((amountPaise * 10000) / (10000 + rateBp));
  const tax = amountPaise - taxable;
  if (interstate) return { taxable_paise: taxable, cgst_paise: 0, sgst_paise: 0, igst_paise: tax };
  const c = Math.floor(tax / 2);
  return { taxable_paise: taxable, cgst_paise: c, sgst_paise: tax - c, igst_paise: 0 };
}
export const splitTotal = (s: Split): number => s.taxable_paise + s.cgst_paise + s.sgst_paise + s.igst_paise;

/** "29ABCDE1234F1Z5": 15 letters and digits. The server checks the check letter; this only stops obvious typing mistakes early. */
export const looksLikeGstin = (g: string): boolean => /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(g.trim().toUpperCase());

// ------------------------------------------------------------------------------------------------------------------ periods
export type Period = "today" | "yesterday" | "week" | "month" | "last_month" | "quarter" | "year" | "all" | "custom";
export const PERIOD_TEXT: Record<Period, string> = { today: "Today", yesterday: "Yesterday", week: "Last 7 days", month: "This month", last_month: "Last month", quarter: "This quarter", year: "This year", all: "All time", custom: "Pick dates" };
export const PERIOD_ORDER: Period[] = ["today", "yesterday", "week", "month", "last_month", "quarter", "year", "all", "custom"];

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** The first and last day (YYYY-MM-DD) of a period, counted from `today` (also YYYY-MM-DD). Empty strings mean "no limit". */
export function rangeFor(period: Period, today: string): { from: string; to: string } {
  const [y, m, d] = today.split("-").map(Number);
  const base = new Date(y, m - 1, d);
  if (period === "today") return { from: today, to: today };
  if (period === "yesterday") { const t = new Date(y, m - 1, d - 1); return { from: ymd(t), to: ymd(t) }; }
  if (period === "week") return { from: ymd(new Date(y, m - 1, d - 6)), to: today };
  if (period === "month") return { from: ymd(new Date(base.getFullYear(), base.getMonth(), 1)), to: today };
  if (period === "last_month") return { from: ymd(new Date(y, m - 2, 1)), to: ymd(new Date(y, m - 1, 0)) };
  if (period === "quarter") return { from: ymd(new Date(y, Math.floor((m - 1) / 3) * 3, 1)), to: today };
  if (period === "year") return { from: ymd(new Date(y, 0, 1)), to: today };
  return { from: "", to: "" };
}

export function dayLabel(date: string | null | undefined): string {
  if (!date) return "-";
  const d = new Date(`${date}T00:00:00`);
  return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
export function shortDay(date: string | null | undefined): string {
  if (!date) return "-";
  const d = new Date(`${date}T00:00:00`);
  return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

// ------------------------------------------------------------------------------------------------------------------ errors
const ERROR_TEXT: Record<string, string> = {
  CATEGORY_SCOPE: "You cannot do that with this category. A category of the whole business is changed by the owner or a general manager.",
  CATEGORY_EXISTS: "There is already a category with this name.",
  CATEGORY_NOT_FOUND: "That category is not available at this outlet. Choose another one.",
  CATEGORY_OFF: "That category is switched off. Choose another one.",
  EXPENSE_PAST_DAY: "This expense is from an earlier day. Only the owner can change it.",
  EXPENSE_CHANGED: "Somebody changed this expense a moment ago. Close this window, open it again and redo your change.",
  EXPENSE_VOIDED: "This expense was cancelled, so it cannot be changed.",
  EXPENSE_NO_CHANGE: "You have not changed anything.",
  EXPENSE_DATE_CASH: "A cash expense is always dated today.",
  EXPENSE_DATE_FIXED: "The date of an expense cannot be moved. Cancel it and write a new one.",
  EXPENSE_SHIFT_CLOSED: "That counter's shift is closed, so its drawer cannot pay. Choose the safe, or ask a manager to open the shift again.",
  EXPENSE_NO_BILL_FILES: "An expense with no bill takes no photos. Choose GST bill or Bill without GST first.",
  BILL_HAS_FILES: "This expense already has bill photos, so it cannot become \"No bill\".",
  DRAWER_SHIFT_REQUIRED: "Choose the counter whose drawer paid. It needs a shift that is open now.",
  GSTIN_INVALID: "The seller's GSTIN is not right. Check it against the bill.",
  GST_SPLIT_MISMATCH: "The value before tax and the tax do not add up to the amount of the bill.",
  FILE_TOO_BIG: "That file is too big. Take the photo again at a lower quality, or send a smaller file.",
  FILE_TYPE: "Only photos (JPEG, PNG, WebP) and PDF files can be added.",
  TOO_MANY_FILES: "An expense can have 6 bill files at most.",
  DAY_CLOSED: "Today's cash is closed. Only the owner can open the day again. You can still record a UPI, card or bank payment.",
};
/** A message a person can act on, from an error the server sent. */
export function expenseErrorText(code: string | undefined, fallback: string, details?: unknown): string {
  return (code && ERROR_TEXT[code]) || cashErrorText(code, fallback, details);
}

// ------------------------------------------------------------------------------------------------------------------ history
const FIELD_NAME: Record<string, string> = {
  category_id: "Category", amount_paise: "Amount", description: "What it was for", paid_to: "Paid to", paid_from: "Paid from", shift_id: "Counter drawer", reference: "Reference", bill_type: "Bill",
  bill_number: "Bill number", bill_date: "Bill date", vendor_gstin: "Seller's GSTIN", gst_rate_bp: "GST rate", taxable_paise: "Value before tax", cgst_paise: "CGST", sgst_paise: "SGST", igst_paise: "IGST",
  itc_claim: "Input tax credit note", expense_date: "Date",
};
const MONEY_FIELDS = new Set(["amount_paise", "taxable_paise", "cgst_paise", "sgst_paise", "igst_paise"]);

function valueText(field: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "empty";
  if (MONEY_FIELDS.has(field)) return formatRupees(Number(v));
  if (field === "paid_from") return PAID_FROM_TEXT[v as PaidFrom]?.title ?? String(v);
  if (field === "bill_type") return BILL_TEXT[v as BillType]?.title ?? String(v);
  if (field === "gst_rate_bp") return formatBp(Number(v));
  if (field === "itc_claim") return v ? "Yes" : "No";
  return String(v);
}

/** One readable line per field that changed in a correction, e.g. "Amount: ₹400 → ₹450". The category is only named as changed (the history keeps its id, not its name). */
export function changeLines(changes: Record<string, [unknown, unknown]>): string[] {
  const out: string[] = [];
  for (const [field, pair] of Object.entries(changes ?? {})) {
    if (!Array.isArray(pair)) continue;
    const name = FIELD_NAME[field] ?? field.replace(/_/g, " ");
    if (field === "category_id" || field === "shift_id") out.push(`${name} was changed`);
    else if (field === "file") {
      const bytes = /(\d+) bytes/.exec(String(pair[1] ?? ""))?.[1];
      const kb = bytes ? Math.max(1, Math.round(Number(bytes) / 1024)) : null;
      out.push(`A bill ${/pdf/i.test(String(pair[1])) ? "PDF" : "photo"} was added${kb ? ` (${kb} KB)` : ""}`);
    }
    else out.push(`${name}: ${valueText(field, pair[0])} → ${valueText(field, pair[1])}`);
  }
  return out;
}

export const ACTION_TEXT: Record<HistoryRow["action"], string> = { created: "Written", edited: "Corrected", voided: "Cancelled", file_added: "Bill added" };

/** The lines a screen needs to show the tax of an expense, or null when it has none. */
export function taxLines(e: Pick<ExpenseDetail, "bill_type" | "taxable_paise" | "cgst_paise" | "sgst_paise" | "igst_paise" | "gst_rate_bp">): Array<[string, string]> | null {
  if (e.bill_type !== "gst" || e.taxable_paise === null) return null;
  const rows: Array<[string, string]> = [["Value before tax", formatRupees(e.taxable_paise)]];
  if ((e.igst_paise ?? 0) > 0) rows.push(["IGST", formatRupees(e.igst_paise)]);
  else { rows.push(["CGST", formatRupees(e.cgst_paise)]); rows.push(["SGST", formatRupees(e.sgst_paise)]); }
  if (e.gst_rate_bp !== null) rows.push(["GST rate", formatBp(e.gst_rate_bp)]);
  return rows;
}

// ------------------------------------------------------------------------------------------------------------------ files
export const MAX_FILES = 6;
export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
export const isAllowedType = (t: string): boolean => ["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(t);
export const isPdf = (t: string): boolean => t === "application/pdf";
export function sizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
/** The size a big camera picture is scaled down to: the longest side becomes `max`, never bigger than the original. */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const longest = Math.max(w, h);
  if (longest <= max) return { w, h };
  const k = max / longest;
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

// ------------------------------------------------------------------------------------------------------------------ the form
export interface FormState {
  category_id: string; amountPaise: number | null; description: string; paid_to: string; paid_from: PaidFrom; shift_id: string; reference: string; bill_type: BillType;
  bill_number: string; bill_date: string; vendor_gstin: string; rateMode: "rate" | "own"; rateBp: number | null; interstate: boolean;
  taxable: number | null; cgst: number | null; sgst: number | null; igst: number | null; today: string;
}
export type Problems = Partial<Record<"category_id" | "amount" | "description" | "paid_to" | "shift_id" | "bill_number" | "bill_date" | "vendor_gstin" | "rate" | "split", string>>;

/** What is missing or wrong, per field, in words the person understands. An empty object means the form can be sent. */
export function problemsOf(f: FormState): Problems {
  const p: Problems = {};
  if (!f.category_id) p.category_id = "Choose a category.";
  if (f.amountPaise === null || f.amountPaise <= 0) p.amount = "Write how much was paid.";
  if (f.description.trim().length < 3) p.description = "Write what it was for, at least 3 letters.";
  if (f.paid_from === "drawer" && !f.shift_id) p.shift_id = "Choose the counter whose drawer paid.";
  if (f.bill_type === "gst") {
    // seller, number, date and tax are all optional: the photo of the bill is enough, the rest can be added later
    if (f.bill_date && f.bill_date > f.today) p.bill_date = "The bill cannot be dated in the future.";
    if (f.vendor_gstin.trim() && !looksLikeGstin(f.vendor_gstin)) p.vendor_gstin = "A GSTIN has 15 letters and digits, like 29ABCDE1234F1Z5.";
    const typed = f.taxable !== null || f.cgst !== null || f.sgst !== null || f.igst !== null;
    if (f.rateMode === "own" && typed && f.amountPaise) {
      const total = (f.taxable ?? 0) + (f.cgst ?? 0) + (f.sgst ?? 0) + (f.igst ?? 0);
      if (f.taxable === null) p.split = "Write the value before tax.";
      else if (total !== f.amountPaise) p.split = `The value and the tax add up to ${formatRupees(total)}, but the bill is ${formatRupees(f.amountPaise)}.`;
      else if ((f.igst ?? 0) > 0 && ((f.cgst ?? 0) > 0 || (f.sgst ?? 0) > 0)) p.split = "A bill has either CGST and SGST, or IGST. Not both.";
    }
  }
  return p;
}
