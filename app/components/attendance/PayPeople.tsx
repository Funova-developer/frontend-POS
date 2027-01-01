"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaHandHoldingUsd, FaPlus, FaTimes } from "react-icons/fa";
import type { Adjustment, Advance, AttendanceApi, PayProfile, PayType } from "../../lib/api/attendanceApi";
import { addMonths, monthLabel, PAY_TYPE_TEXT, paiseToInput, rupeesToPaise } from "../../lib/attendanceText";
import { formatRupees } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { errText, Note, PersonCell } from "./shared";


/* -------------------------------------------------------------------------------- how each person is paid */
export function PayRates({ api, refreshKey, canManage, onChanged }: { api: AttendanceApi; refreshKey: number; canManage: boolean; onChanged: () => void }) {
  const [rows, setRows] = useState<PayProfile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<PayProfile | null>(null);
  const load = useCallback(async () => { try { setRows(await api.payProfiles()); setError(null); } catch (e) { setError(errText(e)); } }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Opening pay..." />;
  if (rows.length === 0) return <EmptyState title="No staff yet" description="Add your team in the Team tab first. Then set how each person is paid here." />;
  const missing = rows.filter((r) => !r.pay_type).length;
  const sorted = [...rows].sort((a, b) => Number(!!a.pay_type) - Number(!!b.pay_type) || a.name.localeCompare(b.name));
  return (
    <div className="d-flex flex-column gap-3">
      {missing > 0 ? <Note tone="warning">{missing} {missing === 1 ? "person has" : "people have"} no pay set yet. They are marked below. Payroll cannot be checked until every person has a pay.</Note> : <Note tone="success">Everyone has a pay set.</Note>}
      <div className="at-list">
        {sorted.map((r) => (
          <div key={r.employee_id} className="at-line">
            <PersonCell name={r.name} code={r.code} line={r.designation ?? undefined} />
            <div className="ms-auto d-flex align-items-center gap-3">
              {r.pay_type && r.rate_paise !== null ? (
                <div className="text-end"><div className="fw-bold at-num">{formatRupees(r.rate_paise)} <small className="text-secondary fw-normal">{PAY_TYPE_TEXT[r.pay_type].unit}</small></div><div className="text-secondary" style={{ fontSize: "0.76rem" }}>{PAY_TYPE_TEXT[r.pay_type].title}</div></div>
              ) : <span className="pos-pill" style={{ color: "var(--fv-amber)", borderColor: "var(--fv-amber)" }}>Pay not set</span>}
              {canManage && <Button size="sm" variant={r.pay_type ? "secondary" : "primary"} onClick={() => setEdit(r)}>{r.pay_type ? "Change" : "Set pay"}</Button>}
            </div>
          </div>
        ))}
      </div>
      {edit && <PayDialog api={api} person={edit} onClose={() => setEdit(null)} onDone={() => { void load(); onChanged(); }} />}
    </div>
  );
}

function PayDialog({ api, person, onClose, onDone }: { api: AttendanceApi; person: PayProfile; onClose: () => void; onDone: () => void }) {
  const { busy, run } = useAction();
  const [type, setType] = useState<PayType>(person.pay_type ?? "monthly");
  const [rate, setRate] = useState(paiseToInput(person.rate_paise));
  const [ot, setOt] = useState(paiseToInput(person.overtime_rate_paise));
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    const r = rupeesToPaise(rate);
    if (r === null) return setError("Type the amount in rupees, for example 18000.");
    let o: number | null = null;
    if (ot.trim() !== "") { o = rupeesToPaise(ot); if (o === null) return setError("Type the overtime rate in rupees, or leave it empty."); }
    setError(null);
    const x = await run(() => api.setPay(person.employee_id, { pay_type: type, rate_paise: r, overtime_rate_paise: o }), { success: "Pay saved", silent: true, onError: setError });
    if (x) { onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} size="sm" title={`Pay of ${person.name}`} description="Choose how he is paid. A payroll that is already paid never changes." dismissible={!busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Save pay</Button></>}>
      <div className="d-flex flex-column gap-3">
        <div className="d-flex flex-column gap-2" role="radiogroup" aria-label="How he is paid">
          {(Object.keys(PAY_TYPE_TEXT) as PayType[]).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={type === t} className={`at-choice ${type === t ? "on" : ""}`} onClick={() => setType(t)}>
              <span className="fw-semibold">{PAY_TYPE_TEXT[t].title}</span><span className="text-secondary" style={{ fontSize: "0.82rem" }}>{PAY_TYPE_TEXT[t].help}</span>
            </button>
          ))}
        </div>
        <FormField label={`Amount (₹ ${PAY_TYPE_TEXT[type].unit})`}>{(p) => <input className="fv-input w-100" inputMode="decimal" placeholder={type === "monthly" ? "18000" : type === "daily" ? "700" : "90"} value={rate} onChange={(e) => { setRate(e.target.value); setError(null); }} {...p} />}</FormField>
        <FormField label="Overtime, ₹ for one hour (optional)" hint="Leave empty to pay overtime at his normal hourly rate.">{(p) => <input className="fv-input w-100" inputMode="decimal" value={ot} onChange={(e) => { setOt(e.target.value); setError(null); }} {...p} />}</FormField>
        {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.88rem" }}>{error}</div>}
      </div>
    </Modal>
  );
}

/* -------------------------------------------------------------------------------- advances */
export function Advances({ api, refreshKey, canManage, onChanged }: { api: AttendanceApi; refreshKey: number; canManage: boolean; onChanged: () => void }) {
  const [rows, setRows] = useState<Advance[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [show, setShow] = useState<"open" | "closed">("open");
  const [give, setGive] = useState(false);
  const [close, setClose] = useState<Advance | null>(null);
  const { busy, run } = useAction();
  const load = useCallback(async () => { try { setRows(await api.advances({ status: show })); setError(null); } catch (e) { setError(errText(e)); } }, [api, show]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  const owed = useMemo(() => (rows ?? []).reduce((x, a) => x + a.balance_paise, 0), [rows]);
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="d-flex gap-2" role="group" aria-label="Which advances">
          {(["open", "closed"] as const).map((k) => <button key={k} type="button" aria-pressed={show === k} className={`pos-pill ${show === k ? "active" : ""}`} onClick={() => { setRows(null); setShow(k); }}>{k === "open" ? "Still being taken back" : "Finished"}</button>)}
        </div>
        {canManage && <Button leftIcon={<FaPlus />} onClick={() => setGive(true)}>Give an advance</Button>}
      </div>
      {show === "open" && rows && rows.length > 0 && <Note tone="info">Staff still owe {formatRupees(owed)} in total. A part is taken back from each month&apos;s pay when the payroll is marked paid.</Note>}
      {error && !rows ? <ErrorState message={error} onRetry={() => void load()} /> : !rows ? <LoadingState label="Opening advances..." /> : rows.length === 0 ? (
        <EmptyState title={show === "open" ? "No advance is running" : "Nothing finished yet"} description={show === "open" ? "When you give someone money before salary day, write it here and it is taken back on its own." : "Advances that were taken back in full, or written off, show here."} />
      ) : (
        <div className="at-list">
          {rows.map((a) => (
            <div key={a.id} className="at-line">
              <PersonCell name={a.employee.name} code={a.employee.code} line={`Given on ${a.given_on}${a.note ? ` · ${a.note}` : ""}`} />
              <div className="ms-auto d-flex align-items-center gap-3 flex-wrap">
                <div style={{ minWidth: 190 }}>
                  <div className="d-flex justify-content-between" style={{ fontSize: "0.8rem" }}><span>Taken back {formatRupees(a.recovered_paise)}</span><span className="text-secondary">of {formatRupees(a.amount_paise)}</span></div>
                  <div className="at-bar" role="presentation"><i style={{ width: `${Math.round((a.recovered_paise / a.amount_paise) * 100)}%` }} /></div>
                  <div className="text-secondary" style={{ fontSize: "0.76rem" }}>{a.status === "open" ? `${formatRupees(a.monthly_recovery_paise)} each month` : a.closed_reason}</div>
                </div>
                {a.status === "open" && <div className="text-end"><div className="fw-bold at-num">{formatRupees(a.balance_paise)}</div><div className="text-secondary" style={{ fontSize: "0.76rem" }}>left</div></div>}
                {canManage && a.status === "open" && <Button size="sm" variant="ghost" onClick={() => setClose(a)}>Write off</Button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {give && <AdvanceDialog api={api} onClose={() => setGive(false)} onDone={() => { void load(); onChanged(); }} />}
      <ConfirmDialog open={!!close} title="Stop taking this advance back?" description={close ? `${close.employee.name} still owes ${formatRupees(close.balance_paise)}. It will not be taken from his pay any more.` : ""} confirmLabel="Write it off" danger requireReason reasonSuggestions={["Forgiven by the owner", "Given as a gift", "Given by mistake"]} submitting={busy}
        onCancel={() => setClose(null)} onConfirm={({ reason }) => { if (!close) return; void run(() => api.closeAdvance(close.id, reason ?? ""), { success: "Advance closed", onSuccess: () => { setClose(null); void load(); onChanged(); } }); }} />
    </div>
  );
}

function AdvanceDialog({ api, onClose, onDone }: { api: AttendanceApi; onClose: () => void; onDone: () => void }) {
  const { busy, run } = useAction();
  const [people, setPeople] = useState<PayProfile[]>([]);
  const [who, setWho] = useState(""); const [amount, setAmount] = useState(""); const [each, setEach] = useState(""); const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { let live = true; void api.payProfiles().then((r) => { if (live) setPeople(r.filter((p) => p.employee_status !== "left")); }).catch(() => undefined); return () => { live = false; }; }, [api]);
  const save = async () => {
    const a = rupeesToPaise(amount); const e = rupeesToPaise(each);
    if (!who) return setError("Choose the person.");
    if (a === null) return setError("Type the advance in rupees, for example 5000.");
    if (e === null || e > a) return setError("Type how much is taken back each month. It cannot be more than the advance.");
    setError(null);
    const x = await run(() => api.giveAdvance({ employee_id: who, amount_paise: a, monthly_recovery_paise: e, ...(note.trim() ? { note: note.trim() } : {}) }), { success: "Advance saved", silent: true, onError: setError });
    if (x) { onDone(); onClose(); }
  };
  const a = rupeesToPaise(amount); const e = rupeesToPaise(each);
  return (
    <Modal open onClose={onClose} size="sm" title="Give an advance" description="Money given before salary day. It is taken back from the next payrolls." dismissible={!busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy} leftIcon={<FaHandHoldingUsd />}>Give advance</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Who">{() => <Select value={who} onValueChange={setWho} placeholder="Choose a person" options={people.map((p) => ({ value: p.employee_id, label: `${p.name} (${p.code})` }))} aria-label="Person" />}</FormField>
        <div className="row g-3">
          <div className="col-6"><FormField label="Advance (₹)">{(p) => <input className="fv-input w-100" inputMode="decimal" value={amount} onChange={(x) => { setAmount(x.target.value); setError(null); }} {...p} />}</FormField></div>
          <div className="col-6"><FormField label="Taken back each month (₹)">{(p) => <input className="fv-input w-100" inputMode="decimal" value={each} onChange={(x) => { setEach(x.target.value); setError(null); }} {...p} />}</FormField></div>
        </div>
        {a !== null && e !== null && e <= a && <Note tone="info">It will be taken back in about {Math.ceil(a / e)} {Math.ceil(a / e) === 1 ? "month" : "months"}.</Note>}
        <FormField label="Note (optional)">{(p) => <input className="fv-input w-100" maxLength={200} value={note} onChange={(x) => setNote(x.target.value)} {...p} />}</FormField>
        {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.88rem" }}>{error}</div>}
      </div>
    </Modal>
  );
}

/* -------------------------------------------------------------------------------- bonus and deduction */
export function Adjustments({ api, refreshKey, canManage, month, onMonth, today, onChanged }: { api: AttendanceApi; refreshKey: number; canManage: boolean; month: string; onMonth: (m: string) => void; today: string; onChanged: () => void }) {
  const [rows, setRows] = useState<Adjustment[] | null>(null);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [add, setAdd] = useState<"bonus" | "deduction" | null>(null);
  const [del, setDel] = useState<Adjustment | null>(null);
  const { busy, run } = useAction();
  const load = useCallback(async () => {
    try { const [a, p] = await Promise.all([api.adjustments(month), api.payPreview(month)]); setRows(a); setPaid(p.run_status === "paid"); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, month]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  const last = today.slice(0, 7);
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <MonthNav month={month} max={last} onChange={(m) => { setRows(null); onMonth(m); }} />
        {canManage && !paid && <div className="d-flex gap-2"><Button variant="secondary" leftIcon={<FaPlus />} onClick={() => setAdd("bonus")}>Add a bonus</Button><Button variant="secondary" leftIcon={<FaPlus />} onClick={() => setAdd("deduction")}>Add a deduction</Button></div>}
      </div>
      {paid && <Note tone="warning">{monthLabel(month)} is already paid, so nothing can be added or removed. Use the next month.</Note>}
      {error && !rows ? <ErrorState message={error} onRetry={() => void load()} /> : !rows ? <LoadingState label="Opening the month..." /> : rows.length === 0 ? (
        <EmptyState title={`No bonus or deduction in ${monthLabel(month)}`} description="A bonus is added to the pay. A deduction, for a fine or damage, is taken from it." />
      ) : (
        <div className="at-list">
          {rows.map((r) => (
            <div key={r.id} className="at-line">
              <PersonCell name={r.employee.name} code={r.employee.code} line={`${r.note}${r.created_by_name ? ` · ${r.created_by_name}` : ""}`} />
              <div className="ms-auto d-flex align-items-center gap-2">
                <span className="fw-bold at-num" style={{ color: r.kind === "bonus" ? "var(--fv-green-700)" : "var(--fv-red)" }}>{r.kind === "bonus" ? "+" : "-"}{formatRupees(r.amount_paise)}</span>
                {canManage && !paid && <button type="button" className="btn btn-sm btn-link text-secondary" aria-label={`Remove ${r.kind} of ${r.employee.name}`} onClick={() => setDel(r)}><FaTimes /></button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {add && <AdjustDialog api={api} kind={add} month={month} onClose={() => setAdd(null)} onDone={() => { void load(); onChanged(); }} />}
      <ConfirmDialog open={!!del} title="Remove this?" description={del ? `${del.kind === "bonus" ? "Bonus" : "Deduction"} of ${formatRupees(del.amount_paise)} for ${del.employee.name}. The audit log keeps it.` : ""} confirmLabel="Remove" danger submitting={busy}
        onCancel={() => setDel(null)} onConfirm={() => { if (!del) return; void run(() => api.removeAdjustment(del.id), { success: "Removed", onSuccess: () => { setDel(null); void load(); onChanged(); } }); }} />
    </div>
  );
}

function AdjustDialog({ api, kind, month, onClose, onDone }: { api: AttendanceApi; kind: "bonus" | "deduction"; month: string; onClose: () => void; onDone: () => void }) {
  const { busy, run } = useAction();
  const [people, setPeople] = useState<PayProfile[]>([]);
  const [who, setWho] = useState(""); const [amount, setAmount] = useState(""); const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { let live = true; void api.payProfiles().then((r) => { if (live) setPeople(r); }).catch(() => undefined); return () => { live = false; }; }, [api]);
  const chips = kind === "bonus" ? ["Festival bonus", "Good work", "Extra shift"] : ["Broken item", "Cash short", "Fine for late"];
  const save = async () => {
    const a = rupeesToPaise(amount);
    if (!who) return setError("Choose the person.");
    if (a === null) return setError("Type the amount in rupees, for example 500.");
    if (note.trim().length < 3) return setError("Write what it is for, a few letters.");
    setError(null);
    const x = await run(() => api.addAdjustment({ employee_id: who, month, kind, amount_paise: a, note: note.trim() }), { success: "Saved", silent: true, onError: setError });
    if (x) { onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} size="sm" title={kind === "bonus" ? "Add a bonus" : "Add a deduction"} description={`For ${monthLabel(month)}. ${kind === "bonus" ? "It is added to his pay." : "It is taken from his pay."}`} dismissible={!busy}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button variant={kind === "bonus" ? "primary" : "danger"} onClick={() => void save()} loading={busy}>{kind === "bonus" ? "Add bonus" : "Add deduction"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Who">{() => <Select value={who} onValueChange={setWho} placeholder="Choose a person" options={people.map((p) => ({ value: p.employee_id, label: `${p.name} (${p.code})` }))} aria-label="Person" />}</FormField>
        <FormField label="Amount (₹)">{(p) => <input className="fv-input w-100" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setError(null); }} {...p} />}</FormField>
        <div className="d-flex flex-wrap gap-2" role="group" aria-label="What for">{chips.map((c) => <button key={c} type="button" aria-pressed={note === c} className={`pos-pill ${note === c ? "active" : ""}`} onClick={() => setNote(c)}>{c}</button>)}</div>
        <FormField label="What is it for">{(p) => <input className="fv-input w-100" maxLength={200} value={note} onChange={(e) => { setNote(e.target.value); setError(null); }} {...p} />}</FormField>
        {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.88rem" }}>{error}</div>}
      </div>
    </Modal>
  );
}

export function MonthNav({ month, max, onChange }: { month: string; max: string; onChange: (m: string) => void }) {
  return (
    <div className="d-flex align-items-center gap-2">
      <button type="button" className="pos-pill" aria-label="Previous month" onClick={() => onChange(addMonths(month, -1))}>‹</button>
      <div className="fw-bold" style={{ minWidth: 150, textAlign: "center" }}>{monthLabel(month)}</div>
      <button type="button" className="pos-pill" aria-label="Next month" disabled={month >= max} onClick={() => onChange(addMonths(month, 1))}>›</button>
    </div>
  );
}
