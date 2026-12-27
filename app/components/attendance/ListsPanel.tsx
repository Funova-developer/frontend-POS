"use client";

import { useCallback, useEffect, useState } from "react";
import { FaChevronLeft, FaChevronRight, FaPlus, FaTrash } from "react-icons/fa";
import type { AttendanceApi, Holiday, Shift } from "../../lib/api/attendanceApi";
import { longDay, minutesText, shiftMinutes, shiftText, timeOk } from "../../lib/attendanceText";
import { todayYmd } from "../../lib/cashText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import StatusChip from "../ui/StatusChip";
import { errText, Note } from "./shared";

/** Named working hours (Morning, Evening, Night). A person on a shift is marked late and early against it. */
export function ShiftsPanel({ api, canManage, onChanged }: { api: AttendanceApi; canManage: boolean; onChanged: () => void }) {
  const { busy, run } = useAction();
  const [rows, setRows] = useState<Shift[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Shift | "new" | null>(null);
  const load = useCallback(async () => { try { setRows(await api.shifts(true)); setError(null); } catch (e) { setError(errText(e)); } }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  const toggle = (s: Shift) => run(() => api.editShift(s.id, { is_active: !s.is_active }), { success: s.is_active ? "Shift switched off" : "Shift switched on" }).then((r) => { if (r) { onChanged(); void load(); } });

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <p className="text-secondary mb-0" style={{ fontSize: "0.88rem", maxWidth: 560 }}>Give each group of staff their hours. A shift that ends before it starts (like 10 pm to 6 am) is a night shift: the day belongs to the day it started.</p>
        {canManage && <Button leftIcon={<FaPlus />} onClick={() => setEdit("new")}>New shift</Button>}
      </div>
      {error && !rows ? <ErrorState message={error} onRetry={() => void load()} /> : !rows ? <LoadingState /> : rows.length === 0 ? (
        <EmptyState title="No shifts yet" description="Without a shift, the outlet's general hours are used for everyone. Make shifts if people start at different times." action={canManage ? <Button onClick={() => setEdit("new")}>Make the first shift</Button> : undefined} />
      ) : (
        <div className="row g-3">
          {rows.map((s) => (
            <div key={s.id} className="col-md-6 col-xl-4">
              <div className="pos-surface-muted rounded-3 p-3 h-100 d-flex flex-column gap-2" style={{ opacity: s.is_active ? 1 : 0.65 }}>
                <div className="d-flex align-items-center justify-content-between gap-2"><div className="fw-bold">{s.name}</div>{!s.is_active && <StatusChip tone="neutral" dot={false}>Switched off</StatusChip>}</div>
                <div style={{ fontSize: "1.15rem", fontVariantNumeric: "tabular-nums" }}>{shiftText(s.start_time, s.end_time)}</div>
                <div className="text-secondary" style={{ fontSize: "0.82rem" }}>{minutesText(shiftMinutes(s.start_time, s.end_time, s.break_minutes))} of work{s.break_minutes ? `, after a ${s.break_minutes} minute break` : ""} · {s.staff_count} {s.staff_count === 1 ? "person" : "people"}</div>
                {canManage && <div className="mt-auto d-flex gap-2 pt-1"><Button size="sm" variant="soft" onClick={() => setEdit(s)}>Change</Button><Button size="sm" variant="ghost" onClick={() => void toggle(s)} disabled={busy}>{s.is_active ? "Switch off" : "Switch on"}</Button></div>}
              </div>
            </div>
          ))}
        </div>
      )}
      {edit && <ShiftForm api={api} shift={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); onChanged(); void load(); }} />}
    </div>
  );
}

function ShiftForm({ api, shift, onClose, onSaved }: { api: AttendanceApi; shift: Shift | null; onClose: () => void; onSaved: () => void }) {
  const { busy, run } = useAction();
  const [name, setName] = useState(shift?.name ?? ""); const [start, setStart] = useState(shift?.start_time ?? "09:00"); const [end, setEnd] = useState(shift?.end_time ?? "18:00"); const [brk, setBrk] = useState(String(shift?.break_minutes ?? 0));
  const [error, setError] = useState<string | null>(null);
  const len = shiftMinutes(start, end, Number(brk) || 0);
  const save = async () => {
    if (name.trim().length < 2) return setError("Give the shift a name, like Morning.");
    if (!timeOk(start) || !timeOk(end)) return setError("Write the start and end times.");
    if (start === end) return setError("The start and the end cannot be the same time.");
    const b = Number(brk); if (!Number.isInteger(b) || b < 0 || b > 240) return setError("The break is 0 to 240 minutes.");
    const body = { name: name.trim(), start_time: start, end_time: end, break_minutes: b };
    const r = await run(() => (shift ? api.editShift(shift.id, body) : api.addShift(body)), { success: shift ? "Shift saved" : "Shift made", silent: true, onError: setError });
    if (r) onSaved();
  };
  return (
    <Modal open onClose={onClose} size="sm" title={shift ? `Change ${shift.name}` : "New shift"} dismissible={!busy} dirty={!!name || !!shift}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Save</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Name" required error={error}>{(p) => <input className="fv-input w-100" maxLength={40} autoFocus placeholder="Morning, Evening, Night" value={name} onChange={(e) => { setName(e.target.value); setError(null); }} {...p} />}</FormField>
        <div className="row g-3">
          <div className="col-6"><FormField label="Starts">{(p) => <input type="time" className="fv-input w-100" value={start} onChange={(e) => setStart(e.target.value)} {...p} />}</FormField></div>
          <div className="col-6"><FormField label="Ends">{(p) => <input type="time" className="fv-input w-100" value={end} onChange={(e) => setEnd(e.target.value)} {...p} />}</FormField></div>
        </div>
        <FormField label="Break (minutes)" hint="Taken off the worked time of a day with one in and one out.">{(p) => <input type="number" min={0} max={240} className="fv-input w-100" value={brk} onChange={(e) => setBrk(e.target.value)} {...p} />}</FormField>
        <Note>{shiftText(start, end)} · {minutesText(len)} of work</Note>
      </div>
    </Modal>
  );
}

/** Days when nobody needs to come. They are paid and nobody is marked absent. */
export function HolidaysPanel({ api, canManage, canBusiness }: { api: AttendanceApi; canManage: boolean; canBusiness: boolean }) {
  const { busy, run } = useAction();
  const [year, setYear] = useState(Number(todayYmd().slice(0, 4)));
  const [rows, setRows] = useState<Holiday[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [del, setDel] = useState<Holiday | null>(null);
  const load = useCallback(async () => { try { setRows(await api.holidays(year)); setError(null); } catch (e) { setError(errText(e)); } }, [api, year]);
  useEffect(() => { const t = setTimeout(() => { setRows(null); void load(); }, 0); return () => clearTimeout(t); }, [load]);
  const remove = async () => { if (!del) return; const r = await run(() => api.removeHoliday(del.id), { success: "Holiday removed" }); if (r) { setDel(null); void load(); } };

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="d-flex align-items-center gap-2">
          <button type="button" className="pos-pill" aria-label="Previous year" onClick={() => setYear(year - 1)}><FaChevronLeft size={11} /></button>
          <div className="fw-bold px-2" style={{ minWidth: 60, textAlign: "center" }}>{year}</div>
          <button type="button" className="pos-pill" aria-label="Next year" onClick={() => setYear(year + 1)}><FaChevronRight size={11} /></button>
        </div>
        {canManage && <Button leftIcon={<FaPlus />} onClick={() => setAdding(true)}>Add a holiday</Button>}
      </div>
      {error && !rows ? <ErrorState message={error} onRetry={() => void load()} /> : !rows ? <LoadingState /> : rows.length === 0 ? (
        <EmptyState title={`No holidays in ${year}`} description="Add Diwali, Holi, Republic Day or any day the outlet is closed. Nobody is marked absent on a holiday." action={canManage ? <Button onClick={() => setAdding(true)}>Add a holiday</Button> : undefined} />
      ) : (
        <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
          {rows.map((h) => (
            <li key={h.id} className="d-flex flex-wrap align-items-center gap-3 pos-surface-muted rounded-3 px-3 py-2">
              <div style={{ minWidth: 190 }} className="fw-semibold">{longDay(h.holiday_date)}</div>
              <div className="flex-grow-1">{h.name}</div>
              {h.scope === "business" && <StatusChip tone="info" dot={false}>Every outlet</StatusChip>}
              {canManage && <Button size="sm" variant="danger-soft" iconOnly aria-label={`Remove ${h.name}`} onClick={() => setDel(h)}><FaTrash size={11} /></Button>}
            </li>
          ))}
        </ul>
      )}
      {adding && <HolidayForm api={api} canBusiness={canBusiness} year={year} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); void load(); }} />}
      <ConfirmDialog open={!!del} title="Remove this holiday?" description={del ? `${del.name} on ${longDay(del.holiday_date)}. That day becomes a normal working day again.` : ""} confirmLabel="Remove" danger submitting={busy} onCancel={() => setDel(null)} onConfirm={() => void remove()} />
    </div>
  );
}

function HolidayForm({ api, canBusiness, year, onClose, onSaved }: { api: AttendanceApi; canBusiness: boolean; year: number; onClose: () => void; onSaved: () => void }) {
  const { busy, run } = useAction();
  const [date, setDate] = useState(`${year}-01-26`); const [name, setName] = useState(""); const [all, setAll] = useState(false); const [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError("Choose the day.");
    if (name.trim().length < 2) return setError("Write the name of the holiday.");
    const r = await run(() => api.addHoliday({ holiday_date: date, name: name.trim(), scope: all ? "business" : "outlet" }), { success: "Holiday added", silent: true, onError: setError });
    if (r) onSaved();
  };
  return (
    <Modal open onClose={onClose} size="sm" title="Add a holiday" dismissible={!busy} dirty={!!name}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Add</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Day" required>{(p) => <input type="date" className="fv-input w-100" value={date} onChange={(e) => { setDate(e.target.value); setError(null); }} {...p} />}</FormField>
        <FormField label="Name" required error={error}>{(p) => <input className="fv-input w-100" maxLength={80} autoFocus placeholder="Diwali" value={name} onChange={(e) => { setName(e.target.value); setError(null); }} {...p} />}</FormField>
        {canBusiness && <label className="d-flex align-items-start gap-2" style={{ fontSize: "0.88rem" }}><input type="checkbox" className="form-check-input mt-1" checked={all} onChange={(e) => setAll(e.target.checked)} /><span><strong>For every outlet</strong><span className="d-block text-secondary">Otherwise it is only for this outlet.</span></span></label>}
      </div>
    </Modal>
  );
}
