"use client";

import type { Row } from "../../lib/autoView";
import AutoView, { DataTable, Stats } from "../data/AutoView";

// Listed here because a saved Z report comes back with its fields shuffled.
const MORE_TOTALS = ["gross_sales_paise", "service_charge_paise", "round_off_paise", "first_bill_number", "last_bill_number", "complimentary_count", "void_count", "refund_count", "cancelled_bill_count", "cancelled_bill_total_paise", "advances_paise"];
const CASH = ["opening_cash_paise", "paid_in_paise", "paid_out_paise", "drops_paise", "expenses_paise", "expected_cash_paise", "counted_cash_paise", "variance_paise"];

/** The numbers of one business day, or of one shift: the X and Z report. */
export default function DayReport({ report, extras }: { report: Row; extras?: Row | null }) {
  const totals = (report.totals ?? {}) as Row;
  const cash = (report.cash ?? {}) as Row;
  const tenders = ((report.tenders ?? []) as Row[]).filter((t) => Number(t.taken_paise) || Number(t.refunded_paise) || Number(t.voided_paise));
  const tax = (report.tax_by_rate ?? []) as Row[];
  const shifts = (report.shifts ?? []) as Row[];
  const part = (title: string, body: React.ReactNode) => <section><h3 className="fw-semibold mb-2" style={{ fontSize: "0.95rem" }}>{title}</h3>{body}</section>;
  return (
    <div className="d-flex flex-column gap-4">
      <Stats items={["net_sales_paise", "bill_count", "sales_total_paise", "tax_paise", "discount_paise", "void_total_paise", "refund_total_paise", "tips_paise"].map((k) => [k, totals[k]])} />
      {part("All totals", <Stats items={MORE_TOTALS.map((k) => [k, totals[k]])} />)}
      {part("Money received", tenders.length ? <DataTable rows={tenders} only={["method", "count", "taken_paise", "refunded_paise", "voided_paise", "net_paise"]} /> : <p className="text-secondary mb-0">No payment yet.</p>)}
      {tax.length > 0 && part("Tax by rate", <DataTable rows={tax} />)}
      {part("Cash in the drawers", <Stats items={CASH.map((k) => [k, cash[k] ?? "-"])} />)}
      {shifts.length > 0 && part("Shifts", <DataTable rows={shifts} only={["register_name", "opened_at", "closed_at", "closed_by_name", "expected_cash_paise", "counted_cash_paise", "variance_paise", "note"]} />)}
      {extras && part("More about the day", <AutoView data={extras} />)}
    </div>
  );
}
