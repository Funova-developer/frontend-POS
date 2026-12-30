"use client";

import { useState } from "react";
import { FaClock } from "react-icons/fa";
import { outreachApi, type OutreachApi, type Recipient, type Schedule } from "../lib/api/outreachApi";
import { insightsApi } from "../lib/api/insightsApi";
import { cell, humanCode, todayIso, type Row } from "../lib/autoView";
import { useAction } from "../lib/useAction";
import { useLoad } from "../lib/useLoad";
import { DataTable } from "./data/AutoView";
import OutletPage from "./data/OutletPage";
import Button from "./ui/Button";
import ConfirmDialog from "./ui/ConfirmDialog";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import Select from "./ui/Select";
import StatusChip from "./ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

const FREQUENCY = ["daily", "weekly", "monthly", "month_end", "quarterly", "half_yearly", "yearly", "every_n_days", "once", "on_day_close"];
const PERIOD = ["yesterday", "today", "last_week", "week_to_date", "last_7_days", "last_30_days", "last_month", "month_to_date", "last_quarter", "quarter_to_date", "last_year", "year_to_date"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const opts = (v: string[]) => v.map((x) => ({ value: x, label: humanCode(x) }));
const NEEDS_DAY = ["monthly", "quarterly", "half_yearly", "yearly"];

export default function SchedulesView() {
  return (
    <OutletPage permissions={["report.schedule"]} badge="Scheduled reports" title="Reports sent by themselves" icon={<FaClock />} subtitle="Send reports, Tally files or reminders by e-mail or WhatsApp every day, week, month, or when the day is closed.">
      {(outletId) => <Inner outletId={outletId} />}
    </OutletPage>
  );
}

function Inner({ outletId }: { outletId: string }) {
  const [api] = useState(() => outreachApi(outletId));
  const list = useLoad(() => api.schedules(), [api]);
  const [edit, setEdit] = useState<Schedule | "new" | null>(null);
  const [people, setPeople] = useState<string | null>(null);
  const [history, setHistory] = useState<Row[] | null>(null);
  const [remove, setRemove] = useState<Schedule | null>(null);
  const { busy, run } = useAction();
  const showHistory = (id?: string) => void run(() => api.deliveries(id)).then((r) => r && setHistory(r.data));
  const current = list.data?.data.find((s) => s.id === people);
  return (
    <div className="pos-surface p-3 p-md-4 d-flex flex-column gap-3">
      <div className="d-flex gap-2"><Button onClick={() => setEdit("new")}>New schedule</Button><Button variant="secondary" disabled={busy} onClick={() => showHistory()}>Everything sent</Button></div>
      {list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : !list.data ? <LoadingState /> : !list.data.data.length ? <EmptyState title="No schedule yet" /> : list.data.data.map((s) => (
        <div key={s.id} className="border rounded-3 p-3 d-flex flex-column gap-2">
          <div className="d-flex flex-wrap gap-2 align-items-center">
            <span className="fw-bold">{s.name}</span><StatusChip tone={s.is_active ? "success" : "neutral"}>{s.is_active ? "On" : "Paused"}</StatusChip>
          </div>
          <div className="text-secondary" style={{ fontSize: "0.83rem" }}>
            {humanCode(s.kind)} · {humanCode(s.frequency)}{s.frequency !== "on_day_close" ? ` at ${s.time}` : ""} · {s.reports.map(humanCode).join(", ") || (s.reminder ? humanCode(s.reminder.type) : "-")} · {s.recipients.length} people{s.next_run_at ? ` · next ${cell("at", s.next_run_at)}` : ""}{s.last_run_at ? ` · last ${cell("at", s.last_run_at)}` : ""}
          </div>
          <div className="d-flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setPeople(s.id)}>People</Button>
            <Button size="sm" variant="secondary" onClick={() => setEdit(s)}>Edit</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => api.runSchedule(s.id, false), { success: "Sending now", onSuccess: list.reload })}>Send now</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => api.runSchedule(s.id, true), { success: "Test is being sent" })}>Send a test</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => showHistory(s.id)}>History</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => api.changeSchedule(s.id, { is_active: !s.is_active }), { onSuccess: list.reload })}>{s.is_active ? "Pause" : "Resume"}</Button>
            <Button size="sm" variant="danger-soft" onClick={() => setRemove(s)}>Delete</Button>
          </div>
        </div>
      ))}
      {edit && <ScheduleDialog api={api} outletId={outletId} schedule={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); list.reload(); }} />}
      {current && <People api={api} schedule={current} onClose={() => setPeople(null)} reload={list.reload} />}
      <Modal open={!!history} onClose={() => setHistory(null)} title="Sent" size="xl">{history && (history.length ? <DataTable rows={history} /> : <p>Nothing sent yet.</p>)}</Modal>
      <ConfirmDialog open={!!remove} submitting={busy} danger title="Delete this schedule?" description={remove?.name ?? ""} confirmLabel="Delete"
        onCancel={() => setRemove(null)} onConfirm={() => void run(() => api.removeSchedule(remove!.id), { success: "Deleted", onSuccess: list.reload }).then(() => setRemove(null))} />
    </div>
  );
}

function ScheduleDialog({ api, outletId, schedule, onClose, onSaved }: { api: OutreachApi; outletId: string; schedule: Schedule | null; onClose: () => void; onSaved: () => void }) {
  const reportList = useLoad(() => insightsApi(outletId).reportList(), [outletId]);
  const [f, setF] = useState({
    name: schedule?.name ?? "", kind: schedule?.kind ?? "report", reports: schedule?.reports ?? ["sales"], format: schedule?.format ?? "pdf", frequency: schedule?.frequency ?? "daily", time: schedule?.time?.slice(0, 5) ?? "09:00",
    weekday: schedule?.weekday ?? 1, month_day: schedule?.month_day ?? 1, interval_n: schedule?.interval_n ?? 2, run_on: schedule?.run_on ?? todayIso(), period: schedule?.period ?? "yesterday", language: schedule?.language ?? "en",
    outlets: schedule && schedule.outlets === "all" ? "all" : "this", reminder: { type: schedule?.reminder?.type ?? "custom", text: schedule?.reminder?.text ?? "" },
  });
  const [who, setWho] = useState({ name: "", channel: "email", address: "" });
  const { busy, run } = useAction();
  const set = (patch: Partial<typeof f>) => setF((c) => ({ ...c, ...patch }));
  const save = () => {
    const body: Record<string, unknown> = {
      name: f.name.trim(), kind: f.kind, format: f.format, frequency: f.frequency, language: f.language,
      reports: f.kind === "report" ? f.reports : [],
      ...(f.frequency !== "on_day_close" ? { time: f.time, period: f.period } : {}),
      ...(f.frequency === "weekly" ? { weekday: f.weekday } : {}),
      ...(NEEDS_DAY.includes(f.frequency) ? { month_day: f.month_day } : {}),
      ...(f.frequency === "every_n_days" ? { interval_n: f.interval_n, run_on: f.run_on } : {}),
      ...(f.frequency === "once" ? { run_on: f.run_on } : {}),
      ...(f.kind === "reminder" ? { reminder: { type: f.reminder.type, ...(f.reminder.text.trim() ? { text: f.reminder.text.trim() } : {}) } } : {}),
    };
    // An outlet list that was picked elsewhere is left alone unless the choice here changes it.
    const before = schedule ? (schedule.outlets === "all" ? "all" : "this") : null;
    if (before !== f.outlets) body.outlets = f.outlets === "all" ? "all" : [outletId];
    if (!schedule && who.address.trim()) body.recipients = [{ name: who.name.trim() || who.address.trim(), channel: who.channel, address: who.address.trim() }];
    void run(() => (schedule ? api.changeSchedule(schedule.id, body) : api.addSchedule(body)), { success: "Saved", onSuccess: onSaved });
  };
  const valid = f.name.trim().length >= 2 && (f.kind !== "report" || f.reports.length > 0) && (f.kind !== "reminder" || f.reminder.type !== "custom" || !!f.reminder.text.trim());
  const field = (label: string, node: (id: string) => React.ReactNode) => <div className="col-md-6"><FormField label={label}>{(p) => node(p.id)}</FormField></div>;
  return (
    <Modal open onClose={onClose} title={schedule ? "Change schedule" : "New schedule"} dismissible={!busy} size="lg" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!valid} onClick={save}>Save</Button></>}>
      <div className="row g-3">
        {field("Name", (id) => <input id={id} className="form-control fv-input" maxLength={120} value={f.name} onChange={(e) => set({ name: e.target.value })} />)}
        {field("What to send", (id) => <Select id={id} value={f.kind} onValueChange={(v) => set({ kind: v as Schedule["kind"] })} options={[{ value: "report", label: "Reports" }, { value: "tally", label: "Tally files" }, { value: "reminder", label: "A reminder" }]} />)}
        {f.kind === "report" && (
          <div className="col-12"><div className="fv-label">Reports</div><div className="d-flex flex-wrap gap-3">
            {(reportList.data?.data ?? []).filter((r) => r.allowed).map((r) => <label key={r.key} className="d-flex gap-2 align-items-center"><input type="checkbox" className="form-check-input m-0" checked={f.reports.includes(r.key)} onChange={(e) => set({ reports: e.target.checked ? [...f.reports, r.key] : f.reports.filter((x) => x !== r.key) })} /> {r.label}</label>)}
          </div></div>
        )}
        {f.kind === "reminder" && (
          <>
            {field("About", (id) => <Select id={id} value={f.reminder.type} onValueChange={(v) => set({ reminder: { ...f.reminder, type: v } })} options={[{ value: "custom", label: "My own text" }, { value: "gst_due", label: "GST due dates" }, { value: "dues", label: "Customers who owe money" }, { value: "low_stock", label: "Low stock" }]} />)}
            {field("Message", (id) => <textarea id={id} className="form-control fv-input" rows={2} maxLength={400} value={f.reminder.text} onChange={(e) => set({ reminder: { ...f.reminder, text: e.target.value } })} />)}
          </>
        )}
        {f.kind !== "reminder" && field("File", (id) => <Select id={id} value={f.format} onValueChange={(v) => set({ format: v as "pdf" })} options={[{ value: "pdf", label: "PDF" }, { value: "xlsx", label: "Excel" }, { value: "csv", label: "CSV" }]} />)}
        {field("How often", (id) => <Select id={id} value={f.frequency} onValueChange={(v) => set({ frequency: v })} options={opts(FREQUENCY)} />)}
        {f.frequency !== "on_day_close" && field("Time", (id) => <input id={id} type="time" className="form-control fv-input" value={f.time} onChange={(e) => set({ time: e.target.value })} />)}
        {f.frequency !== "on_day_close" && field("Which days it covers", (id) => <Select id={id} value={f.period} onValueChange={(v) => set({ period: v })} options={opts(PERIOD)} />)}
        {f.frequency === "weekly" && field("Day of the week", (id) => <Select id={id} value={String(f.weekday)} onValueChange={(v) => set({ weekday: Number(v) })} options={DAYS.map((d, i) => ({ value: String(i), label: d }))} />)}
        {NEEDS_DAY.includes(f.frequency) && field("Day of the month (1 to 28)", (id) => <input id={id} type="number" min={1} max={28} className="form-control fv-input" value={f.month_day} onChange={(e) => set({ month_day: Math.min(28, Math.max(1, Number(e.target.value) || 1)) })} />)}
        {f.frequency === "every_n_days" && field("Every how many days", (id) => <input id={id} type="number" min={1} max={365} className="form-control fv-input" value={f.interval_n} onChange={(e) => set({ interval_n: Math.max(1, Number(e.target.value) || 1) })} />)}
        {(f.frequency === "once" || f.frequency === "every_n_days") && field("On / starting", (id) => <input id={id} type="date" className="form-control fv-input" value={f.run_on} onChange={(e) => set({ run_on: e.target.value })} />)}
        {field("Outlets", (id) => <Select id={id} value={f.outlets} onValueChange={(v) => set({ outlets: v })} options={[{ value: "this", label: "This outlet" }, { value: "all", label: "All outlets" }]} />)}
        {field("Language", (id) => <Select id={id} value={f.language} onValueChange={(v) => set({ language: v as "en" })} options={[{ value: "en", label: "English" }, { value: "hi", label: "Hindi" }]} />)}
        {!schedule && <div className="col-12"><div className="fv-label">First person to send to (more can be added later)</div><PersonFields value={who} onChange={setWho} /></div>}
      </div>
    </Modal>
  );
}

function PersonFields({ value, onChange }: { value: { name: string; channel: string; address: string }; onChange: (v: { name: string; channel: string; address: string }) => void }) {
  return (
    <div className="d-flex flex-wrap gap-2">
      <input className="form-control fv-input" style={{ width: 180 }} placeholder="Name" aria-label="Name" value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} />
      <div style={{ width: 140 }}><Select value={value.channel} onValueChange={(v) => onChange({ ...value, channel: v })} options={[{ value: "email", label: "E-mail" }, { value: "whatsapp", label: "WhatsApp" }]} aria-label="Channel" /></div>
      <input className="form-control fv-input" style={{ width: 240 }} placeholder={value.channel === "email" ? "E-mail address" : "+919876543210"} aria-label="Address" value={value.address} onChange={(e) => onChange({ ...value, address: e.target.value })} />
    </div>
  );
}

function People({ api, schedule, onClose, reload }: { api: OutreachApi; schedule: Schedule; onClose: () => void; reload: () => void }) {
  const [who, setWho] = useState({ name: "", channel: "email", address: "" });
  const { busy, run } = useAction();
  const act = (fn: () => Promise<unknown>, success: string) => void run(fn, { success, onSuccess: reload });
  return (
    <Modal open onClose={onClose} title={`People: ${schedule.name}`} size="lg">
      <div className="d-flex flex-column gap-2">
        {schedule.recipients.map((r: Recipient) => (
          <div key={r.id} className="border rounded-3 p-2 d-flex flex-wrap gap-2 align-items-center">
            <div className="flex-grow-1"><div className="fw-semibold">{r.name}{r.is_active ? "" : " (skipped)"}</div><div className="text-secondary" style={{ fontSize: "0.8rem" }}>{humanCode(r.channel)} · {r.address}</div></div>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(() => api.testRecipient(schedule.id, r.id), "Test sent")}>Test</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(() => api.changeRecipient(schedule.id, r.id, { is_active: !r.is_active }), "Saved")}>{r.is_active ? "Skip" : "Include"}</Button>
            <Button size="sm" variant="danger-soft" disabled={busy} onClick={() => act(() => api.removeRecipient(schedule.id, r.id), "Removed")}>Remove</Button>
          </div>
        ))}
        <PersonFields value={who} onChange={setWho} />
        <div><Button size="sm" disabled={busy || !who.name.trim() || who.address.trim().length < 5} onClick={() => void run(() => api.addRecipient(schedule.id, who), { success: "Added", onSuccess: () => { setWho({ name: "", channel: "email", address: "" }); reload(); } })}>Add person</Button></div>
      </div>
    </Modal>
  );
}
