"use client";

import { useCallback, useEffect, useState } from "react";
import type { CashApi, ShiftDetail, ShiftRow } from "../../lib/api/cashApi";
import { cleanCounts, type Counts, DENOMINATIONS, denominationTotalPaise, varianceVerdict } from "../../lib/cashText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import CountCard, { Seg } from "./CountCard";
import Denominations from "./Denominations";
import { errText, Money, RupeeInput, useRupees, when } from "./shared";
import { StackBar } from "./Charts";
import { Card, cardStyle, Chip, COLOR, errorStyle, Grid, H, Num, panel, Tab, td, th, tint } from "./ui";

const METHOD_COLOR: Record<string, string> = { cash: COLOR.good, upi: COLOR.way, card: "var(--accent)", wallet: COLOR.counter, store_credit: COLOR.petty, credit: COLOR.bad, other: COLOR.mute };
const METHOD_TEXT: Record<string, string> = { cash: "Cash", card: "Card", upi: "UPI", wallet: "Wallet", store_credit: "Store credit", other: "Other" };
const OPENED_FROM: Record<string, string> = { manual: "Typed by the cashier", zero: "Started from zero", float: "Float from the safe", carry: "Carried over from the last shift" };

const DiffChip = ({ paise, open }: { paise: number | null; open: boolean }) => {
  if (open) return <Chip tone="teal">Open</Chip>;
  if (paise === null) return <Chip>-</Chip>;
  if (paise === 0) return <Chip tone="green">Matched</Chip>;
  return <Chip tone={paise < 0 ? "red" : "amber"}>{paise < 0 ? "Short" : "Over"} {formatRupees(Math.abs(paise))}</Chip>;
};

type Quick = "open" | "today" | "week" | "diff" | "all";
const addDays = (ymd: string, n: number) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const MODES: Array<{ id: "personal" | "shared" | "single"; title: string; help: string }> = [
  { id: "personal", title: "Own drawer for each cashier", help: "Every cashier opens his own drawer and counts it at the end. A difference is his." },
  { id: "shared", title: "One shared drawer", help: "Many cashiers sell from one drawer. Each bill still shows who sold it. The difference belongs to the counter." },
  { id: "single", title: "Single counter", help: "One cashier, one drawer. Everything shows up as one counter with no extra steps." },
];

/** Every counter (drawer) of the outlet: what each cashier started with, sold, should hold, counted and moved to the safe. */
export default function CountersTab({ api, refreshKey, openId, onOpen, canClose, canReopen, onChanged, tolerance, businessDate, registers, drawerMode, canEditRules, goRules }: {
  api: CashApi; refreshKey: number; openId: string | null; onOpen: (id: string | null) => void; canClose: boolean; canReopen: boolean; onChanged: () => void; tolerance: number; businessDate: string; registers: number | null;
  drawerMode: "shared" | "personal"; canEditRules: boolean; goRules: () => void;
}) {
  const [rows, setRows] = useState<ShiftRow[] | null>(null);
  const [meta, setMeta] = useState({ pages: 1, total: 0, limit: 20 });
  const [page, setPage] = useState(1);
  const [quick, setQuick] = useState<Quick>("today");
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const q = quick === "open" ? { status: "open" } : quick === "today" ? { from: businessDate, to: businessDate } : quick === "week" ? { from: addDays(businessDate, -6), to: businessDate } : quick === "diff" ? { with_difference: true } : {};
      const r = await api.shifts({ page, limit: meta.limit, ...q });
      setRows((prev) => (JSON.stringify(prev) === JSON.stringify(r.data) ? prev : r.data)); setMeta((m) => ({ ...m, pages: r.meta.pages, total: r.meta.total })); setError(null);
    } catch (e) { setError(errText(e)); }
  }, [api, page, meta.limit, quick, businessDate]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Loading the counters..." />;
  const mode = registers === 1 ? "single" : drawerMode;
  return (
    <div className="d-flex flex-column gap-3">
      <Card pad="18px 22px">
        <H right={canEditRules ? <Button size="sm" variant="ghost" onClick={goRules}>Change in Rules</Button> : undefined}>How counters work at this outlet</H>
        <Grid min={260} gap={12}>
          {MODES.filter((m) => m.id !== "single" || registers === 1).filter((m) => registers !== 1 || m.id === "single").map((m) => (
            <div key={m.id} style={{ border: `${mode === m.id ? 2 : 1}px solid ${mode === m.id ? COLOR.safe : COLOR.line}`, borderRadius: 12, padding: "14px 16px", background: mode === m.id ? "var(--accent-soft)" : undefined }}>
              <div className="d-flex justify-content-between align-items-center gap-2"><strong>{m.title}</strong>{mode === m.id && <Chip tone="blue">In use</Chip>}</div>
              <div style={{ fontSize: 13.5, color: COLOR.mute, marginTop: 4 }}>{m.help}</div>
            </div>
          ))}
        </Grid>
      </Card>

      <div className="d-flex flex-wrap gap-2 align-items-center">
        {([["open", "Open now"], ["today", "Today"], ["week", "Last 7 days"], ["diff", "With a difference"], ["all", "Everything"]] as Array<[Quick, string]>).map(([v, label]) => (
          <Tab key={v} on={quick === v} onClick={() => { setQuick(v); setPage(1); }}>{label}</Tab>
        ))}
      </div>

      <Card pad="4px 0 0" style={{ overflow: "hidden" }}>
        {!rows.length ? <div className="p-4"><EmptyState title="No counters found" description="A counter shows here when a cashier opens a shift on it. Try another filter to see older ones." /></div> : (
          <div className="table-responsive">
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 900 }}>
              <thead><tr><th style={th}>Counter and cashier</th><th style={th}>Time</th><th style={{ ...th, textAlign: "right" }}>Started with</th><th style={{ ...th, textAlign: "right" }}>Sold, all methods</th><th style={{ ...th, textAlign: "right" }}>Cash it should hold</th><th style={{ ...th, textAlign: "right" }}>Counted</th><th style={th}>Result</th><th style={th} /></tr></thead>
              <tbody>
                {rows.map((s) => {
                  const isOpen = !s.closed_at; const forgotten = isOpen && !!s.business_date && s.business_date < businessDate;
                  return (
                    <tr key={s.id} onClick={() => onOpen(s.id)} style={{ cursor: "pointer", background: forgotten ? tint(COLOR.bad, 8) : undefined }}>
                      <td style={td}><div style={{ fontWeight: 700 }}>{s.register_name ?? "Counter"}</div><div style={{ fontSize: 13, color: COLOR.mute }}>{s.user_name ?? "-"}</div></td>
                      <td style={{ ...td, whiteSpace: "nowrap", color: COLOR.mute, fontSize: 13 }}>{when(s.opened_at)}<div>{isOpen ? "to now" : `to ${when(s.closed_at)}`}</div></td>
                      <td style={{ ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" }}><Money paise={s.opening_cash_paise} /></td>
                      <td style={{ ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" }}><Money paise={s.sales_total_paise} /><div style={{ fontSize: 12.5, color: COLOR.mute }}>{s.order_count} {s.order_count === 1 ? "bill" : "bills"}</div></td>
                      <td style={{ ...td, textAlign: "right", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}><Money paise={s.expected_cash_paise ?? s.opening_cash_paise} /></td>
                      <td style={{ ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{isOpen ? "-" : s.auto_closed ? <span style={{ color: COLOR.mute }}>not counted</span> : <Money paise={s.closing_cash_paise} />}</td>
                      <td style={td}>
                        {forgotten ? <Chip tone="red">Not closed since {s.business_date}</Chip> : <DiffChip paise={s.auto_closed ? 0 : s.variance_paise} open={isOpen} />}
                        {s.auto_closed && <div style={{ marginTop: 4 }}><Chip>Closed by itself</Chip></div>}
                        {s.forced_close && <div style={{ marginTop: 4 }}><Chip tone="amber">Closed by a manager</Chip></div>}
                        {s.reopen_count > 0 && <div style={{ fontSize: 12, color: COLOR.mute, marginTop: 4 }}>opened again {s.reopen_count}×</div>}
                      </td>
                      <td style={{ ...td, textAlign: "right" }}><Button size="sm" variant="ghost" onClick={() => onOpen(s.id)}>{isOpen && canClose ? "Open or close" : "Details"}</Button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {meta.pages > 1 && <PagedControls page={page} pages={meta.pages} total={meta.total} limit={meta.limit} onPageChange={setPage} />}
      {openId && <ShiftDialog api={api} id={openId} canClose={canClose} canReopen={canReopen} tolerance={tolerance} businessDate={businessDate} onClose={() => onOpen(null)} onChanged={() => { onChanged(); void load(); }} />}
    </div>
  );
}

const Row = ({ label, children, strong }: { label: string; children: React.ReactNode; strong?: boolean }) => (
  <div className="d-flex justify-content-between gap-3" style={{ padding: "9px 0", borderBottom: `1px solid ${COLOR.line}`, fontSize: 14.5 }}><span style={{ color: COLOR.mute }}>{label}</span><span className={strong ? "fw-bold" : "fw-semibold"} style={{ fontVariantNumeric: "tabular-nums", textAlign: "right" }}>{children}</span></div>
);

/** One shift from start to end: what was sold, how each customer paid, what was counted and every cash move. */
function ShiftDialog({ api, id, canClose, canReopen, tolerance, businessDate, onClose, onChanged }: { api: CashApi; id: string; canClose: boolean; canReopen: boolean; tolerance: number; businessDate: string; onClose: () => void; onChanged: () => void }) {
  const { busy, run } = useAction();
  const [s, setS] = useState<ShiftDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reopen, setReopen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [reopenError, setReopenError] = useState<string | null>(null);
  const load = useCallback(async () => { try { setS(await api.shift(id)); setError(null); } catch (e) { setError(errText(e)); } }, [api, id]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const closed = !!s?.closed_at;
  const verdict = s && closed && s.variance_paise !== null ? varianceVerdict(s.variance_paise, tolerance) : null;
  return (
    <Modal open onClose={onClose} size="lg" title={s ? `${s.register_name ?? "Counter"}, ${s.user_name ?? "cashier"}` : "Shift"} description={s ? `${when(s.opened_at)}${s.closed_at ? ` to ${when(s.closed_at)}` : ", still open"}` : undefined}
      footer={<>{canClose && s && !closed && <Button onClick={() => setClosing(true)}>Count and close this counter</Button>}{canReopen && closed && s?.business_date === businessDate && <Button variant="soft" onClick={() => { setReopenError(null); setReopen(true); }}>Open this shift again</Button>}{closed && s && s.business_date !== businessDate && <span className="text-secondary align-self-center" style={{ fontSize: "0.78rem" }}>A shift can only be opened again on the day it was worked.</span>}<Button variant="secondary" onClick={onClose}>Close</Button></>}>
      {error && !s ? <ErrorState message={error} onRetry={() => void load()} /> : !s ? <LoadingState label="Loading the shift..." /> : (
        <div className="d-flex flex-column gap-3">
          <div className="d-flex flex-wrap gap-2">
            <Chip tone={closed ? "grey" : "blue"}>{closed ? "Closed" : "Open"}</Chip>
            <Chip tone="grey">{OPENED_FROM[s.opening_source] ?? s.opening_source}</Chip>
            {s.auto_closed && <Chip tone="grey">Closed by itself at the auto-close time. Nobody counted it.</Chip>}
            {s.forced_close && <Chip tone="amber">Closed by {s.closed_by_name ?? "a manager"}, not the cashier</Chip>}
            {s.reopen_count > 0 && <Chip tone="amber">Opened again {s.reopen_count}×</Chip>}
          </div>
          {verdict && <div className={`fv-banner ${verdict.tone === "success" ? "" : "fv-banner-warn"}`} role="status">{verdict.text}</div>}
          <div className="row g-3">
            <div className="col-12 col-lg-6">
              <div style={{ ...cardStyle, overflow: "hidden", height: "100%" }}>
                <div style={{ background: "var(--hero-fill, linear-gradient(135deg, var(--accent), #0F1B2D))", color: "#fff", padding: "18px 22px" }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", opacity: 0.9 }}>The cash drawer should hold</div>
                  <Num size={36}><Money paise={s.expected_cash_paise} /></Num>
                  <div style={{ fontSize: 13.5, opacity: 0.9, marginTop: 2 }}>{s.closing_cash_paise === null ? "Not counted yet" : <>Counted <strong><Money paise={s.closing_cash_paise} /></strong>{s.variance_paise ? ` · ${s.variance_paise < 0 ? "short" : "extra"} ${formatRupees(Math.abs(s.variance_paise))}` : " · matches"}</>}</div>
                </div>
                <div style={{ padding: "8px 22px 14px" }}>
                  <Row label="Started with"><Money paise={s.opening_cash_paise} /></Row>
                  {s.opening_variance_paise !== 0 && <Row label="Different from what was left"><Money paise={s.opening_variance_paise} tone="bad" /></Row>}
                  <Row label="+ Cash sales, after change and refunds"><Money paise={(s.by_method.find((m) => m.method === "cash")?.taken_paise ?? 0) - (s.by_method.find((m) => m.method === "cash")?.refunded_paise ?? 0)} tone="good" /></Row>
                  {s.paid_in_paise > 0 && <Row label="+ Cash put in"><Money paise={s.paid_in_paise} tone="good" /></Row>}
                  {s.paid_out_paise > 0 && <Row label="− Paid out"><Money paise={s.paid_out_paise} tone="bad" /></Row>}
                  {s.drops_paise > 0 && <Row label="− Moved to the safe"><Money paise={s.drops_paise} tone="bad" /></Row>}
                  {s.expenses_paise > 0 && <Row label="− Expenses paid"><Money paise={s.expenses_paise} tone="bad" /></Row>}
                  {closed && <Row label="Went to the safe"><Money paise={s.deposited_paise} /></Row>}
                  {closed && s.retained_paise > 0 && <Row label="Stayed in the drawer"><Money paise={s.retained_paise} /></Row>}
                </div>
              </div>
            </div>
            <div className="col-12 col-lg-6">
              <div style={{ ...cardStyle, padding: "18px 22px", height: "100%" }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: COLOR.mute }}>What was sold</div>
                <div className="d-flex align-items-baseline justify-content-between gap-2 mt-1"><Num size={30}><Money paise={s.sales_total_paise} /></Num><span style={{ color: COLOR.mute, fontSize: 14 }}>{s.order_count} {s.order_count === 1 ? "bill" : "bills"}</span></div>
                <div className="mt-2 mb-2"><StackBar max={s.sales_total_paise} height={12} parts={s.by_method.map((m) => ({ key: m.method, label: METHOD_TEXT[m.method] ?? m.method, value: m.taken_paise ?? 0, color: METHOD_COLOR[m.method] ?? COLOR.mute }))} /></div>
                {s.by_method.filter((m) => m.count > 0 || (m.taken_paise ?? 0) > 0).map((m) => (
                  <div key={m.method} className="d-flex align-items-center justify-content-between gap-3" style={{ padding: "8px 0", borderTop: `1px solid ${COLOR.line}`, fontSize: 14.5 }}>
                    <span className="d-flex align-items-center gap-2"><span style={{ width: 11, height: 11, borderRadius: 4, background: METHOD_COLOR[m.method] ?? COLOR.mute }} />{METHOD_TEXT[m.method] ?? m.method} <span style={{ color: COLOR.mute }}>· {m.count}</span></span>
                    <span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}><Money paise={m.taken_paise} />{!!m.refunded_paise && <span style={{ color: COLOR.mute, fontWeight: 400 }}> · refunded <Money paise={m.refunded_paise} /></span>}</span>
                  </div>
                ))}
                {!!s.change_given_paise && <Row label="Change given back (already taken off cash)"><Money paise={s.change_given_paise} /></Row>}
                <div style={{ fontSize: 12.5, color: COLOR.mute, marginTop: 10 }}>UPI, card and wallet money does not go into the drawer. It is shown here so the day&apos;s sales add up.</div>
              </div>
            </div>
          </div>

          {(s.variance_note || s.opening_note || s.last_reopen_reason) && (
            <div className="p-3" style={panel}>
              <div className="fw-bold mb-1">Notes</div>
              {s.opening_note && <p className="mb-1"><span className="text-secondary">At opening: </span>{s.opening_note}</p>}
              {s.variance_note && <p className="mb-1"><span className="text-secondary">At closing: </span>{s.variance_note}</p>}
              {s.last_reopen_reason && <p className="mb-0"><span className="text-secondary">Opened again by {s.last_reopened_by_name ?? "a manager"}: </span>{s.last_reopen_reason}</p>}
            </div>
          )}

          {s.counts.length > 0 && (
            <div className="p-3" style={panel}>
              <div className="fw-bold mb-2">Counts</div>
              {s.counts.map((c) => (
                <div key={c.id} className="py-1 border-top" style={{ fontSize: "0.88rem" }}>
                  <div className="d-flex justify-content-between"><span>Count {c.attempt}{c.is_close ? " (final)" : ""} by {c.counted_by_name ?? "-"}, {when(c.created_at)}</span><Money paise={c.counted_paise} strong /></div>
                  {c.reason && <div className="text-secondary">Why again: {c.reason}</div>}
                  {c.denominations && Object.keys(c.denominations).length > 0 && (
                    <div className="text-secondary">{DENOMINATIONS.filter((d) => c.denominations?.[String(d)]).map((d) => `₹${d} × ${c.denominations?.[String(d)]}`).join("  ·  ")}</div>
                  )}
                </div>
              ))}
            </div>
          )}

          {(s.movements.length > 0 || s.ledger.length > 0) && (
            <div className="p-3" style={panel}>
              <div className="fw-bold mb-2">Cash moved during this shift</div>
              {s.movements.map((m) => (
                <div key={m.id} className="d-flex justify-content-between gap-2 py-1 border-top" style={{ fontSize: "0.88rem" }}>
                  <span>{{ paid_in: "Cash put in", paid_out: "Paid out", drop: "Moved to the safe", expense: "Expense" }[m.kind]}: {m.reason}<span className="text-secondary"> · {m.created_by_name ?? "-"}, {when(m.created_at)}</span></span>
                  <Money paise={m.amount_paise} strong />
                </div>
              ))}
              {s.ledger.map((l) => (
                <div key={l.id} className="d-flex justify-content-between gap-2 py-1 border-top" style={{ fontSize: "0.88rem" }}>
                  <span>{l.kind_label}<span className="text-secondary"> · {l.reason}</span></span>
                  <Money paise={Math.abs(l.amount_paise)} tone={l.amount_paise > 0 ? "good" : "bad"} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {closing && s && <CloseForDialog api={api} shift={s} onClose={() => setClosing(false)} onDone={() => { setClosing(false); onChanged(); void load(); }} />}
      <ConfirmDialog open={reopen} title="Open this shift again?" confirmLabel="Open it again" requireReason reasonLabel="Why is it being opened again?" submitting={busy} error={reopenError}
        description="The cashier can then correct the count. What already went to the safe is taken back by a new entry, and the first count stays in the history."
        onCancel={() => setReopen(false)}
        onConfirm={async ({ reason }) => {
          setReopenError(null);
          const done = await run(() => api.reopenShift(id, reason ?? ""), { silent: true, success: "Shift opened again", onError: (_m, e) => setReopenError(errText(e)) });
          if (done) { setReopen(false); onChanged(); void load(); }
        }} />
    </Modal>
  );
}

/** A manager counts the drawer and closes it for a cashier who has gone home or forgot. */
function CloseForDialog({ api, shift, onClose, onDone }: { api: CashApi; shift: ShiftDetail; onClose: () => void; onDone: () => void }) {
  const { busy, run } = useAction();
  const amount = useRupees();
  const [useNotes, setUseNotes] = useState(false);
  const [notes, setNotes] = useState<Counts>({});
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const counted = useNotes ? denominationTotalPaise(notes) : amount.paise;
  const ready = counted !== null && !amount.invalid;
  const submit = async () => {
    setError(null);
    const r = await run(() => api.closeShift(shift.id, { ...(useNotes ? { denominations: cleanCounts(notes) } : { closing_cash_paise: counted as number }), note: note.trim() || undefined }), {
      silent: true, success: "The counter is closed", onError: (_m, e) => setError(errText(e)),
    });
    if (r) onDone();
  };
  return (
    <Modal open onClose={onClose} size="md" title={`Close ${shift.register_name ?? "the counter"}`} description={`${shift.user_name ?? "The cashier"} did not close it. Count the cash in the drawer and close it for them. The cash goes to the safe and your name is kept as the one who closed it.`}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={!ready || busy}>Close the counter</Button></>}>
      <div className="d-flex flex-column gap-3">
        {error && <div role="alert" style={errorStyle}>{error}</div>}
        <CountCard title={`${shift.register_name ?? "Counter"} drawer`} expected={shift.expected_cash_paise} counted={counted} />
        <Seg label="How to count" value={useNotes ? "notes" : "total"} onChange={(v) => setUseNotes(v === "notes")} options={[{ value: "total", label: "Type the total" }, { value: "notes", label: "Count notes and coins" }]} />
        {useNotes ? <Denominations value={notes} onChange={setNotes} hideTotal /> : (
          <FormField label="Cash counted in the drawer" required error={amount.invalid ? "Type an amount like 12500" : null}>{(p) => <RupeeInput {...p} value={amount.text} onChange={amount.setText} invalid={amount.invalid} autoFocus />}</FormField>
        )}
        <FormField label="Note" optional hint="If the count is different from what the drawer should hold, say why.">{(p) => <input {...p} className="fv-input" value={note} maxLength={400} onChange={(e) => setNote(e.target.value)} />}</FormField>
      </div>
    </Modal>
  );
}
