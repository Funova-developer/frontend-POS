"use client";

import { useCallback, useEffect, useState } from "react";
import type { CashApi, ShiftDetail, ShiftRow } from "../../lib/api/cashApi";
import { DENOMINATIONS, varianceVerdict } from "../../lib/cashText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import { errText, Money, when } from "./shared";

const METHOD_TEXT: Record<string, string> = { cash: "Cash", card: "Card", upi: "UPI", wallet: "Wallet", store_credit: "Store credit", other: "Other" };
const OPENED_FROM: Record<string, string> = { manual: "Typed by the cashier", zero: "Started from zero", float: "Float from the safe", carry: "Carried over from the last shift" };

const DiffChip = ({ paise, open }: { paise: number | null; open: boolean }) => {
  if (open) return <StatusChip tone="info">Open</StatusChip>;
  if (paise === null) return <StatusChip tone="neutral">-</StatusChip>;
  if (paise === 0) return <StatusChip tone="success">Matches</StatusChip>;
  return <StatusChip tone={paise < 0 ? "danger" : "warning"}>{paise < 0 ? "Short" : "Over"} {formatRupees(Math.abs(paise))}</StatusChip>;
};

/** Every shift of the outlet, today's and old ones, with what each cashier sold and counted. */
export default function ShiftsTab({ api, refreshKey, openId, onOpen, canReopen, onChanged, tolerance }: {
  api: CashApi; refreshKey: number; openId: string | null; onOpen: (id: string | null) => void; canReopen: boolean; onChanged: () => void; tolerance: number;
}) {
  const [rows, setRows] = useState<ShiftRow[] | null>(null);
  const [meta, setMeta] = useState({ pages: 1, total: 0, limit: 20 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState(""); const [diff, setDiff] = useState(false);
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await api.shifts({ page, limit: meta.limit, status: status || undefined, with_difference: diff || undefined, from: from || undefined, to: to || undefined });
      setRows(r.data); setMeta((m) => ({ ...m, pages: r.meta.pages, total: r.meta.total })); setError(null);
    } catch (e) { setError(errText(e)); }
  }, [api, page, meta.limit, status, diff, from, to]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Loading the shifts..." />;
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap gap-2 align-items-end">
        <div style={{ width: 170 }}><Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }} aria-label="Status" options={[{ value: "", label: "Open and closed" }, { value: "open", label: "Open now" }, { value: "closed", label: "Closed" }]} /></div>
        <label className="d-flex flex-column text-secondary" style={{ fontSize: "0.75rem" }}>From<input type="date" className="fv-input" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label>
        <label className="d-flex flex-column text-secondary" style={{ fontSize: "0.75rem" }}>To<input type="date" className="fv-input" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label>
        <button type="button" className={`pos-pill ${diff ? "active" : ""}`} aria-pressed={diff} onClick={() => { setDiff((d) => !d); setPage(1); }}>Only shifts with a difference</button>
      </div>
      {!rows.length ? <EmptyState title="No shifts found" description="A shift is made when a cashier opens a counter. Change the filters to see older ones." /> : (
        <div className="table-responsive">
          <table className="pos-table w-100">
            <thead><tr><th>Counter</th><th>Cashier</th><th>Opened</th><th className="text-end">Should hold</th><th className="text-end">Counted</th><th>Result</th><th /></tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <td className="fw-semibold">{s.register_name ?? "Counter"}{s.forced_close && <div><StatusChip tone="warning">Closed by a manager</StatusChip></div>}</td>
                  <td>{s.user_name ?? "-"}</td>
                  <td className="text-secondary text-nowrap">{when(s.opened_at)}{s.closed_at && <div style={{ fontSize: "0.78rem" }}>closed {when(s.closed_at)}</div>}</td>
                  <td className="text-end"><Money paise={s.expected_cash_paise} /></td>
                  <td className="text-end"><Money paise={s.closing_cash_paise} /></td>
                  <td><DiffChip paise={s.variance_paise} open={!s.closed_at} />{s.reopen_count > 0 && <div className="text-secondary" style={{ fontSize: "0.75rem" }}>opened again {s.reopen_count}×</div>}</td>
                  <td className="text-end"><Button size="sm" variant="ghost" onClick={() => onOpen(s.id)}>Details</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {meta.pages > 1 && <PagedControls page={page} pages={meta.pages} total={meta.total} limit={meta.limit} onPageChange={setPage} />}
      {openId && <ShiftDialog api={api} id={openId} canReopen={canReopen} tolerance={tolerance} onClose={() => onOpen(null)} onChanged={() => { onChanged(); void load(); }} />}
    </div>
  );
}

const Row = ({ label, children, strong }: { label: string; children: React.ReactNode; strong?: boolean }) => (
  <div className="d-flex justify-content-between gap-3 py-1"><span className="text-secondary">{label}</span><span className={strong ? "fw-bold" : "fw-semibold"} style={{ fontVariantNumeric: "tabular-nums", textAlign: "right" }}>{children}</span></div>
);

/** One shift from start to end: what was sold, how each customer paid, what was counted and every cash move. */
function ShiftDialog({ api, id, canReopen, tolerance, onClose, onChanged }: { api: CashApi; id: string; canReopen: boolean; tolerance: number; onClose: () => void; onChanged: () => void }) {
  const { busy, run } = useAction();
  const [s, setS] = useState<ShiftDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reopen, setReopen] = useState(false);
  const [reopenError, setReopenError] = useState<string | null>(null);
  const load = useCallback(async () => { try { setS(await api.shift(id)); setError(null); } catch (e) { setError(errText(e)); } }, [api, id]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const closed = !!s?.closed_at;
  const verdict = s && closed && s.variance_paise !== null ? varianceVerdict(s.variance_paise, tolerance) : null;
  return (
    <Modal open onClose={onClose} size="lg" title={s ? `${s.register_name ?? "Counter"}, ${s.user_name ?? "cashier"}` : "Shift"} description={s ? `${when(s.opened_at)}${s.closed_at ? ` to ${when(s.closed_at)}` : ", still open"}` : undefined}
      footer={<>{canReopen && closed && <Button variant="soft" onClick={() => { setReopenError(null); setReopen(true); }}>Open this shift again</Button>}<Button variant="secondary" onClick={onClose}>Close</Button></>}>
      {error && !s ? <ErrorState message={error} onRetry={() => void load()} /> : !s ? <LoadingState label="Loading the shift..." /> : (
        <div className="d-flex flex-column gap-3">
          <div className="d-flex flex-wrap gap-2">
            <StatusChip tone={closed ? "neutral" : "info"}>{closed ? "Closed" : "Open"}</StatusChip>
            <StatusChip tone="neutral">{OPENED_FROM[s.opening_source] ?? s.opening_source}</StatusChip>
            {s.forced_close && <StatusChip tone="warning">Closed by {s.closed_by_name ?? "a manager"}, not the cashier</StatusChip>}
            {s.reopen_count > 0 && <StatusChip tone="warning">Opened again {s.reopen_count}×</StatusChip>}
          </div>
          {verdict && <div className={`fv-banner ${verdict.tone === "success" ? "" : "fv-banner-warn"}`} role="status">{verdict.text}</div>}
          <div className="row g-3">
            <div className="col-12 col-md-6">
              <div className="pos-surface-muted rounded-3 p-3 h-100">
                <div className="fw-bold mb-1">The cash drawer</div>
                <Row label="Started with"><Money paise={s.opening_cash_paise} /></Row>
                {s.opening_variance_paise !== 0 && <Row label="Different from what was left"><Money paise={s.opening_variance_paise} tone="bad" /></Row>}
                <Row label="Cash sales, after change and refunds"><Money paise={(s.by_method.find((m) => m.method === "cash")?.taken_paise ?? 0) - (s.by_method.find((m) => m.method === "cash")?.refunded_paise ?? 0)} /></Row>
                {s.paid_in_paise > 0 && <Row label="Cash put in"><Money paise={s.paid_in_paise} /></Row>}
                {s.paid_out_paise > 0 && <Row label="Paid out"><Money paise={s.paid_out_paise} /></Row>}
                {s.drops_paise > 0 && <Row label="Moved to the safe"><Money paise={s.drops_paise} /></Row>}
                {s.expenses_paise > 0 && <Row label="Expenses paid"><Money paise={s.expenses_paise} /></Row>}
                <hr className="my-2" />
                <Row label="Should hold" strong><Money paise={s.expected_cash_paise} strong /></Row>
                <Row label="Counted" strong><Money paise={s.closing_cash_paise} strong /></Row>
                {closed && <Row label="Went to the safe"><Money paise={s.deposited_paise} /></Row>}
                {closed && s.retained_paise > 0 && <Row label="Stayed in the drawer"><Money paise={s.retained_paise} /></Row>}
              </div>
            </div>
            <div className="col-12 col-md-6">
              <div className="pos-surface-muted rounded-3 p-3 h-100">
                <div className="fw-bold mb-1">What was sold</div>
                <Row label={`${s.order_count} ${s.order_count === 1 ? "bill" : "bills"}`} strong><Money paise={s.sales_total_paise} strong /></Row>
                {s.by_method.map((m) => (
                  <Row key={m.method} label={`${METHOD_TEXT[m.method] ?? m.method} (${m.count})`}>
                    <Money paise={m.taken_paise} />{!!m.refunded_paise && <span className="text-secondary fw-normal"> · refunded <Money paise={m.refunded_paise} /></span>}
                  </Row>
                ))}
                {!!s.change_given_paise && <Row label="Change given back (already taken off cash)"><Money paise={s.change_given_paise} /></Row>}
                <div className="text-secondary mt-2" style={{ fontSize: "0.78rem" }}>UPI, card and wallet money does not go into the drawer. It is shown here so the day&apos;s sales add up.</div>
              </div>
            </div>
          </div>

          {(s.variance_note || s.opening_note || s.last_reopen_reason) && (
            <div className="pos-surface-muted rounded-3 p-3">
              <div className="fw-bold mb-1">Notes</div>
              {s.opening_note && <p className="mb-1"><span className="text-secondary">At opening: </span>{s.opening_note}</p>}
              {s.variance_note && <p className="mb-1"><span className="text-secondary">At closing: </span>{s.variance_note}</p>}
              {s.last_reopen_reason && <p className="mb-0"><span className="text-secondary">Opened again by {s.last_reopened_by_name ?? "a manager"}: </span>{s.last_reopen_reason}</p>}
            </div>
          )}

          {s.counts.length > 0 && (
            <div className="pos-surface-muted rounded-3 p-3">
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
            <div className="pos-surface-muted rounded-3 p-3">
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
