/**
 * The arithmetic of a bill, in whole paise, with no server. This is a copy of the server's own bill maths (the shared `billing-math` and
 * `money` code the core API and the offline terminals use), so the counter shows the same total the server will charge.
 * If the server's rules change, change this file the same way (its tests are the server's tests).
 */
/**
 * Money. ONE rule everywhere: money is a whole number of PAISE (1 rupee = 100 paise), never a float, never a decimal string.
 * Tax rates are BASIS POINTS (1 bp = 0.01 %, so 5 % = 500 bp, 18 % = 1800 bp). All maths below is integer maths (BigInt inside), so
 * there is no float rounding error, and rounding is always "half up" (0.5 paise rounds to 1) - the way a shop calculates a bill.
 *
 * API fields carry the unit in their name: `price_paise`, `grand_total_paise`, `rate_bp`.
 */

type Paise = number;

export const MAX_PAISE = 9_000_000_000_000_000;      // below Number.MAX_SAFE_INTEGER (9.007e15): about 9e13 rupees, far more than any bill

export function assertPaise(v: unknown, what = 'amount'): asserts v is Paise {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || Math.abs(v) > MAX_PAISE) throw new RangeError(`${what} must be a whole number of paise`);
}

/** Integer division rounded half up (away from zero for negatives, like a receipt: -0.5 -> -1). Both arguments are BigInt-safe. */
function divRound(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= BigInt(0)) throw new RangeError('denominator must be positive');
  const neg = numerator < BigInt(0);
  const n = neg ? -numerator : numerator;
  const q = (BigInt(2) * n + denominator) / (BigInt(2) * denominator);
  return neg ? -q : q;
}

/** amount x bp / 10 000, rounded half up. `percentOf(10_000, 250)` = 250 (2.5 % of Rs 100 = Rs 2.50). */
export function percentOf(amount: Paise, bp: number): Paise {
  assertPaise(amount);
  if (!Number.isInteger(bp) || bp < 0 || bp > 1_000_000) throw new RangeError('rate must be whole basis points between 0 and 1 000 000');
  return Number(divRound(BigInt(amount) * BigInt(bp), BigInt(10000)));
}

/** amount x numerator / denominator, rounded half up (for quantities: price x quantity in thousandths). */
export function scale(amount: Paise, numerator: number, denominator: number): Paise {
  assertPaise(amount);
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator)) throw new RangeError('scale needs whole numbers');
  return Number(divRound(BigInt(amount) * BigInt(numerator), BigInt(denominator)));
}

/** Quantity as whole thousandths: 1.5 -> 1500. Quantities have at most 3 decimals (kg, litres). */
export function quantityMilli(q: number): number {
  const m = Math.round(q * 1000);
  if (!Number.isFinite(q) || q <= 0 || Math.abs(m / 1000 - q) > 1e-9) throw new RangeError('quantity must be positive with at most 3 decimals');
  return m;
}

/** Price x quantity. `lineAmount(28_000, 1.5)` = 42_000. */
export const lineAmount = (unitPrice: Paise, quantity: number): Paise => scale(unitPrice, quantityMilli(quantity), 1000);

export type Gst = {
  /** Value the tax is charged on. */
  taxable: Paise;
  cgst: Paise; sgst: Paise; igst: Paise;
  /** cgst + sgst + igst */
  tax: Paise;
  /** What the customer pays for the line: taxable + tax (and for tax-inclusive prices: the price that was given). */
  total: Paise;
};

/**
 * GST on one line. `amount` is the line value AFTER discount.
 *  - exclusive: tax is added on top.  taxable = amount.
 *  - inclusive: the price already contains the tax. taxable = amount - tax, so total = amount exactly.
 *  - intraState true  -> CGST + SGST (each half of the rate, each rounded on its own: the two halves are always equal when the rate is even)
 *  - intraState false -> IGST
 * Rounding is per component, half up. For an odd total rate (e.g. 0.25 %) the extra paisa goes to SGST.
 */
export function gst(amount: Paise, bp: number, o: { inclusive?: boolean; intraState?: boolean } = {}): Gst {
  assertPaise(amount);
  const intra = o.intraState ?? true;
  const split = (taxable: Paise) => {
    if (!intra) { const igst = percentOf(taxable, bp); return { cgst: 0, sgst: 0, igst }; }
    if (bp % 2 === 0) { const half = percentOf(taxable, bp / 2); return { cgst: half, sgst: half, igst: 0 }; }
    const total = percentOf(taxable, bp);
    const cgst = Math.floor(total / 2);
    return { cgst, sgst: total - cgst, igst: 0 };
  };
  if (!o.inclusive) {
    const s = split(amount);
    const tax = s.cgst + s.sgst + s.igst;
    return { taxable: amount, ...s, tax, total: amount + tax };
  }
  // Inclusive: find the taxable value that, with its tax, comes back to `amount`.
  let taxable = Number(divRound(BigInt(amount) * BigInt(10000), BigInt(10_000 + bp)));
  const s = split(taxable);
  // The rounded pieces can be 1 paisa off the price. The price is what the customer sees, so the difference goes to taxable.
  taxable = amount - (s.cgst + s.sgst + s.igst);
  const tax = s.cgst + s.sgst + s.igst;
  return { taxable, ...s, tax, total: amount };
}

/** Splits `total` over `weights` so the parts add up to exactly `total` (largest remainder; ties go to the earlier part). Used for discounts and split payments. */
export function allocate(total: Paise, weights: number[]): Paise[] {
  assertPaise(total);
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!weights.length || weights.some((w) => !Number.isFinite(w) || w < 0) || sum <= 0) throw new RangeError('weights must be non-negative and not all zero');
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const exact = weights.map((w) => (BigInt(abs) * BigInt(Math.round(w * 1000))));
  const denom = BigInt(Math.round(sum * 1000));
  const parts = exact.map((e) => Number(e / denom));
  let left = abs - parts.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => ({ i, r: e % denom })).sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  for (let k = 0; left > 0; k++, left--) parts[order[k % order.length].i] += 1;
  return parts.map((p) => sign * p);
}

export type RoundOff = 'none' | 'nearest_rupee' | 'up' | 'down';

/** The bill total after rounding to whole rupees, and the round-off line (shown on the bill as its own line, never hidden in an item). */
export function applyRoundOff(total: Paise, mode: RoundOff): { total: Paise; roundOff: Paise } {
  assertPaise(total);
  const r = ((total % 100) + 100) % 100;                    // paise part, 0..99, also for negatives
  const down = total - r;
  const target = mode === 'none' ? total : mode === 'down' ? down : mode === 'up' ? (r === 0 ? total : down + 100) : (r >= 50 ? down + 100 : down);
  return { total: target, roundOff: target - total };
}


export type BillLineIn = { id: string; unit_price_paise: number; quantity: number; tax_rate_bp: number; tax_inclusive: boolean;
  /** `vat`: state VAT on liquor. It is outside GST, so it is shown apart and also charged by businesses that charge no GST. */
  tax_kind?: 'gst' | 'vat';
  /** A split bill: this bill's part of the line, instead of price x quantity. */
  gross_paise?: number };
export type DiscountIn = { type: 'percent'; value_bp: number } | { type: 'amount'; value_paise: number };
export type BillOptions = {
  discount?: DiscountIn;
  complimentary?: boolean;
  service_charge_bp: number;
  charge_gst: boolean;              // false for composition / unregistered businesses: no GST is charged to the guest
  rounding: RoundOff;
  tip_paise?: number;
};
export type BillLineOut = {
  id: string; gross_paise: number; discount_paise: number; taxable_paise: number; tax_paise: number; cgst_paise: number; sgst_paise: number; vat_paise: number;
  service_charge_paise: number; service_charge_tax_paise: number; line_total_paise: number;
};
export type TaxRow = { kind: 'gst' | 'vat'; rate_bp: number; taxable_paise: number; cgst_paise: number; sgst_paise: number; tax_paise: number };
export type BillOut = {
  lines: BillLineOut[];
  subtotal_paise: number; discount_paise: number; taxable_paise: number; tax_paise: number; cgst_paise: number; sgst_paise: number; vat_paise: number;
  service_charge_paise: number; service_charge_tax_paise: number; before_rounding_paise: number; round_off_paise: number;
  grand_total_paise: number; tip_paise: number; payable_paise: number; discount_percent: number; tax_by_rate: TaxRow[];
};


/** What a line's price means once the outlet's tax display is applied: `per_item` keeps what each item says. */
export const effectiveInclusive = (display: 'per_item' | 'inclusive' | 'exclusive', itemInclusive: boolean) =>
  display === 'inclusive' ? true : display === 'exclusive' ? false : itemInclusive;

export function computeBill(lines: BillLineIn[], o: BillOptions): BillOut {
  if (!lines.length) throw new RangeError('The order has nothing to bill');
  const gross = lines.map((l) => l.gross_paise ?? lineAmount(l.unit_price_paise, l.quantity));
  const subtotal = gross.reduce((a, b) => a + b, 0);

  let discount = 0;
  if (o.complimentary) discount = subtotal;
  else if (o.discount?.type === 'percent') discount = percentOf(subtotal, o.discount.value_bp);
  else if (o.discount?.type === 'amount') discount = o.discount.value_paise;
  if (discount > subtotal) throw new RangeError('The discount is more than the bill');
  const shares = discount > 0 && subtotal > 0 ? allocate(discount, gross) : gross.map(() => 0);

  const rows = lines.map((l, i) => {
    const net = gross[i] - shares[i];
    let taxable = net; let cgst = 0; let sgst = 0; let vat = 0;
    const isVat = l.tax_kind === 'vat';
    const taxed = isVat || o.charge_gst;
    if (taxed && net > 0) { const g = gst(net, l.tax_rate_bp, { inclusive: l.tax_inclusive, intraState: !isVat }); taxable = g.taxable; cgst = g.cgst; sgst = g.sgst; vat = g.igst; }
    const tax = cgst + sgst + vat;
    const sc = o.service_charge_bp > 0 && !o.complimentary ? percentOf(taxable, o.service_charge_bp) : 0;
    let scCgst = 0; let scSgst = 0;
    if (o.charge_gst && !isVat && sc > 0) { const g = gst(sc, l.tax_rate_bp, { inclusive: false }); scCgst = g.cgst; scSgst = g.sgst; }
    const line_total_paise = l.tax_inclusive || !taxed ? net : taxable + tax;
    const out: BillLineOut = { id: l.id, gross_paise: gross[i], discount_paise: shares[i], taxable_paise: taxable, tax_paise: tax, cgst_paise: cgst, sgst_paise: sgst, vat_paise: vat,
      service_charge_paise: sc, service_charge_tax_paise: scCgst + scSgst, line_total_paise };
    return { out, scCgst, scSgst, rate: l.tax_rate_bp, kind: isVat ? 'vat' as const : 'gst' as const };
  });

  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + f(r), 0);
  const sc = sum((r) => r.out.service_charge_paise);
  const scTax = sum((r) => r.out.service_charge_tax_paise);
  const before = sum((r) => r.out.line_total_paise) + sc + scTax;
  const { total: rounded } = o.complimentary ? { total: 0 } : applyRoundOff(before, o.rounding);
  const tip = o.complimentary ? 0 : o.tip_paise ?? 0;

  const byRate = new Map<string, TaxRow>();
  for (const r of rows) {
    const cur = byRate.get(`${r.kind}${r.rate}`) ?? { kind: r.kind, rate_bp: r.rate, taxable_paise: 0, cgst_paise: 0, sgst_paise: 0, tax_paise: 0 };
    cur.taxable_paise += r.out.taxable_paise + r.out.service_charge_paise;
    cur.cgst_paise += r.out.cgst_paise + r.scCgst; cur.sgst_paise += r.out.sgst_paise + r.scSgst;
    cur.tax_paise += r.out.tax_paise + r.out.service_charge_tax_paise;
    byRate.set(`${r.kind}${r.rate}`, cur);
  }
  const taxRows = [...byRate.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.rate_bp - b.rate_bp);

  return {
    lines: rows.map((r) => r.out), subtotal_paise: subtotal, discount_paise: discount, taxable_paise: sum((r) => r.out.taxable_paise),
    tax_paise: taxRows.reduce((a, r) => a + r.tax_paise, 0), cgst_paise: taxRows.reduce((a, r) => a + r.cgst_paise, 0), sgst_paise: taxRows.reduce((a, r) => a + r.sgst_paise, 0), vat_paise: sum((r) => r.out.vat_paise),
    service_charge_paise: sc, service_charge_tax_paise: scTax, before_rounding_paise: before, round_off_paise: rounded - before,
    grand_total_paise: rounded, tip_paise: tip, payable_paise: rounded + tip, discount_percent: subtotal ? Number(((discount / subtotal) * 100).toFixed(2)) : 0,
    tax_by_rate: taxRows,
  };
}
