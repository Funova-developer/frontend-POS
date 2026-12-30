"use client";

import { useState } from "react";
import { FaEnvelope } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { outreachApi, type NotifySettings, type OutreachApi, type Template } from "../lib/api/outreachApi";
import { cell, humanCode, type Row } from "../lib/autoView";
import { useAction } from "../lib/useAction";
import { useLoad } from "../lib/useLoad";
import AutoView, { DataTable } from "./data/AutoView";
import OutletPage, { Tabs } from "./data/OutletPage";
import Button from "./ui/Button";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import Select from "./ui/Select";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "./ui/StateBoxes";

type Tab = "inbox" | "sent" | "templates" | "settings";
const CHANNELS = [{ value: "whatsapp", label: "WhatsApp" }, { value: "sms", label: "SMS" }, { value: "email", label: "E-mail" }];

export default function MessagesView() {
  return (
    <OutletPage permissions={["report.view", "outlet.settings.manage", "order.view", "catalog.view"]} badge="Messages" title="Messages" icon={<FaEnvelope />} subtitle="Your notifications, every message sent to guests, the words of each message and who gets the daily summary.">
      {(outletId) => <Inner outletId={outletId} />}
    </OutletPage>
  );
}

function Inner({ outletId }: { outletId: string }) {
  const [api] = useState(() => outreachApi(outletId));
  const { can } = useAuth();
  const manage = can("outlet.settings.manage", outletId), log = can("report.view", outletId);
  const [tab, setTab] = useState<Tab>("inbox");
  const tabs: [Tab, string][] = [["inbox", "Inbox"], ...(log ? [["sent", "Sent messages"] as [Tab, string]] : []), ...(manage ? ([["templates", "Wording"], ["settings", "Settings"]] as [Tab, string][]) : [])];
  return (
    <div className="pos-surface p-3 p-md-4">
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "inbox" && <Inbox api={api} />}
      {tab === "sent" && <Sent api={api} canRetry={manage} />}
      {tab === "templates" && <Templates api={api} />}
      {tab === "settings" && <Settings api={api} />}
    </div>
  );
}

function Inbox({ api }: { api: OutreachApi }) {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(() => api.inbox(page), [api, page]);
  const { busy, run } = useAction();
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  if (!data.data.length) return <EmptyState title="No notification" />;
  return (
    <div className="d-flex flex-column gap-2">
      {data.unread > 0 && <div><Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(() => api.readAll(), { onSuccess: reload })}>Mark all {data.unread} as read</Button></div>}
      {data.data.map((n) => (
        <div key={n.id} className="border rounded-3 p-3 d-flex gap-3 align-items-start">
          <div className="flex-grow-1"><div className={n.is_read ? "" : "fw-bold"}>{n.title}</div><div className="text-secondary" style={{ fontSize: "0.85rem" }}>{n.body}</div><div className="text-secondary" style={{ fontSize: "0.75rem" }}>{cell("at", n.created_at)}</div></div>
          {!n.is_read && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => api.readItem(n.id), { onSuccess: reload })}>Mark as read</Button>}
        </div>
      ))}
      <PagedControls page={page} pages={Math.ceil(data.meta.total / data.meta.limit)} limit={data.meta.limit} total={data.meta.total} onPageChange={setPage} />
    </div>
  );
}

function Sent({ api, canRetry }: { api: OutreachApi; canRetry: boolean }) {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(() => api.messages({ status, page, limit: 30 }), [api, status, page]);
  const stats = useLoad(() => api.stats(), [api]);
  const [story, setStory] = useState<Row | null>(null);
  const { busy, run } = useAction();
  return (
    <div className="d-flex flex-column gap-3">
      {stats.data && <AutoView data={stats.data} />}
      <div className="d-flex gap-3 align-items-end flex-wrap">
        <div style={{ width: 200 }}><FormField label="State">{(p) => <Select id={p.id} value={status} onValueChange={(v) => { setStatus(v); setPage(1); }} options={["", "queued", "sending", "sent", "failed", "skipped"].map((v) => ({ value: v, label: v ? humanCode(v) : "All" }))} />}</FormField></div>
        {canRetry && status === "failed" && !!data?.data.length && <Button variant="secondary" disabled={busy} onClick={() => void run(() => api.retryAll(), { success: "Sending again", onSuccess: reload })}>Send all failed again</Button>}
      </div>
      {error ? <ErrorState message={error} onRetry={reload} /> : !data ? <LoadingState /> : !data.data.length ? <EmptyState title="No message" /> : (
        <>
          <DataTable rows={data.data} only={["created_at", "channel", "recipient", "template", "status", "delivery"]} actions={(r) => (
            <>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => api.message(String(r.id))).then((m) => m && setStory(m))}>Details</Button>
              {canRetry && r.status === "failed" && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(() => api.retry(String(r.id)), { success: "Sending again", onSuccess: reload })}>Send again</Button>}
            </>
          )} />
          <PagedControls page={page} pages={Math.ceil(data.meta.total / data.meta.limit)} limit={data.meta.limit} total={data.meta.total} onPageChange={setPage} />
        </>
      )}
      <Modal open={!!story} onClose={() => setStory(null)} title="Message" size="lg">{story && <AutoView data={story} />}</Modal>
    </div>
  );
}

function Templates({ api }: { api: OutreachApi }) {
  const { data, error, reload } = useLoad(() => api.templates(), [api]);
  const [edit, setEdit] = useState<Template | null>(null);
  const { busy, run } = useAction();
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  return (
    <div className="d-flex flex-column gap-2">
      <div><Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(() => api.syncTemplates(), { success: "Checked with WhatsApp", onSuccess: reload })}>Check WhatsApp approval</Button></div>
      {data.data.map((t) => (
        <div key={`${t.key}:${t.language}`} className="border rounded-3 p-3 d-flex gap-3 align-items-start">
          <div className="flex-grow-1" style={{ minWidth: 0 }}>
            <div className="fw-semibold">{humanCode(t.key)} · {t.language === "hi" ? "Hindi" : "English"}</div>
            <div className="text-secondary" style={{ fontSize: "0.83rem", whiteSpace: "pre-wrap" }}>{t.body}</div>
            <div className="text-secondary" style={{ fontSize: "0.75rem" }}>{t.is_changed ? "Your text" : "Standard text"} · WhatsApp: {humanCode(t.whatsapp_status)}</div>
          </div>
          <Button size="sm" variant="ghost" onClick={() => setEdit(t)}>Edit</Button>
        </div>
      ))}
      {edit && <TemplateDialog api={api} t={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </div>
  );
}

function TemplateDialog({ api, t, onClose, onSaved }: { api: OutreachApi; t: Template; onClose: () => void; onSaved: () => void }) {
  const [body, setBody] = useState(t.body);
  const [preview, setPreview] = useState<string | null>(null);
  const { busy, run } = useAction();
  return (
    <Modal open onClose={onClose} title={humanCode(t.key)} dirty={body !== t.body} dismissible={!busy} size="lg"
      footer={
        <>
          {t.is_changed && <Button variant="ghost" disabled={busy} onClick={() => void run(() => api.saveTemplate(t, { body: null }), { success: "Standard text is back", onSuccess: onSaved })}>Use the standard text</Button>}
          <Button variant="secondary" disabled={busy} onClick={() => void run(() => api.previewTemplate(t, body)).then((r) => r && setPreview(r.text))}>Preview</Button>
          <Button variant="secondary" disabled={busy || body !== t.body} onClick={() => void run(() => api.submitTemplate(t), { success: "Sent to WhatsApp for approval", onSuccess: onSaved })}>Ask WhatsApp to approve</Button>
          <Button loading={busy} disabled={body.trim().length < 5 || body === t.body} onClick={() => void run(() => api.saveTemplate(t, { body }), { success: "Saved", onSuccess: onSaved })}>Save</Button>
        </>
      }>
      <FormField label="Text" hint={`You can use: ${t.values.map((v) => `{{${v}}}`).join(" ")}`}>{(p) => <textarea {...p} className="form-control fv-input" rows={6} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} />}</FormField>
      {preview && <div className="border rounded-3 p-3 mt-3" style={{ whiteSpace: "pre-wrap" }}>{preview}</div>}
    </Modal>
  );
}

function Settings({ api }: { api: OutreachApi }) {
  const { data, error, reload } = useLoad(() => api.settings(), [api]);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  return <SettingsForm api={api} saved={data} reload={reload} />;
}

function SettingsForm({ api, saved, reload }: { api: OutreachApi; saved: NotifySettings; reload: () => void }) {
  const [s, setS] = useState(saved);
  const [test, setTest] = useState({ channel: "whatsapp", address: "" });
  const { busy, run } = useAction();
  const set = (patch: Partial<NotifySettings>) => setS((c) => ({ ...c, ...patch }));
  const contact = (i: number, patch: Partial<NotifySettings["contacts"][number]>) => set({ contacts: s.contacts.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const complete = s.contacts.every((c) => c.name.trim() && c.address.trim().length >= 3);
  return (
    <div className="d-flex flex-column gap-3">
      <div className="row g-3">
        <div className="col-md-4"><FormField label="Language of messages">{(p) => <Select id={p.id} value={s.language} onValueChange={(v) => set({ language: v as "en" | "hi" })} options={[{ value: "en", label: "English" }, { value: "hi", label: "Hindi" }]} />}</FormField></div>
        <div className="col-md-4"><FormField label="Send the paid bill to the guest">{(p) => <Select id={p.id} value={s.ebill ?? ""} onValueChange={(v) => set({ ebill: (v || null) as NotifySettings["ebill"] })} options={[{ value: "", label: "Do not send" }, ...CHANNELS]} />}</FormField></div>
        <div className="col-md-4"><FormField label="Most messages in a month" hint="Messages cost money">{(p) => <input {...p} type="number" min={0} max={1000000} className="form-control fv-input" value={s.monthly_limit} onChange={(e) => set({ monthly_limit: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />}</FormField></div>
        <div className="col-md-8"><FormField label="Review link" hint="Must start with https://">{(p) => <input {...p} className="form-control fv-input" maxLength={300} value={s.review_url ?? ""} onChange={(e) => set({ review_url: e.target.value.trim() || null })} />}</FormField></div>
        <div className="col-md-4 d-flex align-items-center"><label className="d-flex gap-2 align-items-center"><input type="checkbox" className="form-check-input m-0" checked={s.feedback} onChange={(e) => set({ feedback: e.target.checked })} /> Ask guests for a review after an hour</label></div>
      </div>
      <div className="fw-bold">Who gets the daily summary and the warnings</div>
      {s.contacts.map((c, i) => (
        <div key={i} className="d-flex flex-wrap gap-2 align-items-center">
          <input className="form-control fv-input" style={{ width: 180 }} placeholder="Name" aria-label="Name" value={c.name} onChange={(e) => contact(i, { name: e.target.value })} />
          <div style={{ width: 150 }}><Select value={c.channel} onValueChange={(v) => contact(i, { channel: v as "sms" })} options={CHANNELS} aria-label="Channel" /></div>
          <input className="form-control fv-input" style={{ width: 240 }} placeholder="Phone or e-mail" aria-label="Phone or e-mail" value={c.address} onChange={(e) => contact(i, { address: e.target.value })} />
          <label className="d-flex gap-1 align-items-center"><input type="checkbox" className="form-check-input m-0" checked={c.daily_summary} onChange={(e) => contact(i, { daily_summary: e.target.checked })} /> Summary</label>
          <label className="d-flex gap-1 align-items-center"><input type="checkbox" className="form-check-input m-0" checked={c.alerts} onChange={(e) => contact(i, { alerts: e.target.checked })} /> Warnings</label>
          <Button size="sm" variant="ghost" onClick={() => set({ contacts: s.contacts.filter((_, j) => j !== i) })}>Remove</Button>
        </div>
      ))}
      <div className="d-flex gap-2">
        <Button size="sm" variant="secondary" disabled={s.contacts.length >= 20} onClick={() => set({ contacts: [...s.contacts, { name: "", channel: "whatsapp", address: "", daily_summary: true, alerts: true }] })}>Add a person</Button>
        <Button size="sm" loading={busy} disabled={!complete || JSON.stringify(s) === JSON.stringify(saved)} onClick={() => void run(() => api.saveSettings(s), { success: "Saved", onSuccess: reload })}>Save settings</Button>
      </div>
      <div className="border rounded-3 p-3 d-flex flex-wrap gap-2 align-items-end">
        <div style={{ width: 150 }}><FormField label="Try a channel">{(p) => <Select id={p.id} value={test.channel} onValueChange={(v) => setTest({ ...test, channel: v })} options={CHANNELS} />}</FormField></div>
        <div style={{ width: 260 }}><FormField label="Phone or e-mail">{(p) => <input {...p} className="form-control fv-input" value={test.address} onChange={(e) => setTest({ ...test, address: e.target.value })} />}</FormField></div>
        <Button variant="secondary" disabled={busy || test.address.trim().length < 3} onClick={() => void run(() => api.testMessage(test), { success: "Test message queued" })}>Send a test</Button>
      </div>
    </div>
  );
}
