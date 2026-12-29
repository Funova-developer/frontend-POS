"use client";

import { useCallback, useEffect, useState } from "react";
import { FaCalendarDay, FaFileInvoice, FaPercentage, FaReceipt } from "react-icons/fa";
import type { ExpenseApi, Summary } from "../../lib/api/expenseApi";
import { formatRupees } from "../../lib/money";
import { Donut, Legend, type Part } from "../cash/Charts";
import { Money } from "../cash/shared";
import { Card, COLOR, Figure, Grid, panel } from "../cash/ui";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { CAT_COLORS } from "./ListTab";
import SpendChart from "./SpendChart";
import { BarList, errText, PeriodBar, usePeriod } from "./shared";

const Box = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => (
  <Card style={{ height: "100%" }}><div style={{ fontSize: 17, fontWeight: 700 }}>{title}</div>{hint && <div style={{ fontSize: 13.5, color: COLOR.mute, marginTop: 2 }}>{hint}</div>}<div style={{ marginTop: 14 }}>{children}</div></Card>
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
  const days = s.by_day;
  const avg = days.length ? Math.round(s.total_paise / days.length) : 0;
  const cats = [...s.by_category].sort((a, b) => b.amount_paise - a.amount_paise);
  const parts: Part[] = [...cats.slice(0, 6).map((c, i) => ({ key: c.category, label: c.category, value: c.amount_paise, color: CAT_COLORS[i] })),
    ...(cats.length > 6 ? [{ key: "rest", label: `${cats.length - 6} more`, value: cats.slice(6).reduce((n, c) => n + c.amount_paise, 0), color: CAT_COLORS[7] }] : [])];

  return (
    <div className="d-flex flex-column gap-3">
      <Card pad="14px 18px"><PeriodBar state={per} /></Card>
      {s.count === 0 ? <Card><EmptyState title="Nothing was spent in this period" description="Choose another period, or write down an expense first." /></Card> : (
        <>
          <Grid min={240} gap={14}>
            <Figure icon={<FaReceipt />} color="var(--accent)" label="Spent" value={formatRupees(s.total_paise)} hint={`${s.count} expense${s.count === 1 ? "" : "s"}`} />
            <Figure icon={<FaCalendarDay />} color={COLOR.counter} label="On an average day" value={formatRupees(avg)} hint={`over ${days.length} day${days.length === 1 ? "" : "s"} with expenses`} />
            <Figure icon={<FaFileInvoice />} color="var(--accent)" label="GST in the bills" value={formatRupees(gstTotal)} hint="You may be able to claim it back. Ask your accountant." />
            <Figure icon={<FaPercentage />} color={COLOR.petty} label="Without a bill" value={formatRupees(s.no_bill.amount_paise)} hint={`${s.no_bill.count} expense${s.no_bill.count === 1 ? "" : "s"} · ${s.total_paise ? Math.round((s.no_bill.amount_paise / s.total_paise) * 100) : 0}% of the spend`} />
          </Grid>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))", gap: 16 }}>
            <Box title="Where the money went" hint="By category, biggest first.">
              <div className="d-flex flex-wrap align-items-center gap-4 mb-3"><Donut parts={parts} centre={formatRupees(s.total_paise)} sub="spent" size={170} /><Legend parts={parts} /></div>
              <BarList rows={cats.slice(0, 12).map((c) => ({ key: c.category, label: c.category, paise: c.amount_paise, count: c.count }))} />
              {cats.length > 12 && <p style={{ fontSize: 12.5, color: COLOR.mute, margin: "10px 0 0" }}>and {cats.length - 12} smaller categories.</p>}
            </Box>
            <div className="d-flex flex-column gap-3">
              <Box title="How it was paid"><BarList rows={s.by_paid_from.map((p) => ({ key: p.paid_from, label: p.label, paise: p.amount_paise, count: p.count }))} /></Box>
              <Box title="The bills"><BarList rows={s.by_bill_type.map((b) => ({ key: b.bill_type, label: b.label, paise: b.amount_paise, count: b.count }))} /></Box>
            </div>
          </div>

          {days.length > 1 && <SpendChart days={days} title="Day by day" />}

          <Box title="GST found in the bills" hint="Only GST bills count. Download the purchase register from the Expenses tab for your accountant.">
            <Grid min={170} gap={12}>
              {([["Value before tax", gst.taxable_paise], ["CGST", gst.cgst_paise], ["SGST", gst.sgst_paise], ["IGST", gst.igst_paise]] as const).map(([k, v]) => (
                <div key={k} style={{ ...panel, padding: "12px 16px" }}><div style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute }}>{k}</div><div style={{ fontSize: 20, fontWeight: 700 }}><Money paise={v} /></div></div>
              ))}
            </Grid>
          </Box>
          {s.voided.count > 0 && <p style={{ fontSize: 13, color: COLOR.mute, margin: 0 }}>{s.voided.count} cancelled expense{s.voided.count === 1 ? "" : "s"} ({formatRupees(s.voided.amount_paise)}) {s.voided.count === 1 ? "is" : "are"} not counted above.</p>}
        </>
      )}
    </div>
  );
}
