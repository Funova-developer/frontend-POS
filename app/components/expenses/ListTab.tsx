"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { FaAngleRight, FaArrowDown, FaArrowUp, FaChevronDown, FaChevronUp, FaDownload, FaFilePdf, FaFileInvoice, FaSearch } from "react-icons/fa";
import type { BillType, Category, Expense, ExpenseApi, PaidFrom, Summary } from "../../lib/api/expenseApi";
import { daysBetween, previousRange } from "../../lib/calendar";
import { PERIOD_TEXT } from "../../lib/expenseText";
import { BILL_ORDER, BILL_TEXT, PAID_FROM_TEXT, dayLabel } from "../../lib/expenseText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import { Money, timeOnly } from "../cash/shared";
import { Card, Chip, COLOR, Tab, tint, type Tone } from "../cash/ui";
import Button from "../ui/Button";
import Select from "../ui/Select";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import { useToast } from "../../context/ToastContext";
import SpendChart from "./SpendChart";
import { openPrintReport } from "./printReport";
import { BarList, BillChip, CatAvatar, errText, PeriodBar, saveBlob, Stat, usePeriod } from "./shared";

const STATUS = [{ value: "posted", label: "Active" }, { value: "voided", label: "Cancelled" }, { value: "", label: "Active and cancelled" }];
const PAID_SHORT: Record<PaidFrom, { text: string; tone: Tone }> = {
  main: { text: "Safe", tone: "blue" }, petty: { text: "Petty box", tone: "amber" }, drawer: { text: "Counter drawer", tone: "teal" },
  upi: { text: "UPI", tone: "purple" }, card: { text: "Card", tone: "purple" }, bank: { text: "Bank", tone: "purple" }, other: { text: "Other", tone: "grey" },
};
export const CAT_COLORS = ["var(--accent)", "#14A39B", "#E39A0B", "#8B63F0", "#D92D20", "#12915F", "#E0589B", "#7C8DA6"];
const pct = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null);

/** Every expense of the outlet for a period: what it came to against the period before, where it went, the filters and the files the accountant asks for. */
export default function ListTab({ api, refreshKey, categories, canCreate, outletName, onOpen, onNew }: {
  api: ExpenseApi; refreshKey: number; categories: Category[]; canCreate: boolean; outletName: string; onOpen: (id: string) => void; onNew: () => void;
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
  const unbilled = sum.total_paise > 0 ? sum.no_bill.amount_paise / sum.total_paise : 0;
  const ACCOUNTS: Array<{ v: string; t: string }> = [{ v: "", t: "All accounts" }, { v: "main", t: "Safe" }, { v: "petty", t: "Petty box" }, { v: "drawer", t: "Counter drawer" }, { v: "upi", t: "UPI" }, { v: "card", t: "Card" }, { v: "bank", t: "Bank" }];

  return (
    <div className="d-flex flex-column gap-3">
      <PeriodBar state={per} />

      <Card pad="0" style={{ overflow: "hidden" }}>
        <div className="d-flex flex-wrap align-items-stretch">
          <div style={{ padding: "22px 26px", flex: "1 1 260px", background: `linear-gradient(135deg, ${tint(COLOR.bad, 12)}, transparent 70%)`, borderRight: `1px solid ${COLOR.line}` }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: COLOR.mute }}>Spent · {PERIOD_TEXT[per.period].toLowerCase()}</div>
            <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.1, color: COLOR.bad, fontVariantNumeric: "tabular-nums", margin: "4px 0 6px" }}>{formatRupees(sum.total_paise)}</div>
            {change === null ? <span style={{ fontSize: 13, color: COLOR.mute }}>{prev ? "Nothing was spent in the period before" : "All time"}</span>
              : <span className="d-inline-flex flex-wrap align-items-center gap-2" style={{ fontSize: 13, color: COLOR.mute }}><Chip tone={change > 0 ? "red" : "green"}>{change > 0 ? <FaArrowUp size={9} /> : <FaArrowDown size={9} />}{Math.abs(change)}%</Chip>vs the period before</span>}
          </div>
          <div className="d-flex flex-wrap align-items-center gap-4" style={{ padding: "18px 26px", flex: "3 1 420px" }}>
            <Stat label="Entries" hint={sum.count ? `avg ${formatRupees(Math.round(sum.total_paise / sum.count))}` : undefined}>{sum.count}</Stat>
            <Stat label="Per day" hint={`over ${span} ${span === 1 ? "day" : "days"}`}>{formatRupees(avgDay)}</Stat>
            <Stat label="GST in bills"><Money paise={gstTotal} /></Stat>
            <Stat label="Without a bill" hint={`${Math.round(unbilled * 100)}% of spend`}><span style={{ color: unbilled > 0.3 ? COLOR.bad : undefined }}><Money paise={sum.no_bill.amount_paise} /></span></Stat>
            <Stat label="Cancelled" hint={sum.voided.count ? `${formatRupees(sum.voided.amount_paise)} not counted` : undefined}>{sum.voided.count}</Stat>
          </div>
        </div>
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
            {groups.map(([date, items]) => {
              const dayTotal = items.filter((r) => r.status !== "voided").reduce((n, r) => n + r.amount_paise, 0);
              return (
                <section key={date}>
                  <div className="d-flex justify-content-between align-items-center" style={{ padding: "9px 20px", fontSize: 13, fontWeight: 700, background: "var(--bg-surface-muted, transparent)", borderBottom: `1px solid ${COLOR.line}`, borderTop: `1px solid ${COLOR.line}` }}>
                    <span>{dayLabel(date)} <span style={{ fontWeight: 400, color: COLOR.mute }}>· {items.length} {items.length === 1 ? "expense" : "expenses"}</span></span>
                    <span style={{ fontVariantNumeric: "tabular-nums" }}><Money paise={dayTotal} /></span>
                  </div>
                  {items.map((r) => {
                    const voided = r.status === "voided"; const pf = PAID_SHORT[r.paid_from];
                    return (
                      <div key={r.id} role="button" tabIndex={0} onClick={() => onOpen(r.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(r.id); } }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-surface-muted, rgba(127,127,127,0.07))"; }} onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                        className="d-flex align-items-center gap-3" style={{ padding: "13px 20px", borderBottom: `1px solid ${COLOR.line}`, cursor: "pointer", opacity: voided ? 0.6 : 1, borderLeft: `4px solid ${voided ? tint(COLOR.bad, 60) : "transparent"}` }}>
                        <CatAvatar name={r.category_name ?? "?"} />
                        <div style={{ minWidth: 0, flex: "1 1 240px" }}>
                          <div className="text-truncate" style={{ fontWeight: 700, fontSize: 15, textDecoration: voided ? "line-through" : undefined }}>{r.description}</div>
                          <div className="d-flex flex-wrap align-items-center gap-2" style={{ marginTop: 3, fontSize: 12.5, color: COLOR.mute }}>
                            <span>{r.category_name ?? "-"}</span>{r.paid_to && <span>· to {r.paid_to}</span>}<span>· {timeOnly(r.created_at)}</span><span>· {r.created_by_name ?? "-"}</span><span>· {r.label}</span>
                            {voided && <Chip tone="red">Cancelled</Chip>}{r.revision > 1 && !voided && <Chip tone="amber">Corrected</Chip>}
                          </div>
                        </div>
                        <div className="d-none d-md-flex flex-column align-items-start gap-1" style={{ width: 170, flex: "none" }}>
                          <Chip tone={pf.tone}>{r.paid_from === "drawer" && r.counter_name ? `${r.counter_name}'s drawer` : pf.text}</Chip>
                        </div>
                        <div className="d-none d-lg-flex flex-wrap gap-1 align-items-center" style={{ width: 190, flex: "none" }}>
                          <BillChip type={r.bill_type} files={r.files_count} />{r.gst_incomplete && !voided && <Chip tone="amber">GST details missing</Chip>}
                        </div>
                        <div style={{ width: 110, flex: "none", textAlign: "right", fontWeight: 800, fontSize: 16, fontVariantNumeric: "tabular-nums", color: voided ? COLOR.mute : COLOR.bad }}><Money paise={r.amount_paise} /></div>
                        <FaAngleRight aria-hidden="true" style={{ color: COLOR.mute, flex: "none" }} />
                      </div>
                    );
                  })}
                </section>
              );
            })}
            <div className="d-flex justify-content-between align-items-center" style={{ padding: "14px 20px", background: "var(--bg-surface-muted, transparent)" }}>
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
