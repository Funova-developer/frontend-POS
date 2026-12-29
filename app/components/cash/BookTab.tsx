"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useState } from "react";
import { FaArrowDown, FaArrowUp, FaBalanceScale, FaExchangeAlt, FaShieldAlt } from "react-icons/fa";
import type { BookBox, BookGroup, BookLine, BookPage, CashApi, VerifyRow } from "../../lib/api/cashApi";
import { ACCOUNT_NAME } from "../../lib/cashText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import DatePicker from "../ui/DatePicker";
import Select from "../ui/Select";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import { errText, Money, timeOnly } from "./shared";
import ExpenseBills from "./ExpenseBills";
import { Card, Chip, COLOR, Figure, Grid, noteStyle, Tab, td, th, tint, type Tone } from "./ui";

const BOX_NAME: Record<BookBox, string> = { safe: "Safe", petty: "Petty box", counter: "Counter" };
const GROUP_TONE: Record<BookGroup, Tone> = { sales: "green", expenses: "red", bank: "blue", moves: "purple", handovers: "purple", corrections: "amber", other: "grey" };
const tone = (l: BookLine): Tone => (l.kind === "cash_refund" ? "red" : l.effect === "inside" ? "purple" : l.group === "other" ? (l.effect === "in" ? "green" : "red") : GROUP_TONE[l.group]);
const GROUPS: Array<{ value: "" | BookGroup; label: string }> = [
  { value: "", label: "Everything" }, { value: "sales", label: "Sales" }, { value: "expenses", label: "Expenses" }, { value: "bank", label: "Bank" },
  { value: "moves", label: "Moves between boxes" }, { value: "handovers", label: "Other outlets" }, { value: "corrections", label: "Corrections" }, { value: "other", label: "Cash added or taken out" },
];
const amountText = (l: BookLine) => (l.effect === "inside" ? `⇄ ${formatRupees(Math.abs(l.amount_paise))}` : `${l.amount_paise >= 0 ? "+" : "−"}${formatRupees(Math.abs(l.amount_paise))}`);
const amountColor = (l: BookLine) => (l.effect === "inside" ? COLOR.way : l.amount_paise >= 0 ? COLOR.good : COLOR.bad);

/** What the line is about, in one short sentence. */
function about(l: BookLine): string {
  if (l.bill) return `Bill ${l.bill.bill_number ?? "-"}`;
  if (l.expense) return `${l.expense.description ?? l.expense.category}`;
  return l.detail ?? "";
}

/** A short line for the Today screen. */
export function LineRow({ l, compact }: { l: BookLine; compact?: boolean }) {
  return (
    <div className="d-flex justify-content-between align-items-center gap-3" style={{ padding: compact ? "10px 0" : "12px 0", borderTop: `1px solid ${COLOR.line}` }}>
      <div style={{ minWidth: 0 }}>
        <Chip tone={tone(l)}>{l.title}</Chip> <span style={{ marginLeft: 8, fontSize: 14 }}>{about(l)}</span>
        <div style={{ fontSize: 12, color: COLOR.mute, marginTop: 3 }}>{timeOnly(l.at)} · {BOX_NAME[l.box]}{l.register_name ? ` · ${l.register_name}` : ""} · {l.by_name ?? "Automatic"}</div>
      </div>
      <div style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", color: amountColor(l), whiteSpace: "nowrap" }}>{amountText(l)}</div>
    </div>
  );
}

const addDays = (ymd: string, n: number) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
type Preset = "today" | "yesterday" | "week" | "month" | "all" | "custom";
const dayHead = (ymd: string, today: string) => {
  const d = new Date(`${ymd}T00:00:00`); const t = d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  return ymd === today ? `Today · ${t}` : ymd === addDays(today, -1) ? `Yesterday · ${t}` : t;
};

/** Everything that happened to the cash: sales, expenses, bank, moves between boxes, other outlets. Who did it, which bill, where the money went. Nothing here can be edited or deleted. */
export default function BookTab({ api, outletId, refreshKey, pettyOn, canMove, canSeeExpenses = false, businessDate, onChanged }: {
  api: CashApi; outletId: string; refreshKey: number; pettyOn: boolean; canMove: boolean; canSeeExpenses?: boolean; businessDate: string; onChanged: () => void;
}) {
  const { busy, run } = useAction();
  const [data, setData] = useState<BookPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [preset, setPreset] = useState<Preset>("today");
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [box, setBox] = useState<"" | BookBox>(""); const [group, setGroup] = useState<"" | BookGroup>("");
  const [person, setPerson] = useState(""); const [search, setSearch] = useState("");
  const [q, setQ] = useState({ person: "", search: "" });
  const [undo, setUndo] = useState<BookLine | null>(null); const [undoError, setUndoError] = useState<string | null>(null);
  const [check, setCheck] = useState<VerifyRow[] | null>(null);

  useEffect(() => { const t = setTimeout(() => { setQ({ person: person.trim(), search: search.trim() }); setPage(1); }, 350); return () => clearTimeout(t); }, [person, search]);
  const range = preset === "today" ? { from: businessDate, to: businessDate } : preset === "yesterday" ? { from: addDays(businessDate, -1), to: addDays(businessDate, -1) }
    : preset === "week" ? { from: addDays(businessDate, -6), to: businessDate } : preset === "month" ? { from: `${businessDate.slice(0, 7)}-01`, to: businessDate }
    : preset === "custom" ? { from: from || undefined, to: to || undefined } : { from: undefined, to: undefined };

  const load = useCallback(async () => {
    try {
      const r = await api.book({ page, limit: 30, from: range.from, to: range.to, box: box || undefined, group: group || undefined, person: q.person || undefined, search: q.search || undefined });
      setData((prev) => (JSON.stringify(prev) === JSON.stringify(r) ? prev : r)); setError(null);
    } catch (e) { setError(errText(e)); }
  }, [api, page, range.from, range.to, box, group, q]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  const verify = () => run(() => api.verify(), { silent: false, errorTitle: "Could not check" }).then((r) => { if (r) setCheck(r); });
  const pick = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const filtered = !!(box || group || q.person || q.search || preset !== "today");

  if (error && !data) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return <LoadingState label="Loading the cash book..." />;
  const allGood = check?.every((c) => c.ok);
  const s = data.summary;
  const net = s.came_in_paise - s.went_out_paise;
  const days: Array<{ date: string; lines: BookLine[] }> = [];
  for (const l of data.data) { const d = l.business_date ?? l.at.slice(0, 10); const last = days[days.length - 1]; if (last && last.date === d) last.lines.push(l); else days.push({ date: d, lines: [l] }); }
  const field: React.CSSProperties = { minHeight: 44, borderRadius: 10, minWidth: 0 };

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap gap-2">
        {GROUPS.filter((g) => !(g.value === "sales" && box && box !== "counter")).map((g) => <Tab key={g.value} on={group === g.value} onClick={() => pick(setGroup)(g.value)}>{g.label}</Tab>)}
      </div>

      <Card pad="16px 18px">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, alignItems: "end" }}>
          <label className="d-flex flex-column gap-1" style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute }}>Dates
            <Select value={preset} onValueChange={(v) => pick(setPreset)(v as Preset)} aria-label="Dates" options={[{ value: "today", label: "Today" }, { value: "yesterday", label: "Yesterday" }, { value: "week", label: "Last 7 days" }, { value: "month", label: "This month" }, { value: "all", label: "All time" }, { value: "custom", label: "Pick dates..." }]} />
          </label>
          {preset === "custom" && <>
            <label className="d-flex flex-column gap-1" style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute }}>From<DatePicker value={from} max={to || businessDate} onChange={pick(setFrom)} aria-label="From date" /></label>
            <label className="d-flex flex-column gap-1" style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute }}>To<DatePicker value={to} min={from || undefined} max={businessDate} onChange={pick(setTo)} aria-label="To date" /></label>
          </>}
          <label className="d-flex flex-column gap-1" style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute }}>Box
            <Select value={box} onValueChange={(v) => pick(setBox)(v as "" | BookBox)} aria-label="Box" options={[{ value: "", label: "All boxes" }, { value: "safe", label: ACCOUNT_NAME.main }, ...(pettyOn ? [{ value: "petty", label: ACCOUNT_NAME.petty }] : []), { value: "counter", label: "Counters" }]} />
          </label>
          <label className="d-flex flex-column gap-1" style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute }}>Person<input className="fv-input" style={field} placeholder="Anyone" value={person} onChange={(e) => setPerson(e.target.value)} /></label>
          <label className="d-flex flex-column gap-1" style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute, gridColumn: "span 2" }}>Search<input className="fv-input" style={field} placeholder="Bill number, note, slip number" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
          {filtered && <Button variant="ghost" onClick={() => { setPreset("today"); setBox(""); setGroup(""); setPerson(""); setSearch(""); setPage(1); }}>Clear filters</Button>}
        </div>
      </Card>

      <Grid min={200} gap={14}>
        <Figure icon={<FaArrowDown />} color={COLOR.good} label="Came in" value={`+${formatRupees(s.came_in_paise)}`} hint="Sales, cash added, other outlets" />
        <Figure icon={<FaArrowUp />} color={COLOR.bad} label="Went out" value={`−${formatRupees(s.went_out_paise)}`} hint="Expenses, bank, cash taken out" />
        <Figure icon={<FaBalanceScale />} color={net >= 0 ? COLOR.good : COLOR.bad} label="Net for these days" value={`${net >= 0 ? "+" : "−"}${formatRupees(Math.abs(net))}`} hint="Came in minus went out" />
        <Figure icon={<FaExchangeAlt />} color={COLOR.way} label="Moved inside the outlet" value={formatRupees(s.moved_inside_paise)} hint="Between boxes, not counted twice" />
      </Grid>

      {check && (
        <div className={`fv-banner ${allGood ? "" : "fv-banner-warn"}`} role="status">
          {allGood ? `The book is intact. ${check.reduce((n, c) => n + c.entries, 0)} entries were checked one by one and none was changed.`
            : `Something does not add up: ${check.filter((c) => !c.ok).map((c) => `${ACCOUNT_NAME[c.account]}${c.first_bad_seq ? ` from entry ${c.first_bad_seq}` : ""}`).join(", ")}. Do not change anything and tell the owner.`}
        </div>
      )}
      {data.meta.window_limited && <div className="fv-banner" role="status">Only the newest 2,000 lines can be paged through. Pick a smaller date range to reach older ones.</div>}

      <Card pad="4px 0 0" style={{ overflow: "hidden" }}>
        {!data.data.length ? <div className="p-4"><EmptyState title="Nothing here" description={filtered ? "No line matches these filters." : "Every sale, expense and cash move shows up here with the reason and who did it."} /></div> : (
          <div className="table-responsive">
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 860 }}>
              <thead><tr><th style={th}>When</th><th style={th}>What</th><th style={th}>Details</th><th style={th}>Box</th><th style={th}>By</th><th style={{ ...th, textAlign: "right" }}>Amount</th><th style={{ ...th, textAlign: "right" }}>Box after</th><th style={th} /></tr></thead>
              <tbody>
                {days.map((d) => (
                  <Fragment key={d.date}>
                    <tr><td colSpan={8} style={{ padding: "10px 12px", fontSize: 13, fontWeight: 700, background: "rgba(127,127,127,0.07)", borderBottom: `1px solid ${COLOR.line}` }}>{dayHead(d.date, businessDate)}</td></tr>
                    {d.lines.map((l) => (
                      <tr key={l.id}>
                        <td style={{ ...td, whiteSpace: "nowrap", color: COLOR.mute, borderLeft: `4px solid ${l.reversed ? tint(COLOR.petty, 70) : l.reversal ? tint(COLOR.way, 70) : "transparent"}` }}>{timeOnly(l.at)}</td>
                        <td style={td}><Chip tone={tone(l)}>{l.title}</Chip></td>
                        <td style={{ ...td, maxWidth: 360 }}>
                          {l.expense ? (
                            <>
                              <div style={{ fontWeight: 600 }}>{l.expense.description ?? l.expense.category}</div>
                              <div style={{ fontSize: 13, color: COLOR.mute }}>{l.expense.category}{l.expense.paid_to ? ` · paid to ${l.expense.paid_to}` : ""}</div>
                              <div className="d-flex flex-wrap align-items-center gap-2" style={{ marginTop: 6 }}>
                                {l.reversed && <Chip tone="amber">{l.expense.status === "voided" ? "Cancelled, money put back below" : "Corrected, new line below"}</Chip>}
                                {l.reversal && <Chip tone="purple">Takes back the line above</Chip>}
                                {l.expense.files > 0 && canSeeExpenses && <ExpenseBills outletId={outletId} expenseId={l.expense.id} count={l.expense.files} />}
                                {canSeeExpenses && <Link href={`/expenses?open=${l.expense.id}`} style={{ fontSize: 13, fontWeight: 600 }}>{l.expense.label}</Link>}
                                {!canSeeExpenses && <span style={{ fontSize: 12.5, color: COLOR.mute }}>{l.expense.label}</span>}
                              </div>
                            </>
                          ) : (
                            <>
                              <div style={{ fontWeight: 600 }}>{l.bill ? `Bill ${l.bill.bill_number ?? "-"}` : l.detail ?? "-"}</div>
                              {l.bill && l.detail && <div style={{ fontSize: 13, color: COLOR.mute }}>{l.detail}</div>}
                              {l.reference && <div style={{ fontSize: 12.5, color: COLOR.mute }}>Slip no. {l.reference}</div>}
                              {l.reverses_id && <div style={{ fontSize: 12.5, color: COLOR.mute }}>Takes back an earlier entry</div>}
                            </>
                          )}
                        </td>
                        <td style={{ ...td, whiteSpace: "nowrap" }}>{BOX_NAME[l.box]}{l.register_name && <div style={{ fontSize: 12.5, color: COLOR.mute }}>{l.register_name}</div>}</td>
                        <td style={{ ...td, whiteSpace: "nowrap" }}>{l.by_name ?? <span style={{ color: COLOR.mute }}>Automatic</span>}</td>
                        <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap", fontWeight: 700, fontVariantNumeric: "tabular-nums", color: amountColor(l) }}>{amountText(l)}</td>
                        <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap", color: COLOR.mute, fontVariantNumeric: "tabular-nums" }}>{l.balance_after_paise === null ? "-" : <Money paise={l.balance_after_paise} />}</td>
                        <td style={{ ...td, textAlign: "right" }}>{canMove && l.can_reverse && <Button size="sm" variant="ghost" onClick={() => { setUndoError(null); setUndo(l); }}>Take back</Button>}</td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {data.meta.pages > 1 && <PagedControls page={page} pages={data.meta.pages} total={data.meta.total} limit={data.meta.limit} onPageChange={setPage} />}

      <Card pad="16px 20px" style={noteStyle}>
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div style={{ fontSize: 14 }}><strong>Nothing here can be edited or deleted.</strong> A mistake is fixed with a new line that points back at the old one.</div>
          <Button variant="secondary" size="sm" leftIcon={<FaShieldAlt />} onClick={() => void verify()} loading={busy}>Check the history</Button>
        </div>
      </Card>

      <ConfirmDialog open={!!undo} title="Take this entry back?" danger confirmLabel="Take it back" requireReason reasonLabel="Why are you taking it back?" submitting={busy} error={undoError}
        description={undo ? `"${undo.title}" of ${formatRupees(Math.abs(undo.amount_paise))} will be undone by a new entry. The first entry stays in the book.` : ""}
        onCancel={() => setUndo(null)}
        onConfirm={async ({ reason }) => {
          if (!undo?.ledger_id) return;
          setUndoError(null);
          const done = await run(() => api.reverse(undo.ledger_id as string, reason ?? ""), { silent: true, success: "Entry taken back", onError: (_m, e) => setUndoError(errText(e)) });
          if (done) { setUndo(null); onChanged(); }
        }} />
    </div>
  );
}
