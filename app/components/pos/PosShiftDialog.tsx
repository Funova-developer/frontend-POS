"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FaCashRegister, FaInfoCircle } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import { tillRules, type TillRules } from "../../lib/api/cashApi";
import { posCoreApi } from "../../lib/api/posCoreApi";
import { PosCashMovement, PosRegister, PosShift } from "../../lib/api/posTypes";
import { ApiError } from "../../lib/apiClient";
import { cleanCounts, type Counts, denominationTotalPaise, newKey, varianceVerdict } from "../../lib/cashText";
import { formatRupees, rupeesToPaise } from "../../lib/money";
import Denominations from "../cash/Denominations";
import { errText, RupeeInput, useRupees } from "../cash/shared";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import StatusChip from "../ui/StatusChip";

interface PosShiftDialogProps {
  open: boolean;
  mode: "open" | "movement" | "close";
  registers: PosRegister[];
  activeShift: PosShift | null;
  onClose: () => void;
  onUpdated: (shift: PosShift | null) => void;
}

const MOVEMENT_LABEL: Record<PosCashMovement["kind"], string> = {
  paid_in: "Cash put in",
  paid_out: "Cash paid out",
  drop: "Moved to the safe",
  expense: "Small expense",
};
const MOVEMENT_HELP: Record<PosCashMovement["kind"], string> = {
  paid_in: "Change or extra cash added to the drawer.",
  paid_out: "Cash given out of the drawer, for example to a supplier.",
  drop: "Too much cash in the drawer: move some of it to the safe.",
  expense: "A small cost paid from the drawer, like ice or gas.",
};
const METHOD_LABEL: Record<string, string> = { cash: "Cash", card: "Card", upi: "UPI", wallet: "Wallet", other: "Other" };

/** Asks a manager and then looks for the answer, for the two things a cashier may not do alone. */
function useApprovalAsk(action: string, shiftId: string | undefined) {
  const [state, setState] = useState<"none" | "asked" | "approved">("none");
  const [approvalId, setApprovalId] = useState<string | undefined>();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reset = () => { setState("none"); setApprovalId(undefined); setMsg(null); };
  const ask = async (reason: string, payload?: Record<string, unknown>) => {
    if (!shiftId) return;
    setBusy(true); setMsg(null);
    try {
      await posCoreApi.requestApproval({ action, subject_type: "shift", subject_id: shiftId, reason, ...(payload ? { payload } : {}) });
      setState("asked");
    } catch (e) { setMsg(errText(e)); } finally { setBusy(false); }
  };
  const check = async () => {
    setBusy(true); setMsg(null);
    try {
      const list = await posCoreApi.listApprovals("approved", true);
      const hit = list.find((a) => a.action === action && a.subject_id === shiftId);
      if (hit) { setApprovalId(hit.id); setState("approved"); } else setMsg("Not approved yet. Ask the manager to open Approvals and say yes. It is valid for 5 minutes.");
    } catch (e) { setMsg(errText(e)); } finally { setBusy(false); }
  };
  return { state, approvalId, msg, busy, ask, check, reset };
}

function ApprovalBox({ ap, why, onAsk }: { ap: ReturnType<typeof useApprovalAsk>; why: string; onAsk: () => void }) {
  if (ap.state === "approved") return <div className="fv-banner" role="status"><StatusChip tone="success">Approved</StatusChip><span className="ms-2">A manager said yes. You can go on.</span></div>;
  return (
    <div className="fv-banner fv-banner-warn d-block" role="status">
      <div className="fw-semibold mb-1">A manager must approve this</div>
      <div className="mb-2" style={{ fontSize: "0.85rem" }}>{why}</div>
      {ap.state === "none" ? <Button size="sm" onClick={onAsk} loading={ap.busy}>Ask a manager</Button> : (
        <div className="d-flex flex-wrap align-items-center gap-2"><span style={{ fontSize: "0.85rem" }}>Asked. Tell the manager to approve it.</span><Button size="sm" variant="secondary" onClick={() => void ap.check()} loading={ap.busy}>Check if approved</Button></div>
      )}
      {ap.msg && <div className="mt-2 text-danger" style={{ fontSize: "0.82rem" }}>{ap.msg}</div>}
    </div>
  );
}

export default function PosShiftDialog({ open, mode, registers, activeShift, onClose, onUpdated }: PosShiftDialogProps) {
  const toast = useToast();
  const [rules, setRules] = useState<TillRules | null>(null);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const key = useRef(newKey());
  const renew = () => { key.current = newKey(); };

  useEffect(() => {
    if (!open) return;
    let live = true;
    tillRules(null).then((r) => { if (live) { setRules(r); setRulesError(null); } }).catch((e) => { if (live) setRulesError(errText(e)); });
    return () => { live = false; };
  }, [open]);

  const done = (shift: PosShift | null) => { onUpdated(shift); };
  if (!open) return null;

  const title = mode === "open" ? "Open your cash shift" : mode === "movement" ? "Cash in and out of the drawer" : "Count and close your shift";
  const common = { rules, setError, submitting, setSubmitting, idem: key, renew, toast };
  return (
    <Modal open onClose={onClose} title={title} icon={<FaCashRegister />} size="md" dismissible={!submitting}>
      <div className="d-flex flex-column gap-3">
        {rulesError && <div className="fv-banner fv-banner-warn" role="status">Could not load the cash rules of this outlet. {rulesError}</div>}
        {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.88rem" }}>{error}</div>}
        {mode === "open" && <OpenForm {...common} registers={registers} onDone={(s) => { done(s); onClose(); }} />}
        {mode === "movement" && activeShift && <MovementForm {...common} shift={activeShift} onDone={onClose} />}
        {mode === "close" && activeShift && <CloseForm {...common} shift={activeShift} onShift={done} onClose={onClose} />}
        {mode !== "open" && !activeShift && <div className="fv-banner fv-banner-warn">There is no open shift.</div>}
      </div>
    </Modal>
  );
}

type Common = {
  rules: TillRules | null; setError: (m: string | null) => void; submitting: boolean; setSubmitting: (b: boolean) => void;
  idem: React.RefObject<string>; renew: () => void; toast: ReturnType<typeof useToast>;
};

function OpenForm({ rules, setError, submitting, setSubmitting, idem, renew, toast, registers, onDone }: Common & { registers: PosRegister[]; onDone: (s: PosShift) => void }) {
  const [registerId, setRegisterId] = useState(registers.find((r) => !r.active_shift_id)?.id ?? registers[0]?.id ?? "");
  const cash = useRupees();
  const [note, setNote] = useState("");
  const [needNote, setNeedNote] = useState<string | null>(null);
  const policy = rules?.shift_opening ?? "manual";
  const typed = policy === "manual" || policy === "carry_over";
  const ready = !!registerId && !!rules && (!typed || (cash.paise !== null && !cash.invalid)) && (!needNote || note.trim().length >= 5);
  const submit = async () => {
    setError(null); setSubmitting(true);
    try {
      const shift = await posCoreApi.openShift({ register_id: registerId, ...(typed && cash.paise !== null ? { opening_cash_paise: cash.paise } : {}), ...(note.trim() ? { note: note.trim() } : {}) }, idem.current);
      renew();
      toast.success("Shift opened", policy === "fixed_float" ? `Float: ${formatRupees(rules?.float_paise)}` : undefined);
      onDone(shift);
    } catch (e) {
      if (e instanceof ApiError && e.code === "OPENING_NOTE_REQUIRED") { setNeedNote(errText(e)); setError(null); } else setError(errText(e));
    } finally { setSubmitting(false); }
  };
  return (
    <>
      <p className="text-secondary mb-0" style={{ fontSize: "0.88rem" }}>{policy === "fixed_float" ? "You get a fixed float for the drawer." : policy === "zero" ? "The drawer starts from zero today." : policy === "carry_over" ? "Count what the last shift left in the drawer." : "Count the cash you put in the drawer."}</p>
      {registers.length > 1 && (
        <FormField label="Counter" required>{(p) => <Select id={p.id} value={registerId} onValueChange={setRegisterId} options={registers.map((r) => ({ value: r.id, label: r.name, description: r.active_shift_id ? "Shift already open" : undefined, disabled: !!r.active_shift_id }))} aria-label="Counter" />}</FormField>
      )}
      {!rules && <div className="text-secondary" style={{ fontSize: "0.85rem" }}>Loading the rules...</div>}
      {rules && policy === "fixed_float" && <div className="pos-surface-muted rounded-3 p-3 d-flex justify-content-between align-items-center"><span className="text-secondary">Float from the safe</span><strong style={{ fontSize: "1.3rem" }}>{formatRupees(rules.float_paise)}</strong></div>}
      {rules && policy === "zero" && <div className="fv-banner" role="status"><FaInfoCircle className="me-2" />Nothing is put in the drawer. Change comes from sales and from cash you add later.</div>}
      {rules && typed && (
        <FormField label={policy === "carry_over" ? "Cash you counted in the drawer" : "Opening cash"} required error={cash.invalid ? "Type an amount like 2000" : null}>
          {(p) => <RupeeInput {...p} value={cash.text} onChange={cash.setText} invalid={cash.invalid} autoFocus />}
        </FormField>
      )}
      {needNote && (
        <>
          <div className="fv-banner fv-banner-warn" role="status">{needNote}</div>
          <FormField label="What do you think happened?" required>{(p) => <input {...p} className="fv-input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />}</FormField>
        </>
      )}
      <Button size="lg" onClick={() => void submit()} loading={submitting} disabled={!ready || submitting}>Open shift</Button>
    </>
  );
}

function MovementForm({ rules, setError, submitting, setSubmitting, idem, renew, toast, shift, onDone }: Common & { shift: PosShift; onDone: () => void }) {
  const [kind, setKind] = useState<PosCashMovement["kind"]>("paid_in");
  const amount = useRupees();
  const [reason, setReason] = useState("");
  const [account, setAccount] = useState<"main" | "petty">("main");
  const [moves, setMoves] = useState<PosCashMovement[]>([]);
  const [drawer, setDrawer] = useState<number | null>(null);
  const ap = useApprovalAsk("cash.paid_out", shift.id);
  const [needApproval, setNeedApproval] = useState(false);
  const linked = !!shift.opening_source && shift.opening_source !== "manual";
  const showAccount = linked && !!rules?.petty_enabled && (kind === "paid_in" || kind === "drop");
  const load = useCallback(async () => {
    try {
      const [list, cur] = await Promise.all([posCoreApi.listCashMovements(shift.id), posCoreApi.getCurrentShift(shift.register_id)]);
      setMoves(list); setDrawer(cur?.blind ? null : cur?.expected_cash_paise ?? null);
    } catch { /* the form still works without the list */ }
  }, [shift.id, shift.register_id]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const ok = amount.paise !== null && amount.paise > 0 && reason.trim().length >= 3;
  const submit = async () => {
    setError(null); setSubmitting(true);
    try {
      await posCoreApi.addCashMovement(shift.id, { kind, amount_paise: amount.paise as number, reason: reason.trim(), ...(linked && (kind === "paid_in" || kind === "drop") ? { account } : {}), ...(ap.approvalId ? { approval_id: ap.approvalId } : {}) }, idem.current);
      renew();
      toast.success(MOVEMENT_LABEL[kind], `${formatRupees(amount.paise)} written down.`);
      onDone();
    } catch (e) {
      if (e instanceof ApiError && e.code === "APPROVAL_REQUIRED") { setNeedApproval(true); setError(null); } else { setError(errText(e)); void load(); }
    } finally { setSubmitting(false); }
  };
  return (
    <>
      <div className="pos-surface-muted rounded-3 p-3">
        <div className="d-flex justify-content-between"><span className="text-secondary">Cash in the drawer now</span><strong>{shift.blind ? "Hidden until you count" : drawer === null ? "..." : formatRupees(drawer)}</strong></div>
        {moves.length > 0 && (
          <div className="d-flex flex-column gap-1 pt-2 mt-2 border-top" style={{ maxHeight: 130, overflowY: "auto", fontSize: "0.84rem" }}>
            {moves.map((m) => (
              <div key={m.id} className="d-flex justify-content-between gap-2"><span className="text-secondary">{MOVEMENT_LABEL[m.kind]} · {m.reason}</span><strong style={{ color: m.kind === "paid_in" ? "#067647" : undefined }}>{m.kind === "paid_in" ? "+" : "-"}{formatRupees(m.amount_paise)}</strong></div>
            ))}
          </div>
        )}
      </div>
      <FormField label="What happened?" required hint={MOVEMENT_HELP[kind]}>
        {(p) => <Select id={p.id} value={kind} onValueChange={(v) => { setKind(v as typeof kind); ap.reset(); setNeedApproval(false); }} aria-label="Kind" options={(Object.keys(MOVEMENT_LABEL) as PosCashMovement["kind"][]).map((k) => ({ value: k, label: MOVEMENT_LABEL[k] }))} />}
      </FormField>
      <FormField label="Amount" required error={amount.invalid ? "Type an amount like 500" : null}>{(p) => <RupeeInput {...p} value={amount.text} onChange={(v) => { amount.setText(v); ap.reset(); setNeedApproval(false); }} invalid={amount.invalid} autoFocus />}</FormField>
      {showAccount && (
        <FormField label={kind === "drop" ? "Put it in" : "Take it from"} required>{(p) => <Select id={p.id} value={account} onValueChange={(v) => setAccount(v as typeof account)} aria-label="Box" options={[{ value: "main", label: "The safe" }, { value: "petty", label: "The petty box" }]} />}</FormField>
      )}
      <FormField label="Reason" required hint="For example: ice for the bar.">{(p) => <input {...p} className="fv-input" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />}</FormField>
      {needApproval && kind === "paid_out" && <ApprovalBox ap={ap} why={`Paying out ${formatRupees(amount.paise ?? 0)} is more than you may do alone.`} onAsk={() => void ap.ask(reason.trim() || "Paid out", { amount_paise: amount.paise })} />}
      <Button size="lg" onClick={() => void submit()} loading={submitting} disabled={!ok || submitting || (needApproval && ap.state !== "approved")}>Write it down</Button>
    </>
  );
}

function CloseForm({ rules, setError, submitting, setSubmitting, idem, renew, toast, shift, onShift, onClose }: Common & { shift: PosShift; onShift: (s: PosShift | null) => void; onClose: () => void }) {
  const [useNotes, setUseNotes] = useState(false);
  const total = useRupees();
  const [notes, setNotes] = useState<Counts>({});
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [deposit, setDeposit] = useState<string>("");
  const [counted, setCounted] = useState<{ attempt: number; counted_paise: number; expected_cash_paise: number; variance_paise: number; needs: "nothing" | "note" | "approval"; within_tolerance: boolean } | null>(null);
  const [result, setResult] = useState<PosShift | null>(null);
  const ap = useApprovalAsk("shift.variance", shift.id);
  const [needApproval, setNeedApproval] = useState(false);
  const mustNotes = !!rules?.require_denominations;
  const notesMode = mustNotes || useNotes;
  const paise = notesMode ? denominationTotalPaise(notes) : total.paise;
  const recount = !!counted;
  const carry = shift.opening_source === "carry";
  const depositPaise = useMemo(() => (deposit.trim() === "" ? null : rupeesToPaise(deposit)), [deposit]);
  const depositBad = carry && counted && (depositPaise === null && deposit.trim() !== "" || (depositPaise ?? 0) > counted.counted_paise);

  const doCount = async () => {
    setError(null); setSubmitting(true);
    try {
      const r = await posCoreApi.countShift(shift.id, { ...(notesMode ? { denominations: cleanCounts(notes) } : { closing_cash_paise: paise as number }), ...(recount ? { reason: reason.trim() } : {}) }, idem.current);
      renew(); setCounted(r); setReason(""); ap.reset(); setNeedApproval(false);
      if (carry && deposit === "") setDeposit(String(r.counted_paise / 100));
    } catch (e) { setError(errText(e)); } finally { setSubmitting(false); }
  };
  const doClose = async () => {
    if (!counted) return;
    setError(null); setSubmitting(true);
    try {
      const r = await posCoreApi.closeShift(shift.id, { ...(note.trim() ? { note: note.trim() } : {}), ...(carry && depositPaise !== null ? { deposit_paise: depositPaise } : {}), ...(ap.approvalId ? { approval_id: ap.approvalId } : {}) }, idem.current);
      renew(); setResult(r); toast.success("Shift closed"); onShift(null);
    } catch (e) {
      if (e instanceof ApiError && e.code === "APPROVAL_REQUIRED") { setNeedApproval(true); setError(null); } else setError(errText(e));
    } finally { setSubmitting(false); }
  };

  if (result) {
    const v = result.variance_paise ?? result.difference_paise ?? 0;
    const verdict = varianceVerdict(v, rules?.variance_tolerance_paise ?? 0);
    return (
      <>
        <div className="pos-surface-muted rounded-3 p-3 d-flex flex-column gap-2" style={{ fontSize: "0.92rem" }}>
          <div className="d-flex justify-content-between"><span>Should have been</span><strong>{formatRupees(result.expected_cash_paise)}</strong></div>
          <div className="d-flex justify-content-between"><span>You counted</span><strong>{formatRupees(result.closing_cash_paise ?? counted?.counted_paise)}</strong></div>
          <div className="pt-2 border-top"><StatusChip tone={verdict.tone}>{verdict.text}</StatusChip></div>
          {result.deposited_paise ? <div className="d-flex justify-content-between"><span>Put in the safe</span><strong>{formatRupees(result.deposited_paise)}</strong></div> : null}
          {result.retained_paise ? <div className="d-flex justify-content-between"><span>Left in the drawer for the next shift</span><strong>{formatRupees(result.retained_paise)}</strong></div> : null}
        </div>
        {(result.unpaid_bills ?? 0) > 0 && <div className="fv-banner fv-banner-warn" role="status">{result.unpaid_bills} {result.unpaid_bills === 1 ? "bill is" : "bills are"} still unpaid. Settle {result.unpaid_bills === 1 ? "it" : "them"} before the day ends.</div>}
        <Button size="lg" onClick={onClose}>Done</Button>
      </>
    );
  }

  const byMethod = (shift.by_method ?? []).filter((m) => m.count > 0 || (m.taken_paise ?? 0) > 0);
  return (
    <>
      {!counted && (
        <>
          <div className="pos-surface-muted rounded-3 p-3" style={{ fontSize: "0.9rem" }}>
            <div className="d-flex justify-content-between"><span className="text-secondary">Bills settled</span><strong>{shift.order_count ?? 0}</strong></div>
            <div className="d-flex justify-content-between"><span className="text-secondary">Sales of your shift</span><strong>{formatRupees(shift.sales_total_paise ?? 0)}</strong></div>
            {byMethod.map((m) => <div key={m.method} className="d-flex justify-content-between"><span className="text-secondary">{METHOD_LABEL[m.method] ?? m.method}</span><span>{m.taken_paise === null ? "..." : formatRupees(m.taken_paise)}</span></div>)}
            {shift.blind ? <div className="text-secondary mt-2 pt-2 border-top" style={{ fontSize: "0.82rem" }}>The cash that should be in the drawer is hidden. Count it first, then you will see the result.</div> : <div className="d-flex justify-content-between mt-2 pt-2 border-top"><span>Cash that should be in the drawer</span><strong>{formatRupees(shift.expected_cash_paise)}</strong></div>}
          </div>
          {!mustNotes && (
            <div className="d-flex gap-2" role="radiogroup" aria-label="How to count">
              <button type="button" role="radio" aria-checked={!useNotes} className={`pos-pill ${!useNotes ? "active" : ""}`} onClick={() => setUseNotes(false)}>Type the total</button>
              <button type="button" role="radio" aria-checked={useNotes} className={`pos-pill ${useNotes ? "active" : ""}`} onClick={() => setUseNotes(true)}>Count notes and coins</button>
            </div>
          )}
          {mustNotes && <div className="fv-banner" role="status"><FaInfoCircle className="me-2" />Count the notes and coins one by one.</div>}
          {notesMode ? <Denominations value={notes} onChange={setNotes} /> : (
            <FormField label="Cash you counted in the drawer" required error={total.invalid ? "Type an amount like 12500" : null}>{(p) => <RupeeInput {...p} value={total.text} onChange={total.setText} invalid={total.invalid} autoFocus />}</FormField>
          )}
          <Button size="lg" onClick={() => void doCount()} loading={submitting} disabled={paise === null || (notesMode && paise === 0 && false) || submitting}>Check my count</Button>
        </>
      )}
      {counted && (() => {
        const v = varianceVerdict(counted.variance_paise, rules?.variance_tolerance_paise ?? 0);
        const needsNote = counted.needs !== "nothing";
        const noteOk = !needsNote || note.trim().length >= 5;
        const approvalOk = counted.needs !== "approval" || !needApproval || ap.state === "approved";
        return (
          <>
            <div className="pos-surface-muted rounded-3 p-3 d-flex flex-column gap-2" style={{ fontSize: "0.92rem" }}>
              <div className="d-flex justify-content-between"><span>You counted</span><strong>{formatRupees(counted.counted_paise)}</strong></div>
              <div className="d-flex justify-content-between"><span>Should have been</span><strong>{formatRupees(counted.expected_cash_paise)}</strong></div>
              <div className="pt-2 border-top"><StatusChip tone={v.tone}>{v.text}</StatusChip></div>
            </div>
            {needsNote && <FormField label="What happened?" required hint="Write it in a few words. The manager sees it.">{(p) => <input {...p} className="fv-input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} autoFocus />}</FormField>}
            {!needsNote && <FormField label="Note" optional>{(p) => <input {...p} className="fv-input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />}</FormField>}
            {carry && (
              <FormField label="Put in the safe" error={depositBad ? `Between ${formatRupees(0)} and ${formatRupees(counted.counted_paise)}` : null} hint={`The rest, ${formatRupees(counted.counted_paise - (depositPaise ?? counted.counted_paise))}, stays in the drawer for the next shift.`}>
                {(p) => <RupeeInput {...p} value={deposit} onChange={setDeposit} invalid={!!depositBad} />}
              </FormField>
            )}
            {needApproval && <ApprovalBox ap={ap} why={`The drawer is ${formatRupees(Math.abs(counted.variance_paise))} ${counted.variance_paise < 0 ? "short" : "over"}.`} onAsk={() => void ap.ask(note.trim() || "Drawer difference")} />}
            <div className="d-flex flex-wrap gap-2">
              <Button size="lg" onClick={() => void doClose()} loading={submitting} disabled={!noteOk || !approvalOk || !!depositBad || submitting}>Close the shift</Button>
              <Button size="lg" variant="secondary" onClick={() => { setCounted(null); setNeedApproval(false); }} disabled={submitting}>Count again</Button>
            </div>
          </>
        );
      })()}
      {recount && !counted && (
        <FormField label="Why are you counting again?" required>{(p) => <input {...p} className="fv-input" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />}</FormField>
      )}
    </>
  );
}
