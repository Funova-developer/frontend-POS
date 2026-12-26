import { computeBill, effectiveInclusive, type BillOut, type DiscountIn } from "./billMath.ts";

/** The pure parts of the counter screen: the cart, the bill figures, cash and split checks, quick typing and keyboard shortcuts. */

export interface CartModifier { id: string; name: string; price_paise: number }
export interface CartLine {
  /** Local key of the line on the screen. */
  key: string;
  itemId: string;
  name: string;
  diet: string | null;
  variantId: string | null;
  variantName: string | null;
  /** Price of one, with the size and the add-ons already in it. */
  unitPaise: number;
  taxBp: number;
  taxInclusive: boolean;
  modifiers: CartModifier[];
  qty: number;
  note: string;
  /** The line on the server, once the order has it. */
  serverId?: string;
  /** In the kitchen already: it can no longer be changed here. */
  locked?: boolean;
}

export interface BillSettings {
  tax_display: "per_item" | "inclusive" | "exclusive";
  tax_mode: "regular" | "composition" | "unregistered";
  service_charge_enabled: boolean;
  service_charge_bp: number;
  rounding_mode: "none" | "nearest_rupee" | "up" | "down";
}
export const DEFAULT_BILL_SETTINGS: BillSettings = { tax_display: "per_item", tax_mode: "regular", service_charge_enabled: false, service_charge_bp: 0, rounding_mode: "none" };

export interface DiscountInput { kind: "none" | "percent" | "amount" | "free"; percent?: number; amount_paise?: number; reason?: string }

const same = (a: CartModifier[], b: CartModifier[]) => a.length === b.length && a.every((m, i) => m.id === b[i].id);

/** Adds a line. The same dish with the same size and add-ons, not yet sent and without a note, is one line with more quantity. */
export function addLine(cart: CartLine[], line: CartLine): CartLine[] {
  const i = cart.findIndex((l) => !l.locked && !l.serverId && l.itemId === line.itemId && l.variantId === line.variantId && same(l.modifiers, line.modifiers) && l.note === line.note);
  if (i < 0 || line.note) return [...cart, line];
  return cart.map((l, k) => (k === i ? { ...l, qty: l.qty + line.qty } : l));
}

export const cartQty = (cart: CartLine[]): number => cart.reduce((n, l) => n + l.qty, 0);

/** The bill the server will make for this cart, in paise. Null when the cart is empty or the discount is more than the bill. */
export function billFor(cart: CartLine[], s: BillSettings, d: DiscountInput, serviceCharge: boolean): BillOut | null {
  if (!cart.length) return null;
  let discount: DiscountIn | undefined;
  if (d.kind === "percent" && d.percent) discount = { type: "percent", value_bp: Math.round(d.percent * 100) };
  if (d.kind === "amount" && d.amount_paise) discount = { type: "amount", value_paise: d.amount_paise };
  try {
    return computeBill(
      cart.map((l) => ({ id: l.key, unit_price_paise: l.unitPaise, quantity: l.qty, tax_rate_bp: l.taxBp, tax_inclusive: effectiveInclusive(s.tax_display, l.taxInclusive) })),
      { discount, complimentary: d.kind === "free", service_charge_bp: serviceCharge && s.service_charge_enabled ? s.service_charge_bp : 0, charge_gst: s.tax_mode === "regular", rounding: s.rounding_mode }
    );
  } catch { return null; }
}

/** What the person typed for "cash given", against what is due. Empty means exactly the bill. */
export function cashCheck(duePaise: number, typedPaise: number | null): { given: number; change: number; short: number } {
  const given = typedPaise === null ? duePaise : typedPaise;
  return { given, change: Math.max(0, given - duePaise), short: Math.max(0, duePaise - given) };
}

export type SplitMethod = "cash" | "upi" | "card";
export interface SplitPart { method: SplitMethod; amount_paise: number }
/** How much is still to be paid after the parts, and whether the split can be settled. Cash may be more than the rest (change); UPI and card may not. */
export function splitCheck(duePaise: number, parts: SplitPart[]): { paid: number; left: number; ok: boolean; problem: string | null; change: number } {
  const paid = parts.reduce((n, p) => n + p.amount_paise, 0);
  const left = Math.max(0, duePaise - paid);
  const cash = parts.filter((p) => p.method === "cash").reduce((n, p) => n + p.amount_paise, 0);
  const noncash = paid - cash;
  if (noncash > duePaise) return { paid, left: 0, ok: false, problem: "UPI and card together are more than the bill.", change: 0 };
  const change = Math.max(0, paid - duePaise);
  if (change > cash) return { paid, left: 0, ok: false, problem: "Change can only be given from cash.", change };
  return { paid, left, ok: parts.length > 0 && left === 0, problem: null, change };
}

/** "2 pt" -> quantity 2, word "pt". "pt" -> quantity 1. "2" alone is a quantity with no word. */
export function parseQuick(text: string): { qty: number; term: string } {
  const m = /^\s*(\d{1,3})\s*(?:[x*]\s*|\s+)(.+)$/i.exec(text);
  if (m) return { qty: Math.max(1, Number(m[1])), term: m[2].trim() };
  return { qty: 1, term: text.trim() };
}

export interface Findable { id: string; name: string; short_code: string | null; sku?: string | null }
/** The item a typed word means: an exact quick code first, then a name starting with it, then a name containing it. */
export function findByTerm<T extends Findable>(items: T[], term: string): T | null {
  const t = term.trim().toLowerCase();
  if (!t) return null;
  return items.find((i) => i.short_code?.toLowerCase() === t)
    ?? items.find((i) => i.sku?.toLowerCase() === t)
    ?? items.find((i) => i.name.toLowerCase().startsWith(t))
    ?? items.find((i) => i.name.toLowerCase().includes(t))
    ?? null;
}

// ---- keyboard shortcuts ----------------------------------------------------------------------------------------------------------
export type ShortcutId = "search" | "table" | "customer" | "hold" | "kot" | "discount" | "pay" | "cash" | "upi" | "card" | "split" | "shift" | "reprint" | "clear" | "held";
export const SHORTCUT_LABEL: Record<ShortcutId, string> = {
  search: "Search the menu", table: "Choose table", customer: "Customer", hold: "Hold the bill", kot: "Send to kitchen", discount: "Discount", pay: "Pay",
  cash: "Pay by cash", upi: "Pay by UPI", card: "Pay by card", split: "Split payment", shift: "Shift", reprint: "Reprint last bill", clear: "Clear the bill", held: "Held bills",
};
export const DEFAULT_SHORTCUTS: Record<ShortcutId, string> = {
  search: "F1", table: "F2", customer: "F3", hold: "F5", kot: "F6", discount: "F7", pay: "F8", cash: "Alt+1", upi: "Alt+2", card: "Alt+3", split: "Alt+4",
  shift: "F10", reprint: "F12", clear: "Alt+Delete", held: "F4",
};
export const DEFAULT_IN_BAR: ShortcutId[] = ["table", "hold", "kot", "discount", "cash", "upi", "card", "pay"];

/** A key press written the same way every time: "Ctrl+Alt+Shift+Key". Plain letters and digits alone are not shortcuts (they are typing). */
export function keyName(e: { key: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey?: boolean }): string | null {
  const k = e.key;
  if (["Control", "Alt", "Shift", "Meta", "Dead", "Unidentified"].includes(k)) return null;
  const named = k.length === 1 ? k.toUpperCase() : k;
  const mods = [e.ctrlKey || e.metaKey ? "Ctrl" : "", e.altKey ? "Alt" : "", e.shiftKey && k.length > 1 ? "Shift" : ""].filter(Boolean);
  if (k.length === 1 && mods.length === 0) return null;
  return [...mods, named === " " ? "Space" : named].join("+");
}

/** Gives `id` the key `key`. If another action had that key it loses it, so a key never does two things. */
export function rebind(map: Record<ShortcutId, string>, id: ShortcutId, key: string): Record<ShortcutId, string> {
  const next = { ...map };
  for (const k of Object.keys(next) as ShortcutId[]) if (k !== id && next[k] === key) next[k] = "";
  next[id] = key;
  return next;
}

/** The saved shortcuts, with anything missing or odd replaced by the default. */
export function readShortcuts(raw: unknown): Record<ShortcutId, string> {
  const out = { ...DEFAULT_SHORTCUTS };
  if (raw && typeof raw === "object") for (const k of Object.keys(out) as ShortcutId[]) { const v = (raw as Record<string, unknown>)[k]; if (typeof v === "string" && v.length < 30) out[k] = v; }
  return out;
}
