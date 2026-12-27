"use client";

import { useMemo, useState } from "react";
import type { LeaveBalance, LeaveIn, LeaveKind } from "../../lib/api/attendanceApi";
import { addDays, balanceLine, balanceOf, LEAVE_KIND_TEXT, LEAVE_KINDS, leaveProblems, rangeText } from "../../lib/attendanceText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import { Note } from "./shared";

export interface LeaveValues extends LeaveIn { employee_id?: string; approve_now?: boolean }

/**
 * Asking for leave. A staff member asks for himself (`people` empty); a manager files it for somebody (`people` given) and may approve it at once.
 */
export default function LeaveDialog({ today, balance, people, onClose, onSend }: {
  today: string; balance?: LeaveBalance | null; people?: { id: string; name: string; description?: string }[]; onClose: () => void; onSend: (v: LeaveValues) => Promise<string | null>;
}) {
  const { busy, run } = useAction();
  const [employeeId, setEmployeeId] = useState("");
  const [kind, setKind] = useState<LeaveKind>("leave_paid");
  const [from, setFrom] = useState(addDays(today, 1)); const [to, setTo] = useState(addDays(today, 1));
  const [reason, setReason] = useState("");
  const [approveNow, setApproveNow] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const manager = !!people;

  const problems = useMemo(() => [...(manager && !employeeId ? ["Choose the person."] : []), ...leaveProblems({ from_date: from, to_date: to, reason })], [manager, employeeId, from, to, reason]);
  const b = balanceOf(balance, kind);

  const send = async () => {
    setShown(true);
    if (problems.length) return;
    setError(null);
    await run(async () => { const e = await onSend({ kind, from_date: from, to_date: to, reason: reason.trim(), ...(manager ? { employee_id: employeeId, approve_now: approveNow } : {}) }); if (e) setError(e); else onClose(); }, { silent: true, onError: setError });
  };

  return (
    <Modal open onClose={onClose} size="md" title={manager ? "Write down a leave" : "Ask for leave"} description={manager ? "For a person who told you, or who has no login." : "Your manager will say yes or no. You will see the answer here."} dismissible={!busy} dirty={reason.trim().length > 0}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void send()} loading={busy}>{manager && approveNow ? "Save as approved" : "Send"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        {manager && <FormField label="Who?" required>{() => <Select value={employeeId} onValueChange={(v) => { setEmployeeId(v); setError(null); }} aria-label="Person" options={[{ value: "", label: "Choose a person" }, ...people.map((p) => ({ value: p.id, label: p.name, description: p.description }))]} />}</FormField>}
        <div role="radiogroup" aria-label="Kind of leave" className="d-flex flex-wrap gap-2">
          {LEAVE_KINDS.map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} className={`pos-pill ${kind === k ? "active" : ""}`} onClick={() => setKind(k)}>{LEAVE_KIND_TEXT[k].title}</button>)}
        </div>
        <div className="text-secondary" style={{ fontSize: "0.82rem" }}>{LEAVE_KIND_TEXT[kind].help}{b && !manager && <> <strong>{balanceLine(b)}.</strong></>}</div>
        <div className="row g-2">
          <div className="col-6"><FormField label="From" required>{(p) => <input type="date" className="fv-input w-100" value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); setError(null); }} {...p} />}</FormField></div>
          <div className="col-6"><FormField label="To" required>{(p) => <input type="date" className="fv-input w-100" value={to} min={from} onChange={(e) => { setTo(e.target.value); setError(null); }} {...p} />}</FormField></div>
        </div>
        {from && to && to >= from && <div className="text-secondary" style={{ fontSize: "0.85rem" }}>{rangeText(from, to)}. Week offs and holidays inside these days are not counted.</div>}
        <FormField label="Why?" required hint="For example: family function, fever, exam.">{(p) => <input className="fv-input w-100" maxLength={300} value={reason} onChange={(e) => { setReason(e.target.value); setError(null); }} {...p} />}</FormField>
        {manager && (
          <label className="d-flex align-items-start gap-2" style={{ fontSize: "0.88rem" }}>
            <input type="checkbox" className="form-check-input mt-1" checked={approveNow} onChange={(e) => setApproveNow(e.target.checked)} />
            <span><strong>Approve it now.</strong><span className="d-block text-secondary">Leave it on if you are saying yes. Turn it off to keep it waiting.</span></span>
          </label>
        )}
        {shown && problems.length > 0 && <Note tone="danger"><ul className="mb-0 ps-3">{problems.map((p) => <li key={p}>{p}</li>)}</ul></Note>}
        {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.88rem" }}>{error}</div>}
      </div>
    </Modal>
  );
}
