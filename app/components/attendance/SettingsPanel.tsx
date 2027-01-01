"use client";

import { useState } from "react";
import { FaCrosshairs } from "react-icons/fa";
import type { AttendanceApi, SelfieMode, Settings } from "../../lib/api/attendanceApi";
import { DAY_NAMES, DAY_SHORT, METHOD_TEXT, minutesText, SELFIE_TEXT } from "../../lib/attendanceText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Select from "../ui/Select";
import { Note, Toggle } from "./shared";

const num = (v: string): number | null => (v.trim() === "" || Number.isNaN(Number(v)) ? null : Number(v));

/** How the outlet takes attendance (which ways of punching are on) and its rules (hours, late, overtime, how far back a manager may edit). */
export default function SettingsPanel({ api, settings, canManage, canPayroll, onSaved }: { api: AttendanceApi; settings: Settings; canManage: boolean; canPayroll: boolean; onSaved: (s: Settings) => void }) {
  const { busy, run } = useAction();
  const [s, setS] = useState<Settings>(settings);
  const [err, setErr] = useState<string | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const dirty = JSON.stringify(s) !== JSON.stringify(settings);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => { setS((x) => ({ ...x, [k]: v })); setErr(null); };
  const none = !s.allow_kiosk && !s.allow_qr && !s.allow_self && !s.allow_device;

  const here = () => {
    if (!navigator.geolocation) return setErr("This device cannot tell where it is. Type the numbers.");
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setS((x) => ({ ...x, geo_lat: Math.round(p.coords.latitude * 1e6) / 1e6, geo_lng: Math.round(p.coords.longitude * 1e6) / 1e6 })); setGeoBusy(false); setErr(null); },
      () => { setGeoBusy(false); setErr("Could not find the place. Allow the location for this site, or type the numbers."); },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };

  const problems: string[] = [];
  if (s.half_day_minutes >= s.full_day_minutes) problems.push("A half day must be shorter than a full day.");
  if (s.overtime_on && s.overtime_after_minutes < s.full_day_minutes) problems.push("Overtime must start at or after the length of a full day.");
  if (s.geo_required && (s.geo_lat === null || s.geo_lng === null)) problems.push("To ask for the location, set where the outlet is.");
  if (s.qr_rotate_seconds !== 0 && s.qr_rotate_seconds < 30) problems.push("A changing QR code must change at least every 30 seconds (or use 0 for a printed one).");

  const leaveBad = [s.leave_paid_days, s.leave_sick_days, s.leave_casual_days].some((n) => !Number.isInteger(n) || n < 0 || n > 366);
  if (leaveBad) problems.push("Leave days a year must be whole numbers from 0 to 366.");

  const save = async () => {
    if (problems.length) return setErr(problems[0]);
    const patch: Record<string, unknown> = {};
    (Object.keys(s) as Array<keyof Settings>).forEach((k) => { if (["outlet_id", "revision", "updated_at", "updated_by_name"].includes(k)) return; if (JSON.stringify(s[k]) !== JSON.stringify(settings[k])) patch[k] = s[k]; });
    const r = await run(() => api.saveSettings(patch), { success: "Saved", silent: true, onError: setErr });
    if (r) { setS(r); onSaved(r); }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <section className="pos-surface-muted rounded-3 p-3" aria-labelledby="att-feat">
        <h3 id="att-feat" className="h6 fw-bold mb-1">What this outlet uses</h3>
        <p className="text-secondary mb-2" style={{ fontSize: "0.85rem" }}>Switch off what you do not need. Its tab and its settings disappear for everyone, and come back when you switch it on. Nothing is deleted.</p>
        <Toggle checked={s.feat_requests} disabled={!canManage} onChange={(v) => set("feat_requests", v)} title="Leave and correction requests" help="Staff ask for leave or a fix to a day, a manager answers." />
        <Toggle checked={s.feat_punches} disabled={!canManage} onChange={(v) => set("feat_punches", v)} title="List of every punch" help="See each punch, dismiss a wrong one, add one by hand." />
        <Toggle checked={s.feat_overview} disabled={!canManage} onChange={(v) => set("feat_overview", v)} title="Overview with charts" help="Attendance rate, late arrivals and the days people miss." />
        <Toggle checked={s.feat_reports} disabled={!canManage} onChange={(v) => set("feat_reports", v)} title="Reports and downloads" help="Summary and day-wise reports as Excel, CSV or print." />
        <Toggle checked={s.feat_payroll} disabled={!canPayroll} onChange={(v) => set("feat_payroll", v)} title="Payroll (owner only)" help={canPayroll ? "Salary, advances, bonus and payslips worked out from attendance." : "Only the owner can switch payroll on or off."} />
      </section>

      <section className="pos-surface-muted rounded-3 p-3" aria-labelledby="att-ways">
        <h3 id="att-ways" className="h6 fw-bold mb-1">How staff punch</h3>
        <p className="text-secondary mb-2" style={{ fontSize: "0.85rem" }}>Switch on every way you want to use. Managers can always mark a day by hand. Staff who cannot punch are marked by a manager.</p>
        {none && <Note tone="warning">Every way of punching is off, so punches will only come from managers.</Note>}
        <Toggle checked={s.allow_kiosk} disabled={!canManage} onChange={(v) => set("allow_kiosk", v)} title={METHOD_TEXT.kiosk.title} help={METHOD_TEXT.kiosk.help} />
        <Toggle checked={s.allow_qr} disabled={!canManage} onChange={(v) => set("allow_qr", v)} title={METHOD_TEXT.qr.title} help={METHOD_TEXT.qr.help} />
        <Toggle checked={s.allow_self} disabled={!canManage} onChange={(v) => set("allow_self", v)} title={METHOD_TEXT.self.title} help={METHOD_TEXT.self.help} />
        {s.allow_self && <div className="ps-5"><Toggle checked={s.self_needs_qr} disabled={!canManage} onChange={(v) => set("self_needs_qr", v)} title="The app punch also needs the QR code" help="He must scan the outlet's QR code first, so nobody punches from home." /></div>}
        <Toggle checked={s.allow_device} disabled={!canManage} onChange={(v) => set("allow_device", v)} title={METHOD_TEXT.device.title} help={METHOD_TEXT.device.help} />
      </section>

      {s.feat_requests && <section className="pos-surface-muted rounded-3 p-3" aria-labelledby="att-leave">
        <h3 id="att-leave" className="h6 fw-bold mb-1">Leave in a year</h3>
        <p className="text-secondary mb-3" style={{ fontSize: "0.85rem" }}>How many days of each kind a person can take from 1 January to 31 December. Unpaid leave has no limit. A manager can still approve more, on purpose.</p>
        <div className="row g-3">
          {([["leave_paid_days", "Paid leave"], ["leave_sick_days", "Sick leave"], ["leave_casual_days", "Casual leave"]] as const).map(([k, label]) => (
            <div key={k} className="col-md-4"><FormField label={label} hint="Days a year.">{(p) => <input type="number" min={0} max={366} step={1} className="fv-input w-100" disabled={!canManage} value={s[k]} onChange={(e) => set(k, e.target.value === "" ? 0 : Math.trunc(Number(e.target.value)))} {...p} />}</FormField></div>
          ))}
        </div>
      </section>}

      {(s.allow_qr || s.allow_self) && (
        <section className="pos-surface-muted rounded-3 p-3" aria-labelledby="att-phone">
          <h3 id="att-phone" className="h6 fw-bold mb-1">Punching from a phone</h3>
          <p className="text-secondary mb-3" style={{ fontSize: "0.85rem" }}>Extra checks, so a punch really means the person was there.</p>
          <div className="row g-3">
            <div className="col-md-6"><FormField label="Photo with the punch" hint="The person takes a small photo of his face. Managers can open it later.">{() => <Select value={s.selfie_mode} onValueChange={(v) => set("selfie_mode", v as SelfieMode)} disabled={!canManage} aria-label="Photo" options={(Object.keys(SELFIE_TEXT) as SelfieMode[]).map((k) => ({ value: k, label: SELFIE_TEXT[k] }))} />}</FormField></div>
            <div className="col-md-6"><FormField label="QR code" hint="A printed code stays the same. A code shown on a screen changes, so a photo of it is useless later.">{() => <Select value={s.qr_rotate_seconds === 0 ? "0" : "x"} disabled={!canManage} onValueChange={(v) => set("qr_rotate_seconds", v === "0" ? 0 : 120)} aria-label="QR code type" options={[{ value: "0", label: "Printed, stays the same" }, { value: "x", label: "Shown on a screen, changes often" }]} />}</FormField></div>
            {s.qr_rotate_seconds !== 0 && <div className="col-md-6"><FormField label="Changes every (seconds)" hint="30 to 3600.">{(p) => <input type="number" min={30} max={3600} className="fv-input w-100" disabled={!canManage} value={s.qr_rotate_seconds} onChange={(e) => set("qr_rotate_seconds", num(e.target.value) ?? 0)} {...p} />}</FormField></div>}
          </div>
          <div className="mt-2"><Toggle checked={s.geo_required} disabled={!canManage} onChange={(v) => set("geo_required", v)} title="Only near the outlet" help="The phone's location is asked for, and a punch from far away is refused." /></div>
          {s.geo_required && (
            <div className="row g-3 align-items-end">
              <div className="col-6 col-md-3"><FormField label="Latitude">{(p) => <input className="fv-input w-100" inputMode="decimal" disabled={!canManage} value={s.geo_lat ?? ""} onChange={(e) => set("geo_lat", num(e.target.value))} {...p} />}</FormField></div>
              <div className="col-6 col-md-3"><FormField label="Longitude">{(p) => <input className="fv-input w-100" inputMode="decimal" disabled={!canManage} value={s.geo_lng ?? ""} onChange={(e) => set("geo_lng", num(e.target.value))} {...p} />}</FormField></div>
              <div className="col-6 col-md-3"><FormField label="How near (metres)" hint="20 to 5000">{(p) => <input type="number" min={20} max={5000} className="fv-input w-100" disabled={!canManage} value={s.geo_radius_m} onChange={(e) => set("geo_radius_m", num(e.target.value) ?? 150)} {...p} />}</FormField></div>
              <div className="col-6 col-md-3"><Button variant="secondary" leftIcon={<FaCrosshairs />} onClick={here} loading={geoBusy} disabled={!canManage} block>I am at the outlet now</Button></div>
            </div>
          )}
        </section>
      )}

      <section className="pos-surface-muted rounded-3 p-3" aria-labelledby="att-rules">
        <h3 id="att-rules" className="h6 fw-bold mb-1">Hours and rules</h3>
        <p className="text-secondary mb-3" style={{ fontSize: "0.85rem" }}>Used for staff who have no shift. A shift can have its own hours.</p>
        <div className="row g-3">
          <div className="col-6 col-md-4"><FormField label="Full day (minutes)" hint={`= ${minutesText(s.full_day_minutes)} of work`}>{(p) => <input type="number" min={60} max={1440} className="fv-input w-100" disabled={!canManage} value={s.full_day_minutes} onChange={(e) => set("full_day_minutes", num(e.target.value) ?? 480)} {...p} />}</FormField></div>
          <div className="col-6 col-md-4"><FormField label="Half day (minutes)" hint={`= ${minutesText(s.half_day_minutes)}. Less than this is absent.`}>{(p) => <input type="number" min={30} max={1440} className="fv-input w-100" disabled={!canManage} value={s.half_day_minutes} onChange={(e) => set("half_day_minutes", num(e.target.value) ?? 240)} {...p} />}</FormField></div>
        </div>
        <details className="mt-3 at-more"><summary>More rules (late, overtime, how far back a manager may edit)</summary>
        <div className="row g-3 mt-1">
          <div className="col-6 col-md-4"><FormField label="Two punches count as one if closer than (minutes)" hint="Stops a double tap. 0 turns it off.">{(p) => <input type="number" min={0} max={60} className="fv-input w-100" disabled={!canManage} value={s.double_punch_minutes} onChange={(e) => set("double_punch_minutes", num(e.target.value) ?? 0)} {...p} />}</FormField></div>
          <div className="col-6 col-md-4"><FormField label="Late is counted after (minutes)" hint="He is on time up to this long after the shift starts.">{(p) => <input type="number" min={0} max={240} className="fv-input w-100" disabled={!canManage} value={s.grace_late_minutes} onChange={(e) => set("grace_late_minutes", num(e.target.value) ?? 0)} {...p} />}</FormField></div>
          <div className="col-6 col-md-4"><FormField label="Early leaving is counted after (minutes)" hint="Leaving this much before the end is fine.">{(p) => <input type="number" min={0} max={240} className="fv-input w-100" disabled={!canManage} value={s.grace_early_minutes} onChange={(e) => set("grace_early_minutes", num(e.target.value) ?? 0)} {...p} />}</FormField></div>
          <div className="col-6 col-md-4"><FormField label="A manager may change days up to (days back)" hint="Older days need the owner. 0 = today only.">{(p) => <input type="number" min={0} max={60} className="fv-input w-100" disabled={!canManage} value={s.edit_window_days} onChange={(e) => set("edit_window_days", num(e.target.value) ?? 0)} {...p} />}</FormField></div>
        </div>
        <div className="mt-2"><Toggle checked={s.overtime_on} disabled={!canManage} onChange={(v) => set("overtime_on", v)} title="Count overtime" help="Time worked after the full day is written as overtime." /></div>
        {s.overtime_on && <div className="row g-3"><div className="col-6 col-md-4"><FormField label="Overtime starts after (minutes)" hint={`= ${minutesText(s.overtime_after_minutes)} of work`}>{(p) => <input type="number" min={60} max={1440} className="fv-input w-100" disabled={!canManage} value={s.overtime_after_minutes} onChange={(e) => set("overtime_after_minutes", num(e.target.value) ?? 540)} {...p} />}</FormField></div></div>}
        </details>
        <FormField label="Usual weekly day off" hint="New staff start with these days off. Each person can have his own." className="mt-3">
          {() => <div className="d-flex flex-wrap gap-2" role="group" aria-label="Usual weekly day off">{DAY_SHORT.map((d, i) => { const on = s.weekly_off.includes(i); return <button key={d} type="button" disabled={!canManage} aria-pressed={on} title={DAY_NAMES[i]} className={`pos-pill ${on ? "active" : ""}`} onClick={() => set("weekly_off", on ? s.weekly_off.filter((x) => x !== i) : [...s.weekly_off, i])}>{d}</button>; })}</div>}
        </FormField>
      </section>

      {err && <div className="alert alert-danger py-2 px-3 mb-0" role="alert" style={{ fontSize: "0.85rem" }}>{err}</div>}
      {canManage && (
        <div className="d-flex flex-wrap align-items-center gap-3">
          <Button onClick={() => void save()} loading={busy} disabled={!dirty}>Save the settings</Button>
          {dirty && <Button variant="ghost" onClick={() => { setS(settings); setErr(null); }} disabled={busy}>Undo my changes</Button>}
          {settings.updated_by_name && <span className="text-secondary" style={{ fontSize: "0.78rem" }}>Last changed by {settings.updated_by_name}</span>}
        </div>
      )}
      {!canManage && <Note>You can see these settings but only a manager can change them.</Note>}
    </div>
  );
}
