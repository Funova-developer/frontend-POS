import type { AdjustReason, BaseUnit, LedgerKind, Level, RecipeLine, Unit, WasteReason } from "./api/stockApi";

/** Words and small calculations for the Stock screens. No screen code here, so it can be tested. */

export const BASE_OF: Record<Unit, BaseUnit> = { g: "g", kg: "g", ml: "ml", l: "ml", pcs: "pcs" };
const FACTOR: Record<Unit, number> = { g: 1, kg: 1000, ml: 1, l: 1000, pcs: 1 };
export const UNIT_NAME: Record<Unit, string> = { g: "grams (g)", kg: "kilograms (kg)", ml: "millilitres (ml)", l: "litres (l)", pcs: "pieces" };
export const UNIT_SHORT: Record<Unit, string> = { g: "g", kg: "kg", ml: "ml", l: "l", pcs: "pcs" };

/** Units that can be typed for an item kept in `base` (grams or kilos for a solid, and so on). */
export const unitsFor = (base: BaseUnit): Unit[] => (base === "g" ? ["g", "kg"] : base === "ml" ? ["ml", "l"] : ["pcs"]);

/** 2.5 -> "2.5", 2.0 -> "2", 0.1+0.2 -> "0.3". At most 3 decimals, no trailing zeros. */
export const fmtNum = (n: number | null | undefined): string => {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return String(Math.round((n + Number.EPSILON) * 1000) / 1000);
};
export const fmtQty = (n: number | null | undefined, unit: Unit | BaseUnit): string => `${fmtNum(n)} ${UNIT_SHORT[unit as Unit] ?? unit}`;

/** What a person typed for a quantity ("2.5", "250"). null when it is not a number above zero. */
export const parseQty = (text: string, { allowZero = false }: { allowZero?: boolean } = {}): number | null => {
  const t = text.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,4})?$/.test(t)) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n > 10_000_000) return null;
  return n > 0 || (allowZero && n === 0) ? n : null;
};

export const toUnit = (qty: number, from: Unit, to: Unit): number => (BASE_OF[from] !== BASE_OF[to] ? NaN : (qty * FACTOR[from]) / FACTOR[to]);

/** What one portion of a recipe line costs, from the item's price per display unit. Used for the live preview while editing. */
export const lineCostPaise = (qty: number, unit: Unit, wastagePercent: number, costPerDisplayPaise: number, displayUnit: Unit): number => {
  const inDisplay = toUnit(qty, unit, displayUnit);
  return Number.isFinite(inDisplay) ? Math.round(inDisplay * (1 + wastagePercent / 100) * costPerDisplayPaise) : 0;
};
export const foodCostPercent = (costPaise: number, pricePaise: number): number | null => (costPaise > 0 && pricePaise > 0 ? Math.round((costPaise / pricePaise) * 1000) / 10 : null);
export const marginPaise = (costPaise: number, pricePaise: number) => pricePaise - costPaise;

export const levelText: Record<Level, string> = { ok: "In stock", low: "Running low", out: "Finished", negative: "Below zero" };
export const levelTone = (l: Level): "success" | "warning" | "danger" => (l === "ok" ? "success" : l === "low" ? "warning" : "danger");

export const kindText: Record<LedgerKind, string> = {
  opening: "Opening stock", purchase: "Bought", purchase_void: "Purchase cancelled", sale: "Used in an order", sale_restore: "Order cancelled, put back",
  waste: "Wasted", adjustment: "Corrected", stocktake: "Stock count",
};
export const reasonText: Record<string, string> = {
  spoiled: "Spoiled", expired: "Expired", damaged: "Damaged", cooking_mistake: "Cooking mistake", spilled: "Spilled", staff_meal: "Staff meal", returned: "Sent back",
  cancelled_after_cooking: "Order cancelled after cooking", found: "Found extra", recount: "Recount", received_extra: "Received extra", correction: "Correction", other: "Other",
};
export const WASTE_REASONS: WasteReason[] = ["spoiled", "expired", "spilled", "damaged", "cooking_mistake", "staff_meal", "returned", "other"];
export const ADJUST_REASONS: AdjustReason[] = ["recount", "found", "received_extra", "damaged", "correction", "other"];
export const reasonLabel = (r: string | null) => (r ? reasonText[r] ?? r : "");

/** A change in words: "-0.44 kg" or "+5 kg". */
export const signed = (n: number, unit: Unit): string => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmtNum(Math.abs(n))} ${UNIT_SHORT[unit]}`;

/** One line of the history in plain words. */
export function ledgerText(r: { kind: LedgerKind; reason: string | null; waste_quantity: number; unit: Unit; ref_label: string | null }): string {
  if (r.kind === "waste" && r.reason === "cancelled_after_cooking") return `${r.ref_label ?? "Order"} was cancelled after cooking, so ${fmtNum(r.waste_quantity)} ${UNIT_SHORT[r.unit]} is written off`;
  if (r.kind === "waste") return `Wasted${r.reason ? ` (${reasonLabel(r.reason).toLowerCase()})` : ""}${r.ref_label && r.ref_label !== "Waste" ? ` · ${r.ref_label}` : ""}`;
  if (r.kind === "adjustment" || r.kind === "stocktake") return `${kindText[r.kind]}${r.reason ? ` (${reasonLabel(r.reason).toLowerCase()})` : ""}`;
  const label = r.ref_label && r.ref_label !== kindText[r.kind] && r.kind !== "opening" ? ` · ${r.ref_label}` : "";
  return `${kindText[r.kind]}${label}`;
}

const CODES: Record<string, string> = {
  STOCK_SHORT: "There is not enough stock to make this order.",
  UNIT_MISMATCH: "That unit does not fit this item. Use grams or kg for solids, ml or litres for liquids, pieces for counted things.",
  STOCK_ITEM_EXISTS: "An item with this name or code already exists.",
  STOCK_ITEM_IN_RECIPES: "This item is used in recipes. Take it out of the recipes first.",
  STOCK_ITEM_UNKNOWN: "One of the items does not exist any more or was archived. Pick it again.",
  SUPPLIER_EXISTS: "A supplier with this name already exists.",
  PURCHASE_ALREADY_USED: "Part of this purchase is already used, so it cannot be cancelled. Correct the stock instead.",
  PURCHASE_ALREADY_VOID: "This purchase is already cancelled.",
  COUNT_ALREADY_OPEN: "A stock count is already open. Finish or cancel it first.",
  COUNT_NOT_OPEN: "This count is already finished.",
  COUNT_EMPTY: "Count at least one item first.",
  RECIPE_MISSING: "This dish has no recipe yet, so there is nothing to take off the shelf.",
  PRODUCT_IS_COUNTED: "This menu item is counted as a product. Switch that off in the menu first, then add a recipe.",
};
export const stockErrorText = (code: string | undefined, fallback: string) => (code && CODES[code]) || fallback;

/** Items short for an order, from the details of a STOCK_SHORT answer. */
export function shortText(details: unknown): string {
  if (!Array.isArray(details) || !details.length) return CODES.STOCK_SHORT;
  const list = details.slice(0, 4).map((d: { name?: string; needed?: number; available?: number; unit?: string }) => `${d.name} (needs ${fmtNum(d.needed)}, has ${fmtNum(d.available)} ${d.unit ?? ""})`.replace(" )", ")"));
  return `Not enough stock: ${list.join(", ")}${details.length > 4 ? " and more" : ""}.`;
}

export const lineTotalPaise = (l: Pick<RecipeLine, "cost_paise">[]) => l.reduce((s, x) => s + x.cost_paise, 0);
