"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FaArrowDown, FaArrowUp, FaExchangeAlt, FaShieldAlt } from "react-icons/fa";
import type { BookBox, BookGroup, BookLine, BookPage, CashApi, VerifyRow } from "../../lib/api/cashApi";
import { ACCOUNT_NAME } from "../../lib/cashText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import { errText, Money, Pill, when } from "./shared";

const BOX_NAME: Record<BookBox, string> = { safe: "Safe", petty: "Petty box", counter: "Counter" };
const GROUPS: { value: "" | BookGroup; label: string }[] = [
  { value: "", label: "Everything" }, { value: "sales", label: "Cash sales" }, { value: "expenses", label: "Expenses" }, { value: "bank", label: "Bank" },
  { value: "moves", label: "Moved between boxes" }, { value: "handovers", label: "Other outlets" }, { value: "corrections", label: "Corrections" }, { value: "other", label: "Cash added or taken out" },
];

/** One line of the cash book. `compact` is the short form used on the Today screen. */
export function LineRow({ l, compact, onTakeBack }: { l: BookLine; compact?: boolean; onTakeBack?: (l: BookLine) => void }) {
  const inside = l.effect === "inside"; const inn = l.effect === "in";
  const color = inside ? "#7A4FE0" : inn ? "#067647" : "#b42318";
  const Icon = inside ? FaExchangeAlt : inn ? FaArrowDown : FaArrowUp;
  return (
    <div className="d-flex align-items-center gap-3 py-2" style={{ borderTop: "1px solid var(--border-color)" }}>
      <span className="d-flex align-items-center justify-content-center rounded-circle flex-none" style={{ width: compact ? 30 : 38, height: compact ? 30 : 38, background: `${color}1f`, color, flex: "none" }}><Icon size={compact ? 11 : 13} /></span>
      <div className="flex-grow-1" style={{ minWidth: 0 }}>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <span className="fw-semibold">{l.title}</span>
          {l.bill && <StatusChip tone="info">Bill {l.bill.bill_number ?? "-"}</StatusChip>}
          {l.expense && <StatusChip tone="neutral">{l.expense.category}</StatusChip>}
          {l.reverses_id && <StatusChip tone="neutral">Takes back an entry</StatusChip>}
        </div>
        {(l.detail || l.expense?.paid_to) && <div className="text-secondary text-truncate" style={{ fontSize: "0.82rem" }}>{l.detail}{l.expense?.paid_to ? ` · paid to ${l.expense.paid_to}` : ""}{l.reference ? ` · slip ${l.reference}` : ""}</div>}
        <div className="text-secondary" style={{ fontSize: "0.78rem" }}>
          {when(l.at)} · {l.by_name ?? "Automatic"}{l.register_name ? ` · ${l.register_name}` : ""} · {BOX_NAME[l.box]}
        </div>
      </div>
      <div className="text-end flex-none" style={{ flex: "none" }}>
        <div className="fw-bold text-nowrap" style={{ color, fontVariantNumeric: "tabular-nums" }}>{inside ? "⇄ " : l.amount_paise > 0 ? "+" : "−"}{formatRupees(Math.abs(l.amount_paise))}</div>
        {!compact && l.balance_after_paise !== null && <div className="text-secondary text-nowrap" style={{ fontSize: "0.75rem" }}>{BOX_NAME[l.box]} now <Money paise={l.balance_after_paise} /></div>}
        {!compact && onTakeBack && l.can_reverse && <Button size="sm" variant="ghost" onClick={() => onTakeBack(l)}>Take back</Button>}
      </div>
    </div>
  );
}

const addDays = (ymd: string, n: number) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
type Preset = "today" | "yesterday" | "week" | "month" | "all" | "custom";

/** Everything that happened to the cash: sales, expenses, bank, moves between boxes, other outlets. Who did it, which bill, where the money went. Nothing here can be edited or deleted. */
export default function BookTab({ api, refreshKey, pettyOn, canMove, canSeeExpenses = false, businessDate, onChanged }: {
  api: CashApi; refreshKey: number; pettyOn: boolean; canMove: boolean; canSeeExpenses?: boolean; businessDate: string; onChanged: () => void;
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

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap gap-2 align-items-center">
        {(["today", "yesterday", "week", "month", "all", "custom"] as Preset[]).map((p) => (
          <Pill key={p} on={preset === p} onClick={() => pick(setPreset)(p)}>{{ today: "Today", yesterday: "Yesterday", week: "Last 7 days", month: "This month", all: "All time", custom: "Pick dates" }[p]}</Pill>
        ))}
        {preset === "custom" && (
          <>
            <input type="date" className="fv-input" style={{ width: 160 }} aria-label="From" value={from} max={to || undefined} onChange={(e) => pick(setFrom)(e.target.value)} />
            <input type="date" className="fv-input" style={{ width: 160 }} aria-label="To" value={to} min={from || undefined} onChange={(e) => pick(setTo)(e.target.value)} />
          </>
        )}
        <div className="ms-auto"><Button variant="secondary" size="sm" leftIcon={<FaShieldAlt />} onClick={() => void verify()} loading={busy}>Check the book</Button></div>
      </div>

      <div className="d-flex flex-wrap gap-2 align-items-center">
        <Pill on={box === ""} onClick={() => pick(setBox)("")}>All money</Pill>
        <Pill on={box === "safe"} onClick={() => pick(setBox)("safe")}>{ACCOUNT_NAME.main}</Pill>
        {pettyOn && <Pill on={box === "petty"} onClick={() => pick(setBox)("petty")}>{ACCOUNT_NAME.petty}</Pill>}
        <Pill on={box === "counter"} onClick={() => pick(setBox)("counter")}>Counters</Pill>
        <span className="mx-1" style={{ width: 1, height: 22, background: "var(--border-color)" }} />
        <input className="fv-input" style={{ width: 170 }} placeholder="Who did it" aria-label="Who did it" value={person} onChange={(e) => setPerson(e.target.value)} />
        <input className="fv-input" style={{ width: 240 }} placeholder="Bill number, reason, slip" aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
        {filtered && <Button size="sm" variant="ghost" onClick={() => { setPreset("today"); setBox(""); setGroup(""); setPerson(""); setSearch(""); setPage(1); }}>Clear</Button>}
      </div>
      <div className="d-flex flex-wrap gap-2">
        {GROUPS.filter((g) => !(g.value === "sales" && box && box !== "counter")).map((g) => <Pill key={g.value} on={group === g.value} onClick={() => pick(setGroup)(g.value)}>{g.label}</Pill>)}
      </div>

      <div className="row g-2">
        {[{ label: "Came in", v: s.came_in_paise, tone: "good" as const }, { label: "Went out", v: s.went_out_paise, tone: "bad" as const }, { label: "Cash sales", v: s.cash_sales_paise, tone: undefined }, { label: "Moved between boxes", v: s.moved_inside_paise, tone: undefined }].map((x) => (
          <div key={x.label} className="col-6 col-lg-3"><div className="pos-surface-muted rounded-3 p-3 h-100"><div className="text-secondary" style={{ fontSize: "0.8rem" }}>{x.label}</div><div className="fw-bold" style={{ fontSize: "1.35rem", fontVariantNumeric: "tabular-nums" }}><Money paise={x.v} tone={x.tone} /></div></div></div>
        ))}
      </div>
      <div className="text-secondary" style={{ fontSize: "0.78rem", marginTop: -6 }}>Cash that only moves between the counter, the safe and the petty box is shown apart, so the same money is never counted twice. {s.lines} {s.lines === 1 ? "line" : "lines"} match.</div>

      {check && (
        <div className={`fv-banner ${allGood ? "" : "fv-banner-warn"}`} role="status">
          {allGood ? `The book is intact. ${check.reduce((n, c) => n + c.entries, 0)} entries were checked one by one and none was changed.`
            : `Something does not add up: ${check.filter((c) => !c.ok).map((c) => `${ACCOUNT_NAME[c.account]}${c.first_bad_seq ? ` from entry ${c.first_bad_seq}` : ""}`).join(", ")}. Do not change anything and tell the owner.`}
        </div>
      )}
      {data.meta.window_limited && <div className="fv-banner" role="status">Only the newest 2,000 lines can be paged through. Pick a smaller date range to reach older ones.</div>}

      {!data.data.length ? <EmptyState title="Nothing here" description={filtered ? "No line matches these filters." : "Every sale, expense and cash move shows up here with the reason and who did it."} /> : (
        <div className="pos-surface px-3 px-md-4 pb-2">
          {data.data.map((l) => (
            <div key={l.id}>
              <LineRow l={l} onTakeBack={canMove ? (x) => { setUndoError(null); setUndo(x); } : undefined} />
              {l.expense && canSeeExpenses && <div className="text-end" style={{ marginTop: -6, fontSize: "0.78rem" }}><Link href={`/expenses?open=${l.expense.id}`}>Open expense {l.expense.no}</Link></div>}
            </div>
          ))}
        </div>
      )}
      {data.meta.pages > 1 && <PagedControls page={page} pages={data.meta.pages} total={data.meta.total} limit={data.meta.limit} onPageChange={setPage} />}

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
