import { rupeesToPaise } from "./money.ts";

export interface SettlementRow { gateway_payment_id: string; amount_paise: number; fee_paise: number; tax_paise: number; settled_on: string }

const cellsOf = (line: string) => (line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"').trim());

/** Reads a payout CSV: payment id, amount, fee, tax, settled on. Amounts are in rupees. A header line is skipped. */
export function parseSettlement(text: string): SettlementRow[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  const rows: SettlementRow[] = [];
  lines.forEach((line, i) => {
    const [id, amount, fee, tax, day] = cellsOf(line);
    const money = rupeesToPaise(amount ?? "");
    if (i === 0 && money === null) return;
    const feeP = fee ? rupeesToPaise(fee) : 0, taxP = tax ? rupeesToPaise(tax) : 0;
    if (!id || money === null || feeP === null || taxP === null || !/^\d{4}-\d{2}-\d{2}$/.test(day ?? "")) throw new Error(`Line ${i + 1} of the file is not understood.`);
    rows.push({ gateway_payment_id: id, amount_paise: money, fee_paise: feeP, tax_paise: taxP, settled_on: day });
  });
  if (!rows.length) throw new Error("The file has no payment in it.");
  return rows;
}

export interface PayoutLine { external_order_id: string; gross_paise: number; commission_paise: number; commission_gst_paise: number; tcs_paise: number; tds_paise: number; other_paise: number; net_paise: number }

/** Reads the payout CSV of a delivery app: order number, value, commission, GST on it, TCS, TDS, other, received. In rupees. */
export function parsePayout(text: string): PayoutLine[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  const rows: PayoutLine[] = [];
  lines.forEach((line, i) => {
    const [id, ...amounts] = cellsOf(line);
    const money = Array.from({ length: 7 }, (_, k) => { const t = amounts[k] ?? ""; const neg = t.startsWith("-"); const v = t === "" && k > 0 && k < 6 ? 0 : rupeesToPaise(neg ? t.slice(1) : t); return v === null ? null : neg ? -v : v; });
    if (i === 0 && money[0] === null) return;
    if (!id || money.some((v) => v === null)) throw new Error(`Line ${i + 1} of the file is not understood.`);
    const [gross_paise, commission_paise, commission_gst_paise, tcs_paise, tds_paise, other_paise, net_paise] = money as number[];
    rows.push({ external_order_id: id, gross_paise, commission_paise, commission_gst_paise, tcs_paise, tds_paise, other_paise, net_paise });
  });
  if (!rows.length) throw new Error("The file has no order in it.");
  return rows;
}
