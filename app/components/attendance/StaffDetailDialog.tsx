"use client";

import { useCallback, useEffect, useState } from "react";
import { FaArrowLeft, FaBan, FaEdit, FaExchangeAlt, FaKey, FaSignOutAlt, FaTrash, FaUndo, FaUserShield } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import type { AttendanceApi, Staff, StaffDetail } from "../../lib/api/attendanceApi";
import { orgApi } from "../../lib/api/orgApi";
import type { Outlet } from "../../lib/api/types";
import { longDay, pinOk, reasonOk, STAFF_STATUS_TEXT, weeklyOffText } from "../../lib/attendanceText";
import { todayYmd } from "../../lib/cashText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import StatusChip from "../ui/StatusChip";
import { StaffHistory, StaffMonth, StaffPay } from "./StaffSections";
import { errText, Note } from "./shared";

type Act = "pin" | "disable" | "enable" | "leave" | "rejoin" | "transfer" | "erase" | "delete" | null;

/** Everything about one person: who he is, what can be done with him, and what has been done so far. */
export default function StaffDetailDialog({ api, id, canManage, canErase, payrollOn, ways, outletId, onClose, onEdit, onChanged }: {
  api: AttendanceApi; id: string; canManage: boolean; canErase: boolean; payrollOn: boolean; ways: { counter: boolean; device: boolean; app: boolean }; outletId: string; onClose: () => void; onEdit: (s: Staff) => void; onChanged: () => void;
}) {
  const { can } = useAuth();
  const { busy, run } = useAction();
  const [d, setD] = useState<StaffDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [act, setAct] = useState<Act>(null);
  const [section, setSection] = useState<"details" | "month" | "pay" | "history">("details");
  const [actError, setActError] = useState<string | null>(null);
  const [pin, setPin] = useState(""); const [date, setDate] = useState(todayYmd()); const [why, setWhy] = useState("");
  const [outlets, setOutlets] = useState<Outlet[]>([]); const [to, setTo] = useState("");

  const load = useCallback(async () => { try { setD(await api.staffOne(id)); setError(null); } catch (e) { setError(errText(e)); } }, [api, id]);
  useEffect(() => { const t = setTimeout(() => { setD(null); void load(); }, 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => {
    if (act !== "transfer" || outlets.length) return;
    void orgApi.listOutlets().then((all) => setOutlets(all.filter((o) => o.id !== outletId && o.is_active !== false && can("attendance.manage", o.id)))).catch(() => setOutlets([]));
  }, [act, outlets.length, outletId, can]);

  const open = (a: Act) => { setAct(a); setActError(null); setPin(""); setWhy(""); setDate(todayYmd()); setTo(""); };
  const done = (text: string, close = false) => { setAct(null); onChanged(); if (close) onClose(); else void load(); void text; };

  const doStatus = async (action: "disable" | "enable" | "leave" | "rejoin", reason: string) => {
    if (!d) return;
    const r = await run(() => api.setStatus(d.id, { action, reason, ...(action === "leave" || action === "rejoin" ? { date } : {}) }), { success: { disable: "Switched off", enable: "Switched on", leave: "Marked as left", rejoin: "Taken back" }[action], silent: true, onError: setActError });
    if (r) done("");
  };
  const doPin = async () => {
    if (!d) return;
    if (!pinOk(pin)) return setActError("The PIN is 4 to 6 digits.");
    const r = await run(() => api.setPin(d.id, pin), { success: "PIN saved", silent: true, onError: setActError });
    if (r) done("");
  };
  const doTransfer = async () => {
    if (!d) return;
    if (!to) return setActError("Choose the outlet he is going to.");
    if (!reasonOk(why)) return setActError("Write why. It is kept in the history.");
    const r = await run(() => api.transfer(d.id, { to_outlet_id: to, reason: why.trim(), date }), { success: "Moved to the other outlet", silent: true, onError: setActError });
    if (r) done("", true);
  };
  const doErase = async (reason?: string) => {
    if (!d) return;
    const r = await run(() => api.erase(d.id, reason ?? ""), { success: "Personal details erased", silent: true, onError: setActError });
    if (r) done("");
  };
  const doDelete = async (reason?: string) => {
    if (!d) return;
    const r = await run(() => api.removeStaff(d.id, reason), { success: "Deleted", silent: true, onError: setActError });
    if (r) done("", true);
  };

  const left = d?.status === "left";
  const active = d?.status === "active";
  const disabled = d?.status === "disabled";
  const [openedAt] = useState(() => Date.now());
  const locked = !!d?.pin_locked_until && new Date(d.pin_locked_until).getTime() > openedAt;

  return (
    <>
      <div className="d-flex flex-column gap-3 at-profile">
        <div><Button variant="secondary" size="sm" leftIcon={<FaArrowLeft />} onClick={onClose}>Back to Team</Button></div>
        {error && !d ? <ErrorState message={error} onRetry={() => void load()} /> : !d ? <LoadingState label="Opening..." /> : (
          <>
            <section className="at-hero">
              <span className="av" aria-hidden="true">{d.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("")}</span>
              <div className="flex-grow-1" style={{ minWidth: 200 }}>
                <h2 className="mb-1">{d.name}</h2>
                <div className="text-secondary" style={{ fontSize: "0.9rem" }}>{[d.code, d.designation, d.phone].filter(Boolean).join(" · ")}</div>
                <div className="d-flex flex-wrap gap-2 mt-2">
                  <StatusChip tone={STAFF_STATUS_TEXT[d.status].tone}>{STAFF_STATUS_TEXT[d.status].title}</StatusChip>
                  <StatusChip tone="neutral" dot={false}>{d.shift_name ?? "No fixed shift"}</StatusChip>
                  <StatusChip tone={d.user_id ? "info" : "neutral"} dot={false}>{d.user_id ? "Has a login" : "No login"}</StatusChip>
                </div>
              </div>
              <div className="at-tiles">
                <div><span>Joined</span><b>{longDay(d.joining_date)}</b></div>
                <div><span>Weekly day off</span><b>{weeklyOffText(d.weekly_off)}</b></div>
              </div>
            </section>
            {d.erased && <Note>His personal details were erased. Only the days and punches are kept for the books.</Note>}
            {left && <Note>He left{d.leaving_date ? ` after ${longDay(d.leaving_date)}` : ""}{d.left_reason ? `: ${d.left_reason}` : ""}. His days stay in the register.</Note>}
            {disabled && <Note tone="warning">He is switched off. He cannot punch and is not marked absent while he is off.</Note>}
            {locked && <Note tone="danger">His code is locked for a few minutes because of wrong PINs. Setting a new PIN opens it at once.</Note>}

            <div className="at-seg align-self-start" role="tablist" aria-label="About him">
              {([["details", "Details"], ["month", "Attendance"], ...(payrollOn ? [["pay", "Pay"]] : []), ["history", "History"]] as Array<[typeof section, string]>).map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={section === k} onClick={() => setSection(k)}>{t}</button>)}
            </div>

            {section === "details" && (
              <div className="at-prof">
                <div className="d-flex flex-column gap-3">
                  <section className="at-pcard">
                    <h3>Work here</h3>
                    <dl className="at-facts">
                      <div><dt>First day of work</dt><dd>{longDay(d.joining_date)}</dd></div>
                      <div><dt>At this outlet since</dt><dd>{longDay(d.outlet_since)}</dd></div>
                      <div><dt>Shift</dt><dd>{d.shift_name ?? "No fixed shift"}</dd></div>
                      <div><dt>Weekly day off</dt><dd>{weeklyOffText(d.weekly_off)}</dd></div>
                      <div><dt>Section</dt><dd>{d.department ?? "-"}</dd></div>
                      <div><dt>Role</dt><dd>{d.designation ?? "-"}</dd></div>
                    </dl>
                  </section>
                  <section className="at-pcard">
                    <h3>Sign-in and punching</h3>
                    <dl className="at-facts">
                      <div><dt>Login</dt><dd>{d.user_id ? (ways.app ? "Linked. He can punch from the app" : "Linked. He can see his days and ask for leave") : "None"}</dd></div>
                      {ways.counter && <div><dt>Counter PIN</dt><dd>{d.has_pin ? "Set" : "Not set. He cannot punch at the counter"}</dd></div>}
                      {ways.device && <div><dt>Machine number</dt><dd>{d.device_user_id ?? "-"}</dd></div>}
                      <div><dt>Phone</dt><dd>{d.phone ?? "-"}</dd></div>
                    </dl>
                    {!ways.counter && !ways.device && !ways.app && <p className="text-secondary mb-0 mt-3" style={{ fontSize: "0.85rem" }}>Punching is off here, so his days are marked by hand.</p>}
                  </section>
                  {d.note && <section className="at-pcard"><h3>Note</h3><p className="mb-0">{d.note}</p></section>}
                </div>
                <aside className="d-flex flex-column gap-3">
                  {canManage && !d.erased && (
                    <section className="at-pcard">
                      <h3>What you can do</h3>
                      <div className="at-actions">
                        {!left && <Button variant="soft" leftIcon={<FaEdit />} onClick={() => onEdit(d)}>Change details</Button>}
                        {!left && ways.counter && <Button variant="soft" leftIcon={<FaKey />} onClick={() => open("pin")}>{d.has_pin ? "New PIN" : "Set a PIN"}</Button>}
                        {active && <Button variant="secondary" leftIcon={<FaBan />} onClick={() => open("disable")}>Switch off</Button>}
                        {disabled && <Button variant="secondary" leftIcon={<FaUndo />} onClick={() => open("enable")}>Switch on</Button>}
                        {!left && <Button variant="secondary" leftIcon={<FaExchangeAlt />} onClick={() => open("transfer")}>Move to another outlet</Button>}
                        {!left && <Button variant="secondary" leftIcon={<FaSignOutAlt />} onClick={() => open("leave")}>He has left</Button>}
                        {left && <Button variant="secondary" leftIcon={<FaUndo />} onClick={() => open("rejoin")}>Take him back</Button>}
                      </div>
                    </section>
                  )}
                  {(canManage || canErase) && (
                    <section className="at-pcard">
                      <h3>Remove</h3>
                      <div className="at-actions">
                        {canErase && left && !d.erased && <Button variant="danger-soft" leftIcon={<FaUserShield />} onClick={() => open("erase")}>Erase personal details</Button>}
                        {canManage && d.can_delete && <Button variant="danger-soft" leftIcon={<FaTrash />} onClick={() => open("delete")}>Delete this record</Button>}
                      </div>
                      {canManage && !d.can_delete && <p className="text-secondary mb-0" style={{ fontSize: "0.82rem" }}>This record cannot be deleted because it has attendance. Mark him as left instead; his days are kept for your books.</p>}
                    </section>
                  )}
                </aside>
              </div>
            )}
            {section === "month" && <StaffMonth api={api} person={d} today={todayYmd()} />}
            {section === "pay" && payrollOn && <StaffPay api={api} person={d} />}
            {section === "history" && <StaffHistory api={api} person={d} />}
          </>
        )}
      </div>

      {act === "pin" && (
        <Modal open onClose={() => setAct(null)} size="sm" title="Counter PIN" description="He types his code and this PIN at the counter." dismissible={!busy}
          footer={<><Button variant="secondary" onClick={() => setAct(null)} disabled={busy}>Cancel</Button><Button onClick={() => void doPin()} loading={busy}>Save the PIN</Button></>}>
          <FormField label="New PIN" required error={actError} hint="4 to 6 digits. Tell it to him privately. It is never shown again.">
            {(p) => <input className="fv-input w-100" inputMode="numeric" autoComplete="off" autoFocus maxLength={6} value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setActError(null); }} {...p} />}
          </FormField>
        </Modal>
      )}
      {(act === "leave" || act === "rejoin") && (
        <Modal open onClose={() => setAct(null)} size="sm" title={act === "leave" ? "He has left" : "Take him back"} description={act === "leave" ? "His days stay in the register. He can be taken back later." : "He works again from the day you choose."} dismissible={!busy}
          footer={<><Button variant="secondary" onClick={() => setAct(null)} disabled={busy}>Cancel</Button><Button onClick={() => reasonOk(why) ? void doStatus(act, why.trim()) : setActError("Write why. It is kept in the history.")} loading={busy}>{act === "leave" ? "Mark as left" : "Take him back"}</Button></>}>
          <div className="d-flex flex-column gap-3">
            <FormField label={act === "leave" ? "Last day of work" : "Back from"}>{(p) => <input type="date" className="fv-input w-100" value={date} max={act === "rejoin" ? todayYmd() : undefined} onChange={(e) => setDate(e.target.value)} {...p} />}</FormField>
            <FormField label={act === "leave" ? "Why did he leave?" : "Why?"} required error={actError}>{(p) => <input className="fv-input w-100" maxLength={300} placeholder={act === "leave" ? "For example: resigned, found another job" : ""} value={why} onChange={(e) => { setWhy(e.target.value); setActError(null); }} {...p} />}</FormField>
          </div>
        </Modal>
      )}
      {act === "transfer" && (
        <Modal open onClose={() => setAct(null)} size="sm" title="Move to another outlet" description="His old days stay here. From the day you choose he is marked at the new outlet." dismissible={!busy}
          footer={<><Button variant="secondary" onClick={() => setAct(null)} disabled={busy}>Cancel</Button><Button onClick={() => void doTransfer()} loading={busy}>Move him</Button></>}>
          <div className="d-flex flex-column gap-3">
            {outlets.length === 0 ? <Note>You are not allowed to move staff to any other outlet.</Note> : (
              <FormField label="New outlet" required>{() => <Select value={to} onValueChange={setTo} aria-label="New outlet" placeholder="Choose the outlet" options={outlets.map((o) => ({ value: o.id, label: o.name }))} />}</FormField>
            )}
            <FormField label="First day there"><input type="date" className="fv-input w-100" value={date} max={todayYmd()} onChange={(e) => setDate(e.target.value)} /></FormField>
            <FormField label="Why?" required error={actError}>{(p) => <input className="fv-input w-100" maxLength={300} value={why} onChange={(e) => { setWhy(e.target.value); setActError(null); }} {...p} />}</FormField>
          </div>
        </Modal>
      )}
      <ConfirmDialog open={act === "disable"} title="Switch him off?" description="He cannot punch while he is off, and he is not counted absent. Use it for a long leave. Switch him on to bring him back." confirmLabel="Switch off" requireReason submitting={busy} error={actError}
        onCancel={() => setAct(null)} onConfirm={(x) => void doStatus("disable", x.reason ?? "")} hint="You can switch him on again any time." />
      <ConfirmDialog open={act === "enable"} title="Switch him on?" description="He can punch again, and his days are marked from today." confirmLabel="Switch on" requireReason submitting={busy} error={actError} onCancel={() => setAct(null)} onConfirm={(x) => void doStatus("enable", x.reason ?? "")} />
      <ConfirmDialog open={act === "erase"} title="Erase his personal details?" description="His name becomes “Former staff” with his code, and his phone, notes and photos are removed. His days and punches stay for the books. This cannot be undone." confirmLabel="Erase" danger requireReason
        requireConfirmText={d?.code} submitting={busy} error={actError} onCancel={() => setAct(null)} onConfirm={(x) => void doErase(x.reason)} />
      <ConfirmDialog open={act === "delete"} title="Delete this record?" description="Only possible because nothing was ever recorded for him. This is for a person added by mistake. It cannot be undone." confirmLabel="Delete" danger requireReason reasonOptional submitting={busy} error={actError}
        onCancel={() => setAct(null)} onConfirm={(x) => void doDelete(x.reason)} />
    </>
  );
}
