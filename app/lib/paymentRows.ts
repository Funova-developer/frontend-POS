import { splitEvenly } from "./splitMath.ts";
import type { PaymentMethod } from "./api/posTypes";

/** One line of "who pays how much, how". Amounts are typed in rupees, kept as text while the cashier types. */
export interface PayRow {
  key: string;
  method: PaymentMethod;
  amount: string;
  reference: string;
}

let counter = 0;
export const newRow = (method: PaymentMethod, paise: number): PayRow => ({
  key: `r${++counter}`,
  method,
  amount: paise > 0 ? (paise / 100).toFixed(2) : "",
  reference: "",
});

/** Rupee text to whole paise. null when it is not a clean amount. */
export function toPaise(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

/** Rows for "N people pay equally". The odd paise go to the first shares. */
export function equalRows(duePaise: number, ways: number, method: PaymentMethod = "cash"): PayRow[] {
  return splitEvenly(duePaise, ways).map((p) => newRow(method, p));
}

export interface PayCheck {
  /** Sum of the rows that are typed correctly. */
  enteredPaise: number;
  /** Still to be paid. Never below zero. */
  remainingPaise: number;
  /** Cash handed back. Only cash may be more than the bill. */
  changePaise: number;
  /** Why the rows cannot be sent yet. null when they can. */
  problem: string | null;
  /** True when the rows cover the whole bill. */
  covers: boolean;
}

export function checkRows(rows: PayRow[], duePaise: number): PayCheck {
  let entered = 0;
  let cash = 0;
  let problem: string | null = null;
  for (const r of rows) {
    const p = toPaise(r.amount);
    if (p === null || p <= 0) { problem ??= "Type each amount like 250 or 250.50."; continue; }
    entered += p;
    if (r.method === "cash") cash += p;
  }
  const remaining = Math.max(0, duePaise - entered);
  const excess = Math.max(0, entered - duePaise);
  if (!problem && rows.length === 0) problem = "Add at least one payment.";
  if (!problem && excess > 0 && excess > cash) problem = "Only cash can be more than the bill. Lower the UPI or card amount.";
  return { enteredPaise: entered, remainingPaise: remaining, changePaise: problem ? 0 : excess, problem, covers: !problem && entered >= duePaise };
}

/** What the server takes: one payment per row. */
export function toPayments(rows: PayRow[], newId: () => string) {
  return rows.map((r) => ({
    id: newId(),
    method: r.method,
    amount_paise: toPaise(r.amount) ?? 0,
    reference: r.reference.trim() || undefined,
  }));
}
