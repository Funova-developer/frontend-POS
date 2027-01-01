"use client";

import { useCallback, useEffect, useState } from "react";
import { FaCamera, FaHistory, FaLock, FaUndo } from "react-icons/fa";
import type { AttendanceApi, DayDetail, Punch, SettableStatus } from "../../lib/api/attendanceApi";
import { dateTimeText, flagText, historyLine, isTimed, longDay, minutesText, reasonOk, SOURCE_TEXT, STATUS_TEXT, timeInput, timeOk, timeText } from "../../lib/attendanceText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import StatusChip from "../ui/StatusChip";
import { errText, Note, PersonCell, StatusPill, Swatch } from "./shared";

const GROUPS: Array<{ title: string; items: SettableStatus[] }> = [
  { title: "At work", items: ["present", "half_day", "on_duty"] },
  { title: "Not at work", items: ["absent"] },
  { title: "Day off", items: ["week_off", "holiday"] },
  { title: "Leave", items: ["leave_paid", "leave_sick", "leave_casual", "leave_unpaid"] },
];

/** One person on one day: what the punches say, what a manager wrote, and the way to change it (always with a reason). */
export default function MarkDialog({ api, employeeId, date, canMark, onClose, onChanged }: {
  api: AttendanceApi; employeeId: string | null; date: string; canMark: boolean; onClose: () => void; onChanged: () => void;
}) {
  const { busy, run } = useAction();
  const [d, setD] = useState<DayDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<SettableStatus>("present");
  const [inTime, setInTime] = useState(""); const [outTime, setOutTime] = useState("");
  const [note, setNote] = useState(""); const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [auto, setAuto] = useState(false);
  const [dismiss, setDismiss] = useState<Punch | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!employeeId) return;
    try {
      const x = await api.day(employeeId, date);
      setD(x); setError(null);
      const st = x.status && x.status !== "incomplete" ? x.status : x.state === "not_in_yet" || x.unmarked ? "present" : "present";
      setStatus(st as SettableStatus); setInTime(timeInput(x.day?.in_at)); setOutTime(timeInput(x.day?.out_at)); setNote(x.day?.note ?? ""); setReason(""); setFormError(null);
    } catch (e) { setError(errText(e)); }
  }, [api, employeeId, date]);
  useEffect(() => { const t = setTimeout(() => { setD(null); setError(null); void load(); }, 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);

  if (!employeeId) return null;
  const editable = !!d && d.can_edit && canMark && !d.locked;
  // The first mark of a day needs no reason. Changing a day that already says something asks why, and the reason is kept in the history.
  const isChange = !!d && !!d.status && !d.unmarked;

  const save = async () => {
    if (!d) return;
    if (isChange && !reasonOk(reason)) return setFormError("Write why you are changing this day (at least a few letters). It is kept in the history.");
    if (isTimed(status)) {
      if (inTime && !timeOk(inTime)) return setFormError("Write the time they came, like 09:30.");
      if (outTime && !timeOk(outTime)) return setFormError("Write the time they left, like 18:00.");
      if (outTime && !inTime) return setFormError("Write the time they came as well.");
    }
    setFormError(null);
    const body = { status, reason: isChange ? reason.trim() : reason.trim() || "Marked by hand", ...(isTimed(status) && inTime ? { in_time: inTime } : {}), ...(isTimed(status) && outTime ? { out_time: outTime } : {}), ...(note.trim() ? { note: note.trim() } : {}) };
    const r = await run(() => api.mark(d.employee.id, date, body), { success: "Day saved", onError: (m) => setFormError(m), silent: true });
    if (r) { setD(r); onChanged(); onClose(); }
  };
  const backToAuto = async (why?: string) => {
    if (!d) return;
    const r = await run(() => api.backToAuto(d.employee.id, date, why ?? ""), { success: "The day follows the punches again", silent: true, onError: (m) => setFormError(m) });
    if (r) { setAuto(false); onChanged(); onClose(); }
  };
  const ignore = async (why?: string) => {
    if (!dismiss) return;
    const r = await run(() => api.ignorePunch(dismiss.id, why ?? ""), { success: "Punch dismissed", silent: true, onError: (m) => setFormError(m) });
    if (r) { setDismiss(null); onChanged(); void load(); }
  };
  const showPhoto = async (p: Punch) => {
    const r = await run(() => api.selfie(p.id), { errorTitle: "Could not open the photo" });
    if (r) setPhoto(URL.createObjectURL(r.blob));
  };

  return (
    <>
      <Modal open onClose={onClose} size="lg" title={d ? d.employee.name : "Attendance"} description={longDay(date)} dismissible={!busy} dirty={!!d && editable && (reason.trim().length > 0 || note.trim() !== (d.day?.note ?? ""))}
        footer={editable ? (
          <>
            {d?.day?.is_manual && <Button variant="ghost" leftIcon={<FaUndo />} onClick={() => setAuto(true)} disabled={busy}>Follow the punches again</Button>}
            <Button variant="secondary" onClick={onClose} disabled={busy}>Close</Button>
            <Button onClick={() => void save()} loading={busy}>{isChange ? "Save the change" : "Save the day"}</Button>
          </>
        ) : <Button variant="secondary" onClick={onClose}>Close</Button>}>
        {error && !d ? <ErrorState message={error} onRetry={() => void load()} /> : !d ? <LoadingState label="Opening the day..." /> : (
          <div className="at-md">
            <div className="at-mdhero">
              <PersonCell name={d.employee.name} code={d.employee.code} />
              <div className="d-flex flex-wrap align-items-center gap-2">
                <StatusPill status={d.status} unmarked={d.unmarked} state={d.state} text={d.status_text ?? undefined} />
                {d.day?.is_manual && <StatusChip tone="info" dot={false}>Set by a manager</StatusChip>}
              </div>
            </div>
            {d.holiday_name && <Note tone="info">Holiday: {d.holiday_name}</Note>}
            {d.locked && <Note tone="warning"><FaLock className="me-2" aria-hidden="true" />This month is locked. Only the owner can open it again.</Note>}
            {!d.locked && !d.can_edit && <Note>This day is too old for you to change. Ask the owner.</Note>}
            {d.unmarked && <Note tone="warning">Nobody came and nobody wrote this day, so it counts as absent. Mark it if that is wrong.</Note>}

            {d.day && (d.day.in_at || d.day.out_at) && (
              <div className="at-mdtiles">
                {[["Came", timeText(d.day.in_at)], ["Left", timeText(d.day.out_at)], ["Worked", minutesText(d.day.worked_minutes)],
                  ...(d.punches.length > 0 ? [["Late by", d.day.late_minutes ? minutesText(d.day.late_minutes) : "On time"], ["Left early", d.day.early_out_minutes ? minutesText(d.day.early_out_minutes) : "No"], ["Overtime", d.day.overtime_minutes ? minutesText(d.day.overtime_minutes) : "No"]] : [])].map(([k, v]) => (
                  <div key={k}><span>{k}</span><b>{v}</b></div>
                ))}
              </div>
            )}
            {d.day && d.day.flags.length > 0 && <div className="d-flex flex-wrap gap-2">{d.day.flags.map((f) => <StatusChip key={f} tone="warning" dot={false}>{flagText(f)}</StatusChip>)}</div>}
            {d.day?.note && <div className="at-mdnote"><span>Note</span>{d.day.note}</div>}

            {d.punches.length > 0 && (
              <section aria-label="Punches of the day">
                <h3 className="at-mdh">Punches of the day</h3>
                <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
                  {d.punches.map((p) => (
                    <li key={p.id} className="at-mdpunch" style={{ opacity: p.ignored ? 0.6 : 1 }}>
                      <span className="fw-semibold" style={{ minWidth: 76, fontVariantNumeric: "tabular-nums", textDecoration: p.ignored ? "line-through" : undefined }}>{timeText(p.at)}</span>
                      <StatusChip tone={p.direction === "out" ? "neutral" : "success"} dot={false}>{p.direction === "out" ? "Out" : "In"}</StatusChip>
                      <span className="text-secondary" style={{ fontSize: "0.82rem" }}>{SOURCE_TEXT[p.source].title}{p.created_by_name ? ` · ${p.created_by_name}` : ""}</span>
                      {p.geo_ok === false && <StatusChip tone="warning" dot={false}>Away from the outlet</StatusChip>}
                      {p.note && <span className="text-secondary" style={{ fontSize: "0.82rem" }}>“{p.note}”</span>}
                      {p.ignored && <span className="text-secondary" style={{ fontSize: "0.82rem" }}>Dismissed{p.ignored_by_name ? ` by ${p.ignored_by_name}` : ""}: {p.ignored_reason}</span>}
                      <span className="ms-auto d-flex gap-2">
                        {p.has_selfie && <Button size="sm" variant="ghost" leftIcon={<FaCamera />} onClick={() => void showPhoto(p)} disabled={busy}>Photo</Button>}
                        {editable && !p.ignored && <Button size="sm" variant="danger-soft" onClick={() => setDismiss(p)} disabled={busy}>Dismiss</Button>}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {editable && (
              <section aria-label="Mark the day" className="at-mdform">
                <h3 className="at-mdh">{isChange ? "Change this day" : "Mark this day"}</h3>
                <div className="at-opts" role="radiogroup" aria-label="Status">
                  {GROUPS.map((g) => (
                    <div key={g.title} className="at-optg">
                      <div className="at-optt">{g.title}</div>
                      <div className="at-optrow">
                        {g.items.map((s) => (
                          <button key={s} type="button" role="radio" aria-checked={status === s} className={`at-opt${status === s ? " on" : ""}`} onClick={() => setStatus(s)}>
                            <Swatch status={s} size={22} />{STATUS_TEXT[s].title}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="at-mdhelp">{STATUS_TEXT[status].help}</div>
                {isTimed(status) && (
                  <div className="row g-3">
                    <div className="col-6"><FormField label="Came at" optional>{(p) => <input type="time" className="fv-input w-100" value={inTime} onChange={(e) => setInTime(e.target.value)} {...p} />}</FormField></div>
                    <div className="col-6"><FormField label="Left at" optional hint="Leaving before coming means the next morning.">{(p) => <input type="time" className="fv-input w-100" value={outTime} onChange={(e) => setOutTime(e.target.value)} {...p} />}</FormField></div>
                  </div>
                )}
                <FormField label="Note" optional>{(p) => <input className="fv-input w-100" maxLength={300} placeholder="For example: went to the market for stock" value={note} onChange={(e) => setNote(e.target.value)} {...p} />}</FormField>
                {isChange ? (
                  <FormField label="Why are you changing this day?" required error={formError} hint="It is kept in the history with your name. Nothing is ever erased.">
                    {(p) => <input className="fv-input w-100" maxLength={300} placeholder="For example: machine was not working" value={reason} onChange={(e) => { setReason(e.target.value); setFormError(null); }} {...p} />}
                  </FormField>
                ) : formError && <div className="text-danger" style={{ fontSize: "0.85rem" }} role="alert">{formError}</div>}
              </section>
            )}

            {d.history.length > 0 && (
              <details className="at-mdhist" open={!editable}>
                <summary><FaHistory aria-hidden="true" size={12} /> History ({d.history.length})</summary>
                <ul className="at-time">
                  {d.history.map((h, i) => (
                    <li key={i}>
                      <div><strong>{h.by_name ?? "The system"}</strong> <span className="text-secondary">· {dateTimeText(h.at)}</span></div>
                      <div className="fw-semibold">{historyLine(h).title}</div>
                      {historyLine(h).changes.map((c) => <div key={c} style={{ fontVariantNumeric: "tabular-nums" }}>{c}</div>)}
                      {h.reason && <div className="text-secondary">Reason: {h.reason}</div>}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog open={auto} title="Follow the punches again?" description="The hand-written status is taken away and the day is worked out from the punches again. The change is kept in the history." confirmLabel="Follow the punches" requireReason submitting={busy}
        error={formError} onCancel={() => setAuto(false)} onConfirm={(x) => void backToAuto(x.reason)} hint="You can always mark the day by hand again." />
      <ConfirmDialog open={!!dismiss} title="Dismiss this punch?" description={dismiss ? `The punch at ${timeText(dismiss.at)} stops counting. It stays in the list, crossed out, with your reason.` : ""} confirmLabel="Dismiss the punch" danger requireReason
        reasonSuggestions={["Punched by mistake", "Someone punched for them", "Wrong person"]} submitting={busy} error={formError} onCancel={() => setDismiss(null)} onConfirm={(x) => void ignore(x.reason)} />
      <Modal open={!!photo} onClose={() => setPhoto(null)} title="Photo taken with the punch" size="md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo && <img src={photo} alt="Photo taken when they punched" className="w-100 rounded-3" />}
      </Modal>
    </>
  );
}
