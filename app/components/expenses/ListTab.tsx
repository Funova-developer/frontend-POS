"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { FaArrowDown, FaArrowUp, FaChevronDown, FaChevronUp, FaDownload, FaFilePdf, FaFileInvoice, FaHistory, FaPen, FaSearch } from "react-icons/fa";
import type { BillType, Category, Expense, ExpenseApi, PaidFrom, Summary } from "../../lib/api/expenseApi";
import { daysBetween, previousRange } from "../../lib/calendar";
import { PERIOD_TEXT } from "../../lib/expenseText";
import { BILL_ORDER, BILL_TEXT, PAID_FROM_TEXT } from "../../lib/expenseText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import { Money, timeOnly } from "../cash/shared";
import { Card, Chip, COLOR, Grid, Tab, Tile, td, th, type Tone } from "../cash/ui";
import Button from "../ui/Button";
import Select from "../ui/Select";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import { useToast } from "../../context/ToastContext";
import SpendChart from "./SpendChart";
import { openPrintReport } from "./printReport";
import BillButton from "./BillButton";
import { BarList, errText, PeriodBar, saveBlob, usePeriod } from "./shared";

const STATUS = [{ value: "posted", label: "Active" }, { value: "voided", label: "Cancelled" }, { value: "", label: "Active and cancelled" }];
const PAID_SHORT: Record<PaidFrom, { text: string; tone: Tone }> = {
  main: { text: "Safe", tone: "blue" }, petty: { text: "Petty box", tone: "amber" }, drawer: { text: "Counter drawer", tone: "teal" },
  upi: { text: "UPI", tone: "purple" }, card: { text: "Card", tone: "purple" }, bank: { text: "Bank", tone: "purple" }, other: { text: "Other", tone: "grey" },
};
export const CAT_COLORS = ["var(--accent)", "#14A39B", "#E39A0B", "#8B63F0", "#D92D20", "#12915F", "#E0589B", "#7C8DA6"];
const pct = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null);

/** Money going out: a red that reads on white and on the dark theme. */
const OUT_RED = "#E5383B";
const HOVER = "color-mix(in srgb, var(--accent) 9%, transparent)";
const HEAD = { ...th, textTransform: "uppercase" as const, letterSpacing: "0.05em", fontSize: 12, padding: "12px 14px" };
const IconBtn = ({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" aria-label={label} title={label} onClick={(e) => { e.stopPropagation(); onClick(); }} className="border-0 d-inline-flex align-items-center justify-content-center"
    style={{ width: 34, height: 34, borderRadius: 10, background: "var(--bg-surface-muted, rgba(127,127,127,0.12))", color: "inherit", cursor: "pointer" }}>{children}</button>
);

/** Every expense of the outlet for a period: what it came to against the period before, where it went, the filters and the files the accountant asks for. */
export default function ListTab({ api, refreshKey, categories, canCreate, outletName, onOpen, onNew, onEdit, onHistory }: {
  api: ExpenseApi; refreshKey: number; categories: Category[]; canCreate: boolean; outletName: string; onOpen: (id: string) => void; onNew: () => void; onEdit: (id: string) => void; onHistory: (id: string) => void;
}) {
  const toast = useToast();
  const { busy, run } = useAction();
  const per = usePeriod("month");
  const { range } = per;
  const [q, setQ] = useState(""); const [qNow, setQNow] = useState("");
  const [category, setCategory] = useState(""); const [bill, setBill] = useState(""); const [paid, setPaid] = useState(""); const [status, setStatus] = useState("posted");
  const [page, setPage] = useState(1);
  const [charts, setCharts] = useState(true);
  const [rows, setRows] = useState<Expense[] | null>(null);
  const [meta, setMeta] = useState({ pages: 1, total: 0, limit: 30, total_amount_paise: 0 });
  const [sum, setSum] = useState<Summary | null>(null);
  const [prev, setPrev] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { const t = setTimeout(() => { setQNow(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  const filtered = !!(qNow || category || bill || paid || status !== "posted" || per.period !== "month");
  const query = useCallback((extra: object) => ({ from: range.from || undefined, to: range.to || undefined, q: qNow || undefined, category_id: category || undefined, bill_type: (bill || undefined) as BillType | undefined, paid_from: (paid || undefined) as PaidFrom | undefined, status: (status || undefined) as "posted" | "voided" | undefined, ...extra }), [range.from, range.to, qNow, category, bill, paid, status]);

  const load = useCallback(async () => {
    try {
      const base = { from: range.from || undefined, to: range.to || undefined };
      const before = previousRange(range);
      const [list, s, p] = await Promise.all([api.list(query({ page, limit: meta.limit })), api.summary(base), before ? api.summary(before).catch(() => null) : Promise.resolve(null)]);
      setRows(list.data); setMeta((m) => ({ ...m, pages: list.meta.pages, total: list.meta.total, total_amount_paise: list.meta.total_amount_paise })); setSum(s); setPrev(p); setError(null);
    } catch (e) { setError(errText(e)); }
  }, [api, range, page, meta.limit, query]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  useEffect(() => { const t = setTimeout(() => setPage(1), 0); return () => clearTimeout(t); }, [range.from, range.to, category, bill, paid, status]);

  const download = (register: "all" | "gst") => run(() => api.exportCsv({ from: range.from || undefined, to: range.to || undefined, register }), { errorTitle: "Could not download" }).then((r) => { if (r) saveBlob(r.blob, r.filename.endsWith(".csv") ? r.filename : `${r.filename}.csv`); });
  const preview = () => void run(async () => {
    const all: Expense[] = []; let p = 1; let pages = 1;
    do { const r = await api.list(query({ page: p, limit: 100 })); all.push(...r.data); pages = r.meta.pages; p++; } while (p <= pages && p <= 30);
    const total = all.filter((r) => r.status !== "voided").reduce((n, r) => n + r.amount_paise, 0);
    const names = [category && categories.find((c) => c.id === category)?.name, bill && BILL_TEXT[bill as BillType].title, paid && PAID_FROM_TEXT[paid as PaidFrom].title, qNow && `"${qNow}"`].filter(Boolean).join(", ");
    const text = range.from ? `${PERIOD_TEXT[per.period]} (${range.from} to ${range.to})` : PERIOD_TEXT[per.period];
    if (!openPrintReport({ outlet: outletName, periodText: text, filterText: names as string, rows: all, total })) toast.warning("Your browser blocked the new tab. Allow pop-ups for this site and try again.");
  }, { errorTitle: "Could not prepare the report" });
  const clear = () => { setQ(""); setQNow(""); setCategory(""); setBill(""); setPaid(""); setStatus("posted"); per.setPeriod("month"); };


  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows || !sum) return <LoadingState label="Loading expenses..." />;
  const gstTotal = sum.gst.cgst_paise + sum.gst.sgst_paise + sum.gst.igst_paise;
  const change = prev ? pct(sum.total_paise, prev.total_paise) : null;
  const span = range.from && range.to ? daysBetween(range.from, range.to) + 1 : sum.by_day.length;
  const avgDay = span > 0 ? Math.round(sum.total_paise / span) : 0;
  const cats = [...sum.by_category].sort((a, b) => b.amount_paise - a.amount_paise);
  const unbilled = sum.total_paise > 0 ? sum.no_bill.amount_paise / sum.total_paise : 0;
  const ACCOUNTS: Array<{ v: string; t: string }> = [{ v: "", t: "All accounts" }, { v: "main", t: "Safe" }, { v: "petty", t: "Petty box" }, { v: "drawer", t: "Counter drawer" }, { v: "upi", t: "UPI" }, { v: "card", t: "Card" }, { v: "bank", t: "Bank" }];

  return (
    <div className="d-flex flex-column gap-3">
      <PeriodBar state={per} />

      <Grid min={230} gap={14}>
        <Tile fill="theme" label={`Spent · ${PERIOD_TEXT[per.period].toLowerCase()}`} value={formatRupees(sum.total_paise)}
          hint={change === null ? (prev ? "Nothing was spent in the period before" : "All time") : <span className="d-inline-flex align-items-center gap-2">{change > 0 ? <FaArrowUp size={10} /> : <FaArrowDown size={10} />}{Math.abs(change)}% vs the period before</span>} />
        <Tile fill="teal" label="Entries" value={String(sum.count)} hint={sum.count ? `avg ${formatRupees(Math.round(sum.total_paise / sum.count))} · ${formatRupees(avgDay)} a day` : "No entry"} />
        <Tile fill="purple" label="GST in bills" value={formatRupees(gstTotal)} hint="Found in the GST bills" />
        <Tile fill="amber" label="Without a bill" value={formatRupees(sum.no_bill.amount_paise)} hint={`${Math.round(unbilled * 100)}% of spend${sum.voided.count ? ` · ${sum.voided.count} cancelled` : ""}`} />
      </Grid>

      <Card pad="0" style={{ overflow: "hidden" }}>
        {sum.count > 0 && (
          <>
            <button type="button" onClick={() => setCharts((v) => !v)} className="border-0 w-100 d-flex align-items-center justify-content-center gap-2" aria-expanded={charts}
              style={{ padding: "9px", fontSize: 13, fontWeight: 600, color: COLOR.mute, background: "var(--bg-surface-muted, transparent)", borderTop: `1px solid ${COLOR.line}`, cursor: "pointer" }}>
              {charts ? <FaChevronUp size={10} /> : <FaChevronDown size={10} />}{charts ? "Hide the charts" : "Show the charts"}
            </button>
            {charts && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))", gap: 0, borderTop: `1px solid ${COLOR.line}` }}>
                <div style={{ padding: "6px 6px 6px", borderRight: `1px solid ${COLOR.line}` }}><SpendChart days={sum.by_day} bare /></div>
                <div style={{ padding: "18px 24px" }}>
                  <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>Top categories</div>
                  <BarList rows={cats.slice(0, 5).map((c) => ({ key: c.category, label: c.category, paise: c.amount_paise, count: c.count }))} />
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      <Card pad="0" style={{ overflow: "hidden" }}>
        <div style={{ padding: "16px 18px", borderBottom: `1px solid ${COLOR.line}` }} className="d-flex flex-column gap-3">
          <div className="d-flex flex-wrap gap-2 align-items-center">
            <div className="position-relative" style={{ flex: "1 1 240px", maxWidth: 340 }}>
              <FaSearch className="position-absolute" style={{ left: 13, top: 14, color: COLOR.mute }} size={12} aria-hidden="true" />
              <input type="search" className="fv-input w-100" style={{ paddingLeft: 34, minHeight: 42 }} placeholder="Search what, who, bill no." aria-label="Search expenses" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div style={{ width: 200 }}><Select value={category} onValueChange={setCategory} aria-label="Category" options={[{ value: "", label: "Every category" }, ...categories.map((c) => ({ value: c.id, label: c.name, description: c.group_name ?? undefined }))]} /></div>
            <div style={{ width: 160 }}><Select value={bill} onValueChange={setBill} aria-label="Bill" options={[{ value: "", label: "All bills" }, ...BILL_ORDER.map((b) => ({ value: b, label: BILL_TEXT[b].title }))]} /></div>
            <div style={{ width: 190 }}><Select value={status} onValueChange={setStatus} aria-label="Status" options={STATUS} /></div>
            {filtered && <Button variant="ghost" size="sm" onClick={clear}>Clear filters</Button>}
            <div className="ms-auto d-flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" leftIcon={<FaDownload />} onClick={() => void download("all")} loading={busy}>Excel</Button>
              <Button variant="secondary" size="sm" leftIcon={<FaFileInvoice />} onClick={() => void download("gst")} loading={busy}>GST register</Button>
              <Button size="sm" leftIcon={<FaFilePdf />} onClick={preview} loading={busy}>Preview PDF</Button>
            </div>
          </div>
          <div className="d-flex flex-wrap gap-2" role="group" aria-label="Paid from">
            {ACCOUNTS.map((a) => <Tab key={a.v} on={paid === a.v} onClick={() => setPaid(a.v)}>{a.t}</Tab>)}
          </div>
        </div>

        {!rows.length ? (
          <EmptyState title={filtered ? "No expense matches" : "No expenses in this period"} description={filtered ? "Try another period or clear the filters." : "Write down what the outlet spends: gas, vegetables, rent, salary. Cash ones also show in the cash book."}
            action={filtered ? <Button variant="secondary" onClick={clear}>Clear the filters</Button> : canCreate ? <Button onClick={onNew}>Write an expense</Button> : undefined} />
        ) : (
          <>
            <div className="table-responsive">
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 900 }}>
                <thead><tr>{["Date", "Category", "Reason", "By"].map((h) => <th key={h} style={HEAD}>{h}</th>)}<th style={{ ...HEAD, textAlign: "right" }}>Amount</th><th style={{ ...HEAD, textAlign: "right" }}>Actions</th></tr></thead>
                <tbody>
                  {(rows ?? []).map((r) => {
                    const voided = r.status === "voided"; const pf = PAID_SHORT[r.paid_from];
                    return (
                      <tr key={r.id} onClick={() => onOpen(r.id)} style={{ cursor: "pointer", opacity: voided ? 0.62 : 1 }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = HOVER; }} onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                        <td style={{ ...td, whiteSpace: "nowrap", verticalAlign: "middle" }}><div style={{ fontWeight: 600 }}>{r.expense_date}</div><div style={{ fontSize: 12.5, color: COLOR.mute }}>{timeOnly(r.created_at)}</div></td>
                        <td style={{ ...td, verticalAlign: "middle" }}><div className="d-flex flex-wrap gap-2"><Chip tone="grey">{r.category_name ?? "-"}</Chip><Chip tone={pf.tone}>{r.paid_from === "drawer" && r.counter_name ? `${r.counter_name}'s drawer` : pf.text}</Chip></div></td>
                        <td style={{ ...td, verticalAlign: "middle", maxWidth: 360 }}>
                          <div style={{ fontWeight: 600, fontSize: 15, textDecoration: voided ? "line-through" : undefined }}>{r.description}</div>
                          <div className="d-flex flex-wrap align-items-center gap-2" style={{ marginTop: 2, fontSize: 12.5, color: COLOR.mute }}>
                            <span>{r.label}</span>{r.paid_to && <span>· to {r.paid_to}</span>}
                            {voided && <Chip tone="red">Cancelled</Chip>}{r.revision > 1 && !voided && <Chip tone="amber">Corrected</Chip>}{r.gst_incomplete && !voided && <Chip tone="amber">GST details missing</Chip>}
                          </div>
                        </td>
                        <td style={{ ...td, verticalAlign: "middle", color: COLOR.mute, whiteSpace: "nowrap" }}>{r.created_by_name ?? "-"}</td>
                        <td style={{ ...td, verticalAlign: "middle", textAlign: "right", whiteSpace: "nowrap", fontWeight: 800, fontSize: 16, color: voided ? COLOR.mute : OUT_RED }}><Money paise={r.amount_paise} /></td>
                        <td style={{ ...td, verticalAlign: "middle", textAlign: "right", whiteSpace: "nowrap" }}>
                          <span className="d-inline-flex align-items-center gap-2 justify-content-end">
                            {r.files_count > 0 ? <BillButton api={api} expenseId={r.id} count={r.files_count} /> : <span style={{ fontSize: 12.5, color: COLOR.mute, minWidth: 56, textAlign: "center" }}>No bill</span>}
                            {!voided && <IconBtn label="Edit this expense" onClick={() => onEdit(r.id)}><FaPen size={13} /></IconBtn>}
                            <IconBtn label="See the history" onClick={() => onHistory(r.id)}><FaHistory size={13} /></IconBtn>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="d-flex justify-content-between align-items-center" style={{ padding: "14px 20px", borderTop: `2px solid ${COLOR.line}` }}>
              <span style={{ color: COLOR.mute, fontSize: 14 }}>Total of the {meta.total} {meta.total === 1 ? "expense" : "expenses"} found{status === "" ? " (active ones)" : ""}</span>
              <span style={{ fontWeight: 800, fontSize: 18, fontVariantNumeric: "tabular-nums" }}><Money paise={meta.total_amount_paise} /></span>
            </div>
          </>
        )}
      </Card>
      {meta.pages > 1 && <PagedControls page={page} pages={meta.pages} total={meta.total} limit={meta.limit} onPageChange={setPage} />}
    </div>
  );
}
