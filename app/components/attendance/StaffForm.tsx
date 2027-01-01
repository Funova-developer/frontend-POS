"use client";

import { useEffect, useMemo, useState } from "react";
import type { AttendanceApi, PayType, Shift, Staff, StaffDetail } from "../../lib/api/attendanceApi";
import type { IdentityUser } from "../../lib/api/types";
import { usersApi } from "../../lib/api/usersApi";
import { DAY_NAMES, DAY_SHORT, PAY_TYPE_TEXT, paiseToInput, rupeesToPaise, staffProblems, type StaffForm as Form } from "../../lib/attendanceText";
import { todayYmd } from "../../lib/cashText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import { Note } from "./shared";

const blank = (weekly: number[]): Form => ({ name: "", phone: "", designation: "", department: "", joining_date: "", pin: "", device_user_id: "", weekly_off: weekly });

/** Add a person who works at the outlet (a cook, a cleaner, a waiter), or change his details. He does not need a login. */
export default function StaffForm({ api, outletId, editing, shifts, defaultWeeklyOff, payrollOn, onClose, onSaved }: {
  api: AttendanceApi; outletId: string; editing: Staff | null; shifts: Shift[]; defaultWeeklyOff: number[]; payrollOn: boolean; onClose: () => void; onSaved: (s: StaffDetail) => void;
}) {
  const { busy, run } = useAction();
  const today = todayYmd();
  const [f, setF] = useState<Form>(() => editing ? {
    name: editing.name, phone: editing.phone ?? "", designation: editing.designation ?? "", department: editing.department ?? "", joining_date: editing.joining_date, pin: "",
    device_user_id: editing.device_user_id ?? "", weekly_off: editing.weekly_off,
  } : blank(defaultWeeklyOff));
  const [shiftId, setShiftId] = useState(editing?.shift_id ?? "");
  const [userId, setUserId] = useState(editing?.user_id ?? "");
  const [note, setNote] = useState(editing?.note ?? "");
  const [users, setUsers] = useState<IdentityUser[] | null>(null);
  const [shown, setShown] = useState(false);
  const [payType, setPayType] = useState<PayType>("monthly"); const [rate, setRate] = useState(""); const [ot, setOt] = useState("");
  const [payLoaded, setPayLoaded] = useState(false);
  // When changing someone, start from the pay he has now.
  useEffect(() => {
    if (!payrollOn || !editing) return;
    let live = true;
    void api.payProfiles().then((r) => { const x = r.find((p) => p.employee_id === editing.id); if (live && x?.pay_type) { setPayType(x.pay_type); setRate(paiseToInput(x.rate_paise)); setOt(paiseToInput(x.overtime_rate_paise)); } if (live) setPayLoaded(true); }).catch(() => { if (live) setPayLoaded(true); });
    return () => { live = false; };
  }, [api, editing, payrollOn]);
  const [error, setError] = useState<string | null>(null);
  const [initial] = useState(() => JSON.stringify([f, shiftId, userId, note]));

  // The list of logins is optional help: someone who may not see users simply does not get the box.
  useEffect(() => {
    let live = true;
    void usersApi.listUsers({ status: "active", outlet_id: outletId, limit: 200 }).then((r) => { if (live) setUsers(Array.isArray(r) ? r : r.data ?? r.items ?? []); }).catch(() => { if (live) setUsers(null); });
    return () => { live = false; };
  }, [outletId]);

  const problems = useMemo(() => staffProblems(f, { today, creating: !editing }), [f, today, editing]);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setF((x) => ({ ...x, [k]: v })); setError(null); };
  const dirty = JSON.stringify([f, shiftId, userId, note]) !== initial;

  const save = async () => {
    setShown(true);
    if (problems.length) return;
    const rateP = rupeesToPaise(rate); const otP = ot.trim() ? rupeesToPaise(ot) : null;
    if (payrollOn && rate.trim() && rateP === null) return setError("Type the pay in rupees, for example 18000, or leave it empty.");
    if (payrollOn && ot.trim() && otP === null) return setError("Type the overtime rate in rupees, or leave it empty.");
    const body = {
      name: f.name.trim(), phone: f.phone.trim() || null, designation: f.designation.trim() || null, department: f.department.trim() || null,
      ...(f.joining_date ? { joining_date: f.joining_date } : {}), weekly_off: f.weekly_off, shift_id: shiftId || null, device_user_id: f.device_user_id.trim() || null, user_id: userId || null, note: note.trim() || null,
    };
    const r = await run(() => (editing ? api.editStaff(editing.id, body) : api.addStaff({ ...body, ...(f.pin ? { pin: f.pin } : {}) })), { success: editing ? "Saved" : `${f.name.trim()} added`, silent: true, onError: (m) => setError(m) });
    if (r) {
      if (payrollOn && rateP !== null && (!editing || payLoaded)) await run(() => api.setPay(r.id, { pay_type: payType, rate_paise: rateP, overtime_rate_paise: otP }), { errorTitle: "He is saved, but his pay was not" });
      onSaved(r);
    }
  };

  return (
    <Modal open onClose={onClose} size="lg" title={editing ? `Change ${editing.name}` : "Add a staff member"} description={editing ? editing.code : "Anyone who works at this outlet, with or without a login."} dismissible={!busy} dirty={dirty}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>{editing ? "Save" : "Add"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        {error && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.85rem" }}>{error}</div>}
        {shown && problems.length > 0 && <div className="alert alert-warning py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.85rem" }}><ul className="mb-0 ps-3">{problems.map((p) => <li key={p}>{p}</li>)}</ul></div>}
        <div className="row g-3">
          <div className="col-md-6"><FormField label="Name" required>{(p) => <input className="fv-input w-100" maxLength={120} autoFocus value={f.name} onChange={(e) => set("name", e.target.value)} {...p} />}</FormField></div>
          <div className="col-md-6"><FormField label="Phone" optional>{(p) => <input className="fv-input w-100" inputMode="tel" maxLength={20} value={f.phone} onChange={(e) => set("phone", e.target.value)} {...p} />}</FormField></div>
          <div className="col-md-6"><FormField label="Job" optional hint="For example: Cook, Waiter, Cleaner">{(p) => <input className="fv-input w-100" maxLength={60} value={f.designation} onChange={(e) => set("designation", e.target.value)} {...p} />}</FormField></div>
          <div className="col-md-6"><FormField label="Section" optional hint="For example: Kitchen, Floor, Housekeeping">{(p) => <input className="fv-input w-100" maxLength={60} value={f.department} onChange={(e) => set("department", e.target.value)} {...p} />}</FormField></div>
          <div className="col-md-6"><FormField label="First day of work" optional={!editing} hint={editing ? "Cannot be after a day he already has attendance for." : "Empty means today."}>{(p) => <input type="date" className="fv-input w-100" max={today} value={f.joining_date} onChange={(e) => set("joining_date", e.target.value)} {...p} />}</FormField></div>
          <div className="col-md-6"><FormField label="Shift" optional hint={shifts.length ? "Late and early are worked out from the shift." : "No shift made yet. The outlet's general hours are used."}>
            {() => <Select value={shiftId} onValueChange={setShiftId} aria-label="Shift" options={[{ value: "", label: "No fixed shift" }, ...shifts.filter((s) => s.is_active || s.id === shiftId).map((s) => ({ value: s.id, label: s.name, description: `${s.start_time} to ${s.end_time}` }))]} />}</FormField></div>
        </div>

        {payrollOn && (
          <section className="at-guide p-3" aria-label="How he is paid">
            <div className="fw-semibold mb-1">How he is paid</div>
            <div className="text-secondary mb-2" style={{ fontSize: "0.84rem" }}>Optional now. You can also set it later in Payroll.</div>
            <div className="d-flex flex-wrap gap-2 mb-2" role="radiogroup" aria-label="Pay type">
              {(Object.keys(PAY_TYPE_TEXT) as PayType[]).map((t) => <button key={t} type="button" role="radio" aria-checked={payType === t} className={`pos-pill ${payType === t ? "active" : ""}`} onClick={() => setPayType(t)}>{PAY_TYPE_TEXT[t].title}</button>)}
            </div>
            <div className="row g-3">
              <div className="col-md-6"><FormField label={`Amount (₹ ${PAY_TYPE_TEXT[payType].unit})`} optional>{(p) => <input className="fv-input w-100" inputMode="decimal" value={rate} onChange={(e) => { setRate(e.target.value); setError(null); }} {...p} />}</FormField></div>
              <div className="col-md-6"><FormField label="Overtime, ₹ for one hour" optional hint="Empty = normal hourly rate.">{(p) => <input className="fv-input w-100" inputMode="decimal" value={ot} onChange={(e) => { setOt(e.target.value); setError(null); }} {...p} />}</FormField></div>
            </div>
          </section>
        )}

        <FormField label="Weekly day off" hint="He is marked as week off on these days, and nobody asks where he is.">
          {() => (
            <div className="d-flex flex-wrap gap-2" role="group" aria-label="Weekly day off">
              {DAY_SHORT.map((d, i) => {
                const on = f.weekly_off.includes(i);
                return <button key={d} type="button" aria-pressed={on} title={DAY_NAMES[i]} className={`pos-pill ${on ? "active" : ""}`} onClick={() => set("weekly_off", on ? f.weekly_off.filter((x) => x !== i) : [...f.weekly_off, i])}>{d}</button>;
              })}
            </div>
          )}
        </FormField>

        <div className="row g-3">
          {!editing && <div className="col-md-4"><FormField label="PIN for the counter" optional hint="4 to 6 digits. He types it with his code to punch.">{(p) => <input className="fv-input w-100" inputMode="numeric" autoComplete="off" maxLength={6} value={f.pin} onChange={(e) => set("pin", e.target.value.replace(/\D/g, ""))} {...p} />}</FormField></div>}
          <div className="col-md-4"><FormField label="Machine number" optional hint="The number the fingerprint or face machine knows him by.">{(p) => <input className="fv-input w-100" maxLength={40} value={f.device_user_id} onChange={(e) => set("device_user_id", e.target.value)} {...p} />}</FormField></div>
          {users && users.length > 0 && (
            <div className="col-md-4"><FormField label="His login" optional hint="So he can punch from the app and see his own days.">
              {() => <Select value={userId} onValueChange={setUserId} aria-label="His login" options={[{ value: "", label: "No login" }, ...users.map((u) => ({ value: u.id, label: u.name, description: u.email ?? u.phone ?? undefined }))]} />}</FormField></div>
          )}
        </div>
        <FormField label="Note" optional>{(p) => <input className="fv-input w-100" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} {...p} />}</FormField>
        {!editing && <Note>He gets a code like EMP-0001 automatically. He uses it with his PIN at the counter. You can set or change the PIN later.</Note>}
      </div>
    </Modal>
  );
}
