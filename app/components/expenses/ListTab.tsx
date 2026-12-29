"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { FaArrowDown, FaArrowUp, FaCalendarDay, FaDownload, FaFileInvoice, FaLayerGroup, FaReceipt, FaSearch, FaShapes } from "react-icons/fa";
import type { BillType, Category, Expense, ExpenseApi, PaidFrom, Summary } from "../../lib/api/expenseApi";
import { daysBetween, previousRange } from "../../lib/calendar";
import { BILL_ORDER, BILL_TEXT, PAID_FROM_ORDER, PAID_FROM_TEXT, dayLabel } from "../../lib/expenseText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import { Donut, Legend, type Part } from "../cash/Charts";
import { Money, timeOnly } from "../cash/shared";
import { Card, Chip, COLOR, Figure, Grid, td, th, tint, type Tone } from "../cash/ui";
import Button from "../ui/Button";
import Select from "../ui/Select";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import SpendChart from "./SpendChart";
import { BillChip, errText, PeriodBar, saveBlob, StatusBadge, usePeriod } from "./shared";

const STATUS = [{ value: "posted", label: "Active" }, { value: "voided", label: "Cancelled" }, { value: "", label: "Active and cancelled" }];
const PAID_SHORT: Record<PaidFrom, { text: string; tone: Tone }> = {
  main: { text: "Safe", tone: "blue" }, petty: { text: "Petty box", tone: "amber" }, drawer: { text: "Counter drawer", tone: "teal" },
  upi: { text: "UPI", tone: "purple" }, card: { text: "Card", tone: "purple" }, bank: { text: "Bank", tone: "purple" }, other: { text: "Other", tone: "grey" },
};
export const CAT_COLORS = ["var(--accent)", "#14A39B", "#E39A0B", "#8B63F0", "#D92D20", "#12915F", "#E0589B", "#7C8DA6"];
const pct = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null);

/** Every expense of the outlet for a period: what it came to against the period before, where it went, the filters and the files the accountant asks for. */
export default function ListTab({ api, refreshKey, categories, canCreate, onOpen, onNew }: {
  api: ExpenseApi; refreshKey: number; categories: Category[]; canCreate: boolean; onOpen: (id: string) => void; onNew: () => void;
}) {
  const { busy, run } = useAction();
  const per = usePeriod("month");
  const { range } = per;
  const [q, setQ] = useState(""); const [qNow, setQNow] = useState("");
  const [category, setCategory] = useState(""); const [bill, setBill] = useState(""); const [paid, setPaid] = useState(""); const [status, setStatus] = useState("posted");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Expense[] | null>(null);
  const [meta, setMeta] = useState({ pages: 1, total: 0, limit: 30, total_amount_paise: 0 });
  const [sum, setSum] = useState<Summary | null>(null);
  const [prev, setPrev] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { const t = setTimeout(() => { setQNow(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  const filtered = !!(qNow || category || bill || paid || status !== "posted" || per.period !== "month");

  const load = useCallback(async () => {
    try {
      const base = { from: range.from || undefined, to: range.to || undefined };
      const before = previousRange(range);
      const [list, s, p] = await Promise.all([
        api.list({ ...base, page, limit: meta.limit, q: qNow || undefined, category_id: category || undefined, bill_type: (bill || undefined) as BillType | undefined, paid_from: (paid || undefined) as PaidFrom | undefined, status: (status || undefined) as "posted" | "voided" | undefined }),
        api.summary(base),
        before ? api.summary(before).catch(() => null) : Promise.resolve(null),
      ]);
      setRows(list.data); setMeta((m) => ({ ...m, pages: list.meta.pages, total: list.meta.total, total_amount_paise: list.meta.total_amount_paise })); setSum(s); setPrev(p); setError(null);
    } catch (e) { setError(errText(e)); }
  }, [api, range, page, meta.limit, qNow, category, bill, paid, status]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  useEffect(() => { const t = setTimeout(() => setPage(1), 0); return () => clearTimeout(t); }, [range.from, range.to, category, bill, paid, status]);

  const download = (register: "all" | "gst") => run(() => api.exportCsv({ from: range.from || undefined, to: range.to || undefined, register }), { errorTitle: "Could not download" }).then((r) => { if (r) saveBlob(r.blob, r.filename.endsWith(".csv") ? r.filename : `${r.filename}.csv`); });
  const clear = () => { setQ(""); setQNow(""); setCategory(""); setBill(""); setPaid(""); setStatus("posted"); per.setPeriod("month"); };

  const groups = useMemo(() => {
    const m = new Map<string, Expense[]>();
    for (const r of rows ?? []) m.set(r.expense_date, [...(m.get(r.expense_date) ?? []), r]);
    return [...m.entries()];
  }, [rows]);

  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows || !sum) return <LoadingState label="Loading expenses..." />;
  const gstTotal = sum.gst.cgst_paise + sum.gst.sgst_paise + sum.gst.igst_paise;
  const change = prev ? pct(sum.total_paise, prev.total_paise) : null;
  const span = range.from && range.to ? daysBetween(range.from, range.to) + 1 : sum.by_day.length;
  const avgDay = span > 0 ? Math.round(sum.total_paise / span) : 0;
  const cats = [...sum.by_category].sort((a, b) => b.amount_paise - a.amount_paise);
  const topCat = cats[0];
  const parts: Part[] = [...cats.slice(0, 6).map((c, i) => ({ key: c.category, label: c.category, value: c.amount_paise, color: CAT_COLORS[i] })),
    ...(cats.length > 6 ? [{ key: "rest", label: `${cats.length - 6} more`, value: cats.slice(6).reduce((n, c) => n + c.amount_paise, 0), color: CAT_COLORS[7] }] : [])];

  return (
    <div className="d-flex flex-column gap-3">
      <Card pad="14px 18px"><PeriodBar state={per} /></Card>

      <Grid min={240} gap={14}>
        <Figure icon={<FaReceipt />} color={COLOR.bad} label="Total spent" value={formatRupees(sum.total_paise)}
          hint={change === null ? (prev ? "Nothing was spent in the period before" : "All time") : <span className="d-inline-flex flex-wrap align-items-center gap-2"><Chip tone={change > 0 ? "red" : "green"}>{change > 0 ? <FaArrowUp size={9} /> : <FaArrowDown size={9} />}{Math.abs(change)}%</Chip>vs the period before ({formatRupees(prev?.total_paise ?? 0)})</span>} />
        <Figure icon={<FaLayerGroup />} color="var(--accent)" label="Entries" value={String(sum.count)} hint={sum.count ? `Avg ${formatRupees(Math.round(sum.total_paise / sum.count))} per entry` : "No entry"} />
        <Figure icon={<FaCalendarDay />} color={COLOR.counter} label="Daily average" value={formatRupees(avgDay)} hint={`over ${span} ${span === 1 ? "day" : "days"}`} />
        <Figure icon={<FaShapes />} color={COLOR.petty} label="Top category" value={<span style={{ fontSize: 24 }}>{topCat?.category ?? "-"}</span>} hint={topCat ? `${formatRupees(topCat.amount_paise)} · ${sum.total_paise ? Math.round((topCat.amount_paise / sum.total_paise) * 100) : 0}% of total` : "Nothing yet"} />
      </Grid>

      <Card pad="12px 20px">
        <div className="d-flex flex-wrap gap-4 align-items-center" style={{ fontSize: 14 }}>
          <span className="d-inline-flex align-items-center gap-2"><FaFileInvoice style={{ color: "var(--accent)" }} />GST in the bills <strong><Money paise={gstTotal} /></strong></span>
          <span className="d-inline-flex align-items-center gap-2" style={{ color: sum.no_bill.amount_paise > 0 && sum.total_paise > 0 && sum.no_bill.amount_paise / sum.total_paise > 0.3 ? COLOR.bad : undefined }}>Without a bill <strong><Money paise={sum.no_bill.amount_paise} /></strong><span style={{ color: COLOR.mute }}>· {sum.no_bill.count} {sum.no_bill.count === 1 ? "expense" : "expenses"}</span></span>
          <span className="d-inline-flex align-items-center gap-2">Cancelled <strong>{sum.voided.count}</strong>{sum.voided.count > 0 && <span style={{ color: COLOR.mute }}>· {formatRupees(sum.voided.amount_paise)} not counted</span>}</span>
        </div>
      </Card>

      {sum.count > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))", gap: 16 }}>
          <SpendChart days={sum.by_day} />
          <Card>
            <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 2 }}>Where the money went</div>
            <div style={{ fontSize: 13.5, color: COLOR.mute, marginBottom: 14 }}>{cats.length} {cats.length === 1 ? "category" : "categories"}</div>
            <div className="d-flex flex-wrap align-items-center gap-4">
              <Donut parts={parts} centre={formatRupees(sum.total_paise)} sub="spent" size={170} />
              <Legend parts={parts} />
            </div>
          </Card>
        </div>
      )}

      <Card pad="16px 18px">
        <div className="d-flex flex-wrap gap-2 align-items-center">
          <div className="position-relative" style={{ flex: "1 1 240px", maxWidth: 340 }}>
            <FaSearch className="position-absolute" style={{ left: 13, top: 14, color: COLOR.mute }} size={12} aria-hidden="true" />
            <input type="search" className="fv-input w-100" style={{ paddingLeft: 34, minHeight: 42 }} placeholder="Search what, who, bill no." aria-label="Search expenses" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div style={{ width: 200 }}><Select value={category} onValueChange={setCategory} aria-label="Category" options={[{ value: "", label: "Every category" }, ...categories.map((c) => ({ value: c.id, label: c.name, description: c.group_name ?? undefined }))]} /></div>
          <div style={{ width: 170 }}><Select value={bill} onValueChange={setBill} aria-label="Bill" options={[{ value: "", label: "Any bill" }, ...BILL_ORDER.map((b) => ({ value: b, label: BILL_TEXT[b].title }))]} /></div>
          <div style={{ width: 200 }}><Select value={paid} onValueChange={setPaid} aria-label="Paid from" options={[{ value: "", label: "Any way of paying" }, ...PAID_FROM_ORDER.map((p) => ({ value: p, label: PAID_FROM_TEXT[p].title }))]} /></div>
          <div style={{ width: 190 }}><Select value={status} onValueChange={setStatus} aria-label="Status" options={STATUS} /></div>
          {filtered && <Button variant="ghost" size="sm" onClick={clear}>Clear filters</Button>}
          <div className="ms-auto d-flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" leftIcon={<FaDownload />} onClick={() => void download("all")} loading={busy}>Spreadsheet</Button>
            <Button variant="secondary" size="sm" leftIcon={<FaFileInvoice />} onClick={() => void download("gst")} loading={busy}>GST purchase register</Button>
          </div>
        </div>
      </Card>

      {!rows.length ? (
        <Card><EmptyState title={filtered ? "No expense matches" : "No expenses in this period"} description={filtered ? "Try another period or clear the filters." : "Write down what the outlet spends: gas, vegetables, rent, salary. Cash ones also show in the cash book."}
          action={filtered ? <Button variant="secondary" onClick={clear}>Clear the filters</Button> : canCreate ? <Button onClick={onNew}>Write an expense</Button> : undefined} /></Card>
      ) : (
        <Card pad="0" style={{ overflow: "hidden" }}>
          <div className="table-responsive">
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 900 }}>
              <thead><tr><th style={th}>When</th><th style={th}>Expense</th><th style={th}>Paid from</th><th style={th}>Written by</th><th style={th}>Bill</th><th style={{ ...th, textAlign: "right" }}>Amount</th><th style={th} /></tr></thead>
              <tbody>
                {groups.map(([date, items]) => (
                  <Fragment key={date}>
                    <tr><td colSpan={7} style={{ padding: "9px 14px", fontSize: 13, fontWeight: 700, background: "var(--bg-surface-muted, transparent)", borderBottom: `1px solid ${COLOR.line}` }}>{dayLabel(date)} <span style={{ fontWeight: 400, color: COLOR.mute }}>· {items.length} {items.length === 1 ? "expense" : "expenses"}</span></td></tr>
                    {items.map((r) => {
                      const voided = r.status === "voided"; const pf = PAID_SHORT[r.paid_from];
                      return (
                        <tr key={r.id} onClick={() => onOpen(r.id)} style={{ cursor: "pointer", opacity: voided ? 0.6 : 1 }}>
                          <td style={{ ...td, whiteSpace: "nowrap", color: COLOR.mute, borderLeft: `4px solid ${voided ? tint(COLOR.bad, 60) : "transparent"}` }}>{timeOnly(r.created_at)}<div style={{ fontSize: 12 }}>No. {r.expense_no}</div></td>
                          <td style={td}>
                            <div style={{ fontWeight: 600, textDecoration: voided ? "line-through" : undefined }}>{r.description} <StatusBadge status={r.status} /></div>
                            <div className="d-flex flex-wrap align-items-center gap-2" style={{ marginTop: 4 }}><Chip tone="grey">{r.category_name ?? "-"}</Chip>{r.paid_to && <span style={{ fontSize: 12.5, color: COLOR.mute }}>to {r.paid_to}</span>}{r.revision > 1 && <Chip tone="amber">Corrected</Chip>}</div>
                          </td>
                          <td style={td}><Chip tone={pf.tone}>{r.paid_from === "drawer" && r.counter_name ? `${r.counter_name}'s drawer` : pf.text}</Chip></td>
                          <td style={{ ...td, color: COLOR.mute, whiteSpace: "nowrap" }}>{r.created_by_name ?? "-"}</td>
                          <td style={td}><div className="d-flex flex-wrap gap-1 align-items-center"><BillChip type={r.bill_type} files={r.files_count} />{r.gst_incomplete && r.status !== "voided" && <Chip tone="amber">GST details missing</Chip>}</div></td>
                          <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap", fontWeight: 700, fontSize: 15, color: voided ? COLOR.mute : COLOR.bad }}><Money paise={r.amount_paise} /></td>
                          <td style={{ ...td, textAlign: "right" }}><Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); onOpen(r.id); }}>Open</Button></td>
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={5} style={{ ...td, textAlign: "right", color: COLOR.mute }}>Total of the {meta.total} {meta.total === 1 ? "expense" : "expenses"} found{status === "" ? " (active ones)" : ""}</td><td style={{ ...td, textAlign: "right", fontWeight: 700, fontSize: 16 }}><Money paise={meta.total_amount_paise} /></td><td style={td} /></tr></tfoot>
            </table>
          </div>
        </Card>
      )}
      {meta.pages > 1 && <PagedControls page={page} pages={meta.pages} total={meta.total} limit={meta.limit} onPageChange={setPage} />}
    </div>
  );
}
