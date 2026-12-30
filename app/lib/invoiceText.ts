import type { ChipTone } from "../components/ui/StatusChip";
import type { DocType, Finding, Invoice, InvoiceRow, InvoiceStatus, LineBody, PayMethod } from "./api/invoicingApi";
import { GST_STATES } from "./gstStates.ts";
import { rupeesToPaise } from "./money.ts";

/** Plain words and checks for GST invoices. Nothing here talks to the server. */

export const STATUS_LOOK: Record<InvoiceStatus, { label: string; tone: ChipTone }> = {
  draft: { label: "Draft", tone: "neutral" }, issued: { label: "Issued", tone: "info" }, paid: { label: "Paid", tone: "success" }, cancelled: { label: "Cancelled", tone: "danger" },
};
/** An issued invoice that is late is shown as Overdue, a credit note says so. */
export function rowLook(r: Pick<InvoiceRow, "status" | "is_overdue" | "doc_type">): { label: string; tone: ChipTone } {
  if (r.status === "issued" && r.is_overdue) return { label: "Overdue", tone: "danger" };
  if (r.doc_type === "credit_note" && r.status === "issued") return { label: "Credit note", tone: "info" };
  return STATUS_LOOK[r.status];
}
export const DOC_LABEL: Record<DocType, string> = { invoice: "Tax invoice", credit_note: "Credit note" };
export const METHOD_LABEL: Record<PayMethod, string> = { cash: "Cash", card: "Card", upi: "UPI", bank_transfer: "Bank transfer", cheque: "Cheque", other: "Other" };
export const ROUNDING_LABEL = { none: "No rounding", nearest_rupee: "To the nearest rupee", up: "Round up", down: "Round down" } as const;

/** GST rates that exist in the law, in basis points (1800 = 18%). */
export const GST_RATES = [0, 25, 100, 300, 500, 1200, 1800, 2800, 4000] as const;
export const rateText = (bp: number) => `${bp / 100}%`;

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/** The 15th character of a GSTIN, worked out from the first 14 (same rule the server uses). */
export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) { const p = ALPHABET.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2); sum += Math.floor(p / 36) + (p % 36); }
  return ALPHABET[(36 - (sum % 36)) % 36];
}
/** Returns a sentence when the GSTIN is wrong, or null when it looks right. Only the GST portal can say it really exists. */
export function gstinProblem(raw: string): string | null {
  const g = raw.trim().toUpperCase();
  if (g.length !== 15) return "A GSTIN has 15 characters.";
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return "This is not the shape of a GSTIN.";
  if (!GST_STATES.some((s) => s.code === g.slice(0, 2))) return "The first two digits are not a state.";
  if (gstinCheckChar(g.slice(0, 14)) !== g[14]) return "The last character does not match. One of the others is mistyped.";
  return null;
}
export const panOfGstin = (g: string) => g.trim().toUpperCase().slice(2, 12);
export const stateOfGstin = (g: string) => GST_STATES.find((s) => s.code === g.trim().slice(0, 2))?.name ?? null;
export const panProblem = (p: string) => (/^[A-Z]{5}\d{4}[A-Z]$/.test(p.trim().toUpperCase()) ? null : "A PAN has 5 letters, 4 digits and 1 letter.");
export const hsnProblem = (h: string) => (/^\d{4,8}$/.test(h.trim()) ? null : "HSN / SAC has 4 to 8 digits.");
export const ifscProblem = (i: string) => (/^[A-Z]{4}0[A-Z0-9]{6}$/.test(i.trim().toUpperCase()) ? null : "An IFSC has 4 letters, a 0, then 6 letters or digits.");
export const pinProblem = (p: string) => (/^[1-9]\d{5}$/.test(p.trim()) ? null : "A PIN code has 6 digits.");

/** One line as the person types it (everything is text until it is checked). */
export interface LineDraft { key: string; description: string; hsn_sac: string; unit: string; quantity: string; rate: string; discount: string; gst_bp: number }
export const blankLine = (key: string): LineDraft => ({ key, description: "", hsn_sac: "", unit: "", quantity: "1", rate: "", discount: "", gst_bp: 1800 });
export const lineFromServer = (l: Invoice["lines"][number], key: string): LineDraft => ({
  key, description: l.description, hsn_sac: l.hsn_sac, unit: l.unit ?? "", quantity: String(l.quantity), rate: (l.rate_paise / 100).toFixed(2).replace(/\.00$/, ""),
  discount: l.discount_paise ? (l.discount_paise / 100).toFixed(2).replace(/\.00$/, "") : "", gst_bp: l.gst_bp,
});

export function lineProblems(l: LineDraft): Partial<Record<"description" | "hsn_sac" | "quantity" | "unit" | "rate" | "discount", string>> {
  const p: Partial<Record<"description" | "hsn_sac" | "quantity" | "unit" | "rate" | "discount", string>> = {};
  if (!l.description.trim()) p.description = "Say what is being billed.";
  const h = hsnProblem(l.hsn_sac); if (h) p.hsn_sac = h;
  const q = Number(l.quantity);
  if (!l.quantity.trim() || !Number.isFinite(q) || q <= 0) p.quantity = "Quantity must be more than 0.";
  else if (Math.abs(Math.round(q * 1000) - q * 1000) > 1e-9) p.quantity = "At most 3 decimals.";
  if (/^[\d.,\s]+$/.test(l.unit.trim()) && l.unit.trim()) p.unit = "Unit is a word, like nos, kg or hr.";
  const rate = rupeesToPaise(l.rate); if (rate === null) p.rate = "Type the rate in rupees, like 250 or 250.50.";
  const d = l.discount.trim() ? rupeesToPaise(l.discount) : 0; if (d === null) p.discount = "Type the discount in rupees.";
  if (rate !== null && d !== null && Number.isFinite(q) && q > 0 && d > Math.round(rate * q)) p.discount = "The discount is more than the line.";
  return p;
}
export function lineToBody(l: LineDraft): LineBody {
  return { description: l.description.trim(), hsn_sac: l.hsn_sac.trim(), ...(l.unit.trim() ? { unit: l.unit.trim() } : {}), quantity: Number(l.quantity), rate_paise: rupeesToPaise(l.rate) ?? 0, discount_paise: l.discount.trim() ? rupeesToPaise(l.discount) ?? 0 : 0, gst_bp: l.gst_bp };
}
/** What a line comes to before GST (a plain quantity times rate minus discount, for the screen only; the server does the real tax). */
export function lineBefore(l: LineDraft): number | null {
  const rate = rupeesToPaise(l.rate); const q = Number(l.quantity); const d = l.discount.trim() ? rupeesToPaise(l.discount) : 0;
  if (rate === null || d === null || !Number.isFinite(q) || q <= 0) return null;
  return Math.max(0, Math.round(rate * q) - d);
}

/** The findings of the review before issue, errors first. */
export const sortFindings = (f: Finding[]) => [...f].sort((a, b) => Number(b.level === "error") - Number(a.level === "error"));

export function invoiceErrorText(code: string | undefined, fallback: string): string {
  switch (code) {
    case "VERSION_CONFLICT":
    case "INVOICE_VERSION_CONFLICT": return "Someone else changed this invoice a moment ago. The latest is loaded, please check and try again.";
    case "DUPLICATE_GSTIN": return "This GSTIN is already added.";
    case "NO_REGISTRATION": return "Add a GST registration first (the GSTIN you issue invoices under).";
    case "INVOICE_NOT_DRAFT": return "Only a draft can be changed. An issued invoice is corrected with a credit note or a correction.";
    case "INVOICE_HAS_PAYMENTS": return "Remove the payments first, then cancel.";
    case "INVOICE_HAS_CREDIT_NOTE": return "This invoice has a credit note, so it cannot be cancelled.";
    case "CORRECTION_EXISTS": return "A correction of this invoice is already open as a draft.";
    case "CREDIT_EXCEEDS_INVOICE": return "The credit notes would be more than the invoice.";
    case "NO_RECIPIENT": return "There is no email address or phone number to send to.";
    case "RENDERER_UNAVAILABLE": return "The PDF cannot be made on the server right now. Use Print or try again later.";
    case "REGISTRATION_INACTIVE": return "This GST registration is switched off. Pick another.";
    case "CLIENT_INACTIVE": return "This client is switched off. Pick another.";
    default: return fallback;
  }
}

export const isOpenForPayment = (i: Pick<Invoice, "status" | "doc_type" | "due_paise">) => i.doc_type === "invoice" && i.status === "issued" && i.due_paise > 0;
export const todayIso = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

/**
 * A quick estimate for the screen while typing. The server does the exact tax (per line, like the GST portal),
 * so a rupee of difference is possible and the screen says "estimate".
 */
export function estimate(lines: LineDraft[], o: { inclusive: boolean; intra: boolean }) {
  let taxable = 0; let tax = 0; let total = 0;
  for (const l of lines) {
    const net = lineBefore(l); if (net === null) continue;
    if (o.inclusive) { const t = Math.round((net * 10000) / (10000 + l.gst_bp)); taxable += t; tax += net - t; total += net; }
    else { const t = Math.round((net * l.gst_bp) / 10000); taxable += net; tax += t; total += net + t; }
  }
  return { taxable, tax, total, cgst: o.intra ? Math.floor(tax / 2) : 0, sgst: o.intra ? tax - Math.floor(tax / 2) : 0, igst: o.intra ? 0 : tax };
}

/** Problems of a client or a registration form, by field. Empty object means fine. */
export interface PartyForm { name: string; gstin: string; pan: string; state_code: string; address_line1: string; address_line2: string; city: string; pincode: string; email: string; phone: string }
export const blankParty = (): PartyForm => ({ name: "", gstin: "", pan: "", state_code: "", address_line1: "", address_line2: "", city: "", pincode: "", email: "", phone: "" });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function partyProblems(f: PartyForm, o: { gstinRequired: boolean; addressRequired: boolean }): Partial<Record<keyof PartyForm, string>> {
  const p: Partial<Record<keyof PartyForm, string>> = {};
  if (f.name.trim().length < 2) p.name = "Type at least 2 letters.";
  if (f.gstin.trim()) { const g = gstinProblem(f.gstin); if (g) p.gstin = g; } else if (o.gstinRequired) p.gstin = "Type the 15 character GSTIN.";
  if (f.pan.trim()) { const g = panProblem(f.pan); if (g) p.pan = g; else if (f.gstin.trim() && !p.gstin && panOfGstin(f.gstin) !== f.pan.trim().toUpperCase()) p.pan = "The PAN must match the GSTIN (characters 3 to 12)."; }
  if (o.addressRequired && f.address_line1.trim().length < 2) p.address_line1 = "Type the address.";
  if (f.pincode.trim()) { const g = pinProblem(f.pincode); if (g) p.pincode = g; }
  if (f.email.trim() && !EMAIL.test(f.email.trim())) p.email = "This email does not look right.";
  return p;
}
/** Sends only what was typed; empty boxes are left out so the server keeps its own value. */
export function partyBody(f: PartyForm) {
  const o: Record<string, string> = { name: f.name.trim() };
  const put = (k: string, v: string, up = false) => { const t = v.trim(); if (t) o[k] = up ? t.toUpperCase() : t; };
  put("gstin", f.gstin, true); put("pan", f.pan, true); put("state_code", f.state_code);
  put("address_line1", f.address_line1); put("address_line2", f.address_line2); put("city", f.city); put("pincode", f.pincode); put("email", f.email); put("phone", f.phone);
  return o;
}
/** Does the buyer's state differ from the seller's? Then it is IGST, otherwise CGST + SGST. */
export const isIntra = (sellerState: string | null | undefined, supplyState: string | null | undefined) => !!sellerState && !!supplyState && sellerState === supplyState;

/** A phone number for wa.me: digits only, and a 10 digit Indian number gets 91 in front. Returns null when it cannot be a phone number. */
export function whatsappNumber(raw: string): string | null {
  const d = raw.replace(/\D/g, "").replace(/^0+/, "");
  if (d.length === 10) return `91${d}`;
  return d.length >= 11 && d.length <= 14 ? d : null;
}
export const whatsappLink = (phone: string, text: string): string | null => { const n = whatsappNumber(phone); return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null; };
export const mailtoLink = (to: string, subject: string, body: string) => `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
export const emailLooksRight = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
/** The words put in the email or WhatsApp message before the person adds the PDF. */
export function sendText(i: { invoice_no: string | null; doc_type: DocType; buyer: { name?: string } | null; seller: { trade_name?: string | null; legal_name?: string } | null; due_paise: number; grand_total_paise: number; due_date: string | null }, money: (p: number) => string): { subject: string; body: string } {
  const what = i.doc_type === "credit_note" ? "credit note" : "invoice";
  const from = i.seller?.trade_name || i.seller?.legal_name || "us";
  const subject = `${what === "invoice" ? "Tax invoice" : "Credit note"} ${i.invoice_no ?? ""} from ${from}`.replace(/\s+/g, " ").trim();
  const owed = i.doc_type === "invoice" && i.due_paise > 0 ? ` Amount to pay: ${money(i.due_paise)}${i.due_date ? `, due by ${i.due_date.split("-").reverse().join("/")}` : ""}.` : "";
  return { subject, body: `Hello ${i.buyer?.name ?? ""},\n\nPlease find the ${what} ${i.invoice_no ?? ""} for ${money(i.grand_total_paise)} attached.${owed}\n\nThank you for your business.\n${from}`.replace(/ +/g, " ") };
}
