"use client";

import { useCallback, useEffect, useState } from "react";
import { FaLock, FaLockOpen } from "react-icons/fa";
import type { CashApi, DayDoc } from "../../lib/api/cashApi";
import { cleanCounts, type Counts, dayText, denominationTotalPaise, todayYmd } from "../../lib/cashText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import StatusChip from "../ui/StatusChip";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import Denominations from "./Denominations";
import { errText, Money, RupeeInput, Stat, useRupees, when } from "./shared";

const Diff = ({ paise }: { paise: number | null }) => paise === null ? <span>-</span> : paise === 0 ? <StatusChip tone="success">Matches</StatusChip> : <StatusChip tone={paise < 0 ? "danger" : "warning"}>{paise < 0 ? "Short" : "Over"} {formatRupees(Math.abs(paise))}</StatusChip>;

/** The end of the business day: count the safe and the petty box, compare with the book, and lock the day. */
export default function DayTab({ api, refreshKey, onChanged, canClose, canReopen, pettyOn, businessDate }: {
  api: CashApi; refreshKey: number; onChanged: () => void; canClose: boolean; canReopen: boolean; pettyOn: boolean; businessDate: string;
}) {
  const [date, setDate] = useState(businessDate);
  const [d, setD] = useState<DayDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [reopen, setReopen] = useState(false);
  const [reopenError, setReopenError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const load = useCallback(async () => { try { setD(await api.day(date)); setError(null); } catch (e) { setError(errText(e)); } }, [api, date]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  if (error && !d) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!d) return <LoadingState label="Loading the day..." />;
  const closed = d.status === "closed";
  const isCurrent = date === businessDate;
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-end justify-content-between gap-2">
        <div className="d-flex align-items-end gap-2">
          <label className="d-flex flex-column text-secondary" style={{ fontSize: "0.75rem" }}>Day<input type="date" className="fv-input" value={date} max={todayYmd()} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
          {!isCurrent && <Button size="sm" variant="ghost" onClick={() => setDate(businessDate)}>Back to today</Button>}
        </div>
        <div className="d-flex align-items-center gap-2">
          <StatusChip tone={closed ? "neutral" : "success"}>{closed ? "Closed" : "Open"}</StatusChip>
          {!closed && canClose && <Button leftIcon={<FaLock />} onClick={() => setClosing(true)}>Close this day</Button>}
          {closed && canReopen && <Button leftIcon={<FaLockOpen />} variant="soft" onClick={() => { setReopenError(null); setReopen(true); }}>Open this day again</Button>}
        </div>
      </div>
      <div className="fw-bold" style={{ fontSize: "1.05rem" }}>{dayText(d.business_date)}</div>

      <div className="row g-3">
        <div className="col-6 col-lg-3"><Stat icon={<FaLockOpen />} label="Safe at the start" value={<Money paise={d.opening_main_paise} />} /></div>
        <div className="col-6 col-lg-3"><Stat icon={<FaLockOpen />} label="Came in" value={<Money paise={d.came_in_paise} tone="good" />} /></div>
        <div className="col-6 col-lg-3"><Stat icon={<FaLockOpen />} label="Went out" value={<Money paise={d.went_out_paise} tone="bad" />} /></div>
        <div className="col-6 col-lg-3"><Stat icon={<FaLockOpen />} label={closed ? "Book at closing" : "Book says now"} value={<Money paise={closed ? d.book_main_paise : d.book_now_main_paise} />} hint={`${d.entries} entries`} /></div>
      </div>

      <div className="pos-surface-muted rounded-3 p-3">
        <div className="fw-bold mb-2">Shifts of the day</div>
        <div className="d-flex flex-wrap gap-3">
          <span><strong>{d.shifts_closed}</strong> closed</span>
          <span style={{ color: d.shifts_open ? "#b54708" : undefined }}><strong>{d.shifts_open}</strong> still open</span>
          <span style={{ color: d.shifts_with_difference ? "#b42318" : undefined }}><strong>{d.shifts_with_difference}</strong> with a difference</span>
        </div>
        {!closed && d.shifts_open > 0 && <p className="text-secondary mt-2 mb-0" style={{ fontSize: "0.85rem" }}>Every shift must be closed before the day can be closed.</p>}
      </div>

      {closed && (
        <div className="pos-surface-muted rounded-3 p-3">
          <div className="fw-bold mb-2">How the day was closed</div>
          <div className="table-responsive">
            <table className="pos-table w-100">
              <thead><tr><th>Box</th><th className="text-end">Book said</th><th className="text-end">Counted</th><th>Result</th></tr></thead>
              <tbody>
                <tr><td className="fw-semibold">Safe</td><td className="text-end"><Money paise={d.book_main_paise} /></td><td className="text-end"><Money paise={d.counted_main_paise} strong /></td><td><Diff paise={d.variance_main_paise} /></td></tr>
                {pettyOn && <tr><td className="fw-semibold">Petty box</td><td className="text-end"><Money paise={d.book_petty_paise} /></td><td className="text-end"><Money paise={d.counted_petty_paise} strong /></td><td><Diff paise={d.variance_petty_paise} /></td></tr>}
              </tbody>
            </table>
          </div>
          <p className="mb-0 mt-2 text-secondary" style={{ fontSize: "0.85rem" }}>Closed by {d.closed_by_name ?? "-"} on {when(d.closed_at)}.{d.note ? ` Note: ${d.note}` : ""}</p>
        </div>
      )}

      {d.events.length > 0 && (
        <div className="pos-surface-muted rounded-3 p-3">
          <div className="fw-bold mb-2">What happened to this day</div>
          {d.events.map((e, i) => (
            <div key={i} className="py-1 border-top" style={{ fontSize: "0.88rem" }}>
              <strong>{e.kind === "closed" ? "Closed" : "Opened again"}</strong> by {e.by_name ?? "-"}, {when(e.at)}{e.reason ? <span className="text-secondary">: {e.reason}</span> : null}
            </div>
          ))}
        </div>
      )}

      {closing && <CloseDialog api={api} d={d} pettyOn={pettyOn} onClose={() => setClosing(false)} onDone={() => { onChanged(); void load(); }} />}
      <ConfirmDialog open={reopen} title="Open this day again?" confirmLabel="Open the day" requireReason reasonLabel="Why?" submitting={busy} error={reopenError}
        description="Cash can then move on this day again. You will have to close it again. The first closing stays in the history."
        onCancel={() => setReopen(false)}
        onConfirm={async ({ reason }) => {
          setReopenError(null);
          const ok = await run(() => api.reopenDay(d.business_date, reason ?? ""), { silent: true, success: "The day is open again", onError: (_m, e) => setReopenError(errText(e)) });
          if (ok) { setReopen(false); onChanged(); void load(); }
        }} />
    </div>
  );
}

function CloseDialog({ api, d, pettyOn, onClose, onDone }: { api: CashApi; d: DayDoc; pettyOn: boolean; onClose: () => void; onDone: () => void }) {
  const { busy, run } = useAction();
  const main = useRupees(); const petty = useRupees();
  const [useNotes, setUseNotes] = useState(false);
  const [mainNotes, setMainNotes] = useState<Counts>({}); const [pettyNotes, setPettyNotes] = useState<Counts>({});
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mainPaise = useNotes ? denominationTotalPaise(mainNotes) : main.paise;
  const pettyPaise = !pettyOn ? 0 : useNotes ? denominationTotalPaise(pettyNotes) : petty.paise;
  const ready = mainPaise !== null && (!pettyOn || pettyPaise !== null) && (useNotes || (!main.invalid && !petty.invalid));
  const diffMain = mainPaise === null ? null : mainPaise - d.book_now_main_paise;
  const diffPetty = pettyPaise === null || !pettyOn ? null : pettyPaise - d.book_now_petty_paise;
  const anyDiff = (diffMain ?? 0) !== 0 || (diffPetty ?? 0) !== 0;
  const needNote = anyDiff && note.trim().length < 3;
  const submit = async () => {
    setError(null);
    const r = await run(() => api.closeDay({
      business_date: d.business_date, counted_main_paise: mainPaise as number, ...(pettyOn ? { counted_petty_paise: pettyPaise as number } : {}),
      ...(useNotes ? { denominations: { main: cleanCounts(mainNotes), ...(pettyOn ? { petty: cleanCounts(pettyNotes) } : {}) } } : {}), note: note.trim() || undefined,
    }), { silent: true, success: "The day is closed", onError: (_m, e) => setError(errText(e)) });
    if (r) { onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} size="lg" title="Close the day" description="Count what is really in the safe and the petty box, then compare with the book. Any difference is saved as its own entry, so the book matches again." dismissible={!busy} dirty={main.text !== "" || petty.text !== ""}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={!ready || needNote || busy}>Close the day</Button></>}>
      <div className="d-flex flex-column gap-3">
        {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.85rem" }}>{error}</div>}
        <div className="d-flex gap-2" role="radiogroup" aria-label="How to count">
          <button type="button" role="radio" aria-checked={!useNotes} className={`pos-pill ${!useNotes ? "active" : ""}`} onClick={() => setUseNotes(false)}>Type the totals</button>
          <button type="button" role="radio" aria-checked={useNotes} className={`pos-pill ${useNotes ? "active" : ""}`} onClick={() => setUseNotes(true)}>Count notes and coins</button>
        </div>
        <div className="row g-3">
          <div className={pettyOn ? "col-12 col-md-6" : "col-12"}>
            <div className="fw-semibold mb-1">Safe</div>
            {useNotes ? <Denominations value={mainNotes} onChange={setMainNotes} /> : (
              <FormField label="Cash counted in the safe" required error={main.invalid ? "Type an amount like 25000" : null}>{(p) => <RupeeInput {...p} value={main.text} onChange={main.setText} invalid={main.invalid} autoFocus />}</FormField>
            )}
            {diffMain !== null && <div className="mt-2"><Diff paise={diffMain} /></div>}
          </div>
          {pettyOn && (
            <div className="col-12 col-md-6">
              <div className="fw-semibold mb-1">Petty box</div>
              {useNotes ? <Denominations value={pettyNotes} onChange={setPettyNotes} /> : (
                <FormField label="Cash counted in the petty box" required error={petty.invalid ? "Type an amount like 1500" : null}>{(p) => <RupeeInput {...p} value={petty.text} onChange={petty.setText} invalid={petty.invalid} />}</FormField>
              )}
              {diffPetty !== null && <div className="mt-2"><Diff paise={diffPetty} /></div>}
            </div>
          )}
        </div>
        <FormField label={anyDiff ? "What happened to the difference?" : "Note"} required={anyDiff} optional={!anyDiff} hint={anyDiff ? "It is saved with the day and every manager sees it." : undefined}>
          {(p) => <input {...p} className="fv-input" value={note} maxLength={400} onChange={(e) => setNote(e.target.value)} />}
        </FormField>
      </div>
    </Modal>
  );
}
