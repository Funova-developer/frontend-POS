"use client";

import { useCallback, useEffect, useState } from "react";
import { FaFileInvoice, FaPercentage, FaReceipt } from "react-icons/fa";
import type { ExpenseApi, Summary } from "../../lib/api/expenseApi";
import { shortDay } from "../../lib/expenseText";
import { formatRupees } from "../../lib/money";
import { Money, Stat } from "../cash/shared";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { BarList, errText, PeriodBar, usePeriod } from "./shared";

const Card = ({ title, children, hint }: { title: string; children: React.ReactNode; hint?: string }) => (
  <section className="pos-surface-muted rounded-3 p-3 h-100"><h3 className="fw-semibold mb-1" style={{ fontSize: "0.95rem" }}>{title}</h3>{hint && <p className="text-secondary" style={{ fontSize: "0.78rem" }}>{hint}</p>}<div className={hint ? "" : "mt-2"}>{children}</div></section>
);

/** Where the money went in a period: by category, by way of paying, by bill, day by day, and the tax found in the bills. */
export default function SummaryTab({ api, refreshKey }: { api: ExpenseApi; refreshKey: number }) {
  const per = usePeriod("month");
  const { range } = per;
  const [s, setS] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setS(await api.summary({ from: range.from || undefined, to: range.to || undefined })); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, range.from, range.to]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  if (error && !s) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!s) return <LoadingState label="Adding it up..." />;
  const gst = s.gst; const gstTotal = gst.cgst_paise + gst.sgst_paise + gst.igst_paise;
  const days = s.by_day; const maxDay = Math.max(1, ...days.map((d) => d.amount_paise));
  const avg = days.length ? Math.round(s.total_paise / days.length) : 0;

  return (
    <div className="d-flex flex-column gap-3">
      <PeriodBar state={per} />
      {s.count === 0 ? <EmptyState title="Nothing was spent in this period" description="Choose another period, or write down an expense first." /> : (
        <>
          <div className="row g-3">
            <div className="col-6 col-lg-3"><Stat icon={<FaReceipt />} label="Spent" value={<Money paise={s.total_paise} />} hint={`${s.count} expense${s.count === 1 ? "" : "s"}`} /></div>
            <div className="col-6 col-lg-3"><Stat icon={<FaReceipt />} label="On an average day" value={<Money paise={avg} />} hint={`over ${days.length} day${days.length === 1 ? "" : "s"} with expenses`} /></div>
            <div className="col-6 col-lg-3"><Stat icon={<FaFileInvoice />} label="GST in the bills" value={<Money paise={gstTotal} />} hint="You may be able to claim it back. Ask your accountant." /></div>
            <div className="col-6 col-lg-3"><Stat icon={<FaPercentage />} label="Without a bill" value={<Money paise={s.no_bill.amount_paise} />} hint={`${s.no_bill.count} expense${s.no_bill.count === 1 ? "" : "s"} · ${s.total_paise ? Math.round((s.no_bill.amount_paise / s.total_paise) * 100) : 0}% of the total`} tone={s.total_paise && s.no_bill.amount_paise * 4 > s.total_paise ? "warning" : undefined} /></div>
          </div>
          <div className="row g-3">
            <div className="col-12 col-lg-7"><Card title="Where the money went" hint="By category, biggest first.">
              <BarList rows={s.by_category.slice(0, 12).map((c) => ({ key: c.category, label: c.category, paise: c.amount_paise, count: c.count }))} />
              {s.by_category.length > 12 && <p className="text-secondary mt-2 mb-0" style={{ fontSize: "0.78rem" }}>and {s.by_category.length - 12} smaller categories.</p>}
            </Card></div>
            <div className="col-12 col-lg-5 d-flex flex-column gap-3">
              <Card title="How it was paid"><BarList rows={s.by_paid_from.map((p) => ({ key: p.paid_from, label: p.label, paise: p.amount_paise, count: p.count }))} /></Card>
              <Card title="The bills"><BarList rows={s.by_bill_type.map((b) => ({ key: b.bill_type, label: b.label, paise: b.amount_paise, count: b.count }))} /></Card>
            </div>
          </div>
          {days.length > 1 && (
            <Card title="Day by day" hint="Each bar is one day. Tap or hover a bar to read it.">
              <div className="d-flex align-items-end gap-1" style={{ height: 120, overflowX: "auto" }} role="img" aria-label={`Spending on ${days.length} days, the highest day was ${formatRupees(maxDay)}`}>
                {days.map((d) => <div key={d.date} title={`${shortDay(d.date)}: ${formatRupees(d.amount_paise)} (${d.count})`} style={{ flex: "1 0 8px", maxWidth: 28, height: `${Math.max(4, (d.amount_paise / maxDay) * 100)}%`, background: "var(--accent)", borderRadius: "4px 4px 0 0" }} />)}
              </div>
              <div className="d-flex justify-content-between text-secondary mt-1" style={{ fontSize: "0.75rem" }}><span>{shortDay(days[0].date)}</span><span>{shortDay(days[days.length - 1].date)}</span></div>
            </Card>
          )}
          <Card title="GST found in the bills" hint="Only GST bills count. Download the purchase register from the list for your accountant.">
            <dl className="row g-2 mb-0" style={{ fontSize: "0.9rem" }}>
              {([["Value before tax", gst.taxable_paise], ["CGST", gst.cgst_paise], ["SGST", gst.sgst_paise], ["IGST", gst.igst_paise]] as const).map(([k, v]) => (
                <div key={k} className="col-6 col-md-3"><dt className="fw-normal text-secondary" style={{ fontSize: "0.78rem" }}>{k}</dt><dd className="mb-0 fw-semibold"><Money paise={v} /></dd></div>
              ))}
            </dl>
          </Card>
          {s.voided.count > 0 && <p className="text-secondary mb-0" style={{ fontSize: "0.82rem" }}>{s.voided.count} cancelled expense{s.voided.count === 1 ? "" : "s"} ({formatRupees(s.voided.amount_paise)}) {s.voided.count === 1 ? "is" : "are"} not counted above.</p>}
        </>
      )}
    </div>
  );
}
