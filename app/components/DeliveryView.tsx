"use client";

import { useEffect, useState } from "react";
import { FaMotorcycle } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { outreachApi, type Channel, type ChannelOrder, type OutreachApi } from "../lib/api/outreachApi";
import { cell, humanCode, todayIso, type Row } from "../lib/autoView";
import { parsePayout } from "../lib/settlementFile";
import { useAction } from "../lib/useAction";
import { useLoad } from "../lib/useLoad";
import AutoView, { DataTable } from "./data/AutoView";
import OutletPage, { Tabs } from "./data/OutletPage";
import Button from "./ui/Button";
import ConfirmDialog from "./ui/ConfirmDialog";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import Select from "./ui/Select";
import StatusChip from "./ui/StatusChip";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "./ui/StateBoxes";

type Tab = "orders" | "apps" | "payouts";
const STATES = ["received", "accepted", "rejected", "timeout", "ready", "picked_up", "delivered", "cancelled"];

export default function DeliveryView() {
  return (
    <OutletPage permissions={["order.view"]} badge="Delivery apps" title="Orders from delivery apps" icon={<FaMotorcycle />} subtitle="Take or refuse orders from the apps, open and close your store there, send your menu and check what each app paid.">
      {(outletId) => <Inner outletId={outletId} />}
    </OutletPage>
  );
}

function Inner({ outletId }: { outletId: string }) {
  const [api] = useState(() => outreachApi(outletId));
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>("orders");
  const money = can("report.view", outletId);
  return (
    <div className="pos-surface p-3 p-md-4">
      <Tabs tabs={[["orders", "Orders"], ["apps", "Apps"], ...(money ? [["payouts", "Payouts"] as [Tab, string]] : [])]} value={tab} onChange={setTab} />
      {tab === "orders" && <Orders api={api} canWork={can("order.create", outletId)} />}
      {tab === "apps" && <Apps api={api} canManage={can("catalog.manage", outletId)} />}
      {tab === "payouts" && <Payouts api={api} canAdd={can("report.manage", outletId)} />}
    </div>
  );
}

function Orders({ api, canWork }: { api: OutreachApi; canWork: boolean }) {
  const [state, setState] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(() => api.orders({ state, page, limit: 30 }), [api, state, page]);
  const { busy, run } = useAction();
  const [reject, setReject] = useState<ChannelOrder | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);
  const [prep, setPrep] = useState("20");
  // New orders have only a few minutes, so the list keeps itself fresh.
  useEffect(() => { const id = setInterval(reload, 15_000); return () => clearInterval(id); }, [reload]);
  const act = (fn: () => Promise<unknown>, success: string) => void run(fn, { success, onSuccess: reload });
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap gap-3 align-items-end">
        <div style={{ width: 200 }}><FormField label="State">{(p) => <Select id={p.id} value={state} onValueChange={(v) => { setState(v); setPage(1); }} options={["", ...STATES].map((v) => ({ value: v, label: v ? humanCode(v) : "All" }))} />}</FormField></div>
        {canWork && <div style={{ width: 160 }}><FormField label="Minutes to cook">{(p) => <input {...p} type="number" min={1} max={180} className="form-control fv-input" value={prep} onChange={(e) => setPrep(e.target.value)} />}</FormField></div>}
      </div>
      {error ? <ErrorState message={error} onRetry={reload} /> : !data ? <LoadingState /> : !data.data.length ? <EmptyState title="No order" /> : (
        <>
          {data.data.map((o) => (
            <div key={o.id} className="border rounded-3 p-3 d-flex flex-wrap gap-3 align-items-center">
              <div className="flex-grow-1">
                <div className="fw-bold">{o.channel} #{o.external_order_id} · {cell("total_paise", o.total_paise)}</div>
                <div className="text-secondary" style={{ fontSize: "0.82rem" }}>{o.item_count} items · {o.prepaid ? "Paid online" : "Cash on delivery"}{o.seconds_left !== null ? ` · ${Math.ceil(o.seconds_left / 60)} min left to answer` : ""}{o.reason ? ` · ${o.reason}` : ""}</div>
                {o.problem && <div className="text-danger" style={{ fontSize: "0.82rem" }}>{o.problem}</div>}
              </div>
              <StatusChip tone={o.state === "received" ? "warning" : o.state === "delivered" ? "success" : "neutral"}>{humanCode(o.state)}</StatusChip>
              <div className="d-flex gap-2 flex-wrap">
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => api.order(o.id)).then((d) => d && setDetail(d))}>Items</Button>
                {canWork && o.state === "received" && <><Button size="sm" variant="success" disabled={busy} onClick={() => act(() => api.accept(o.id, Number(prep) || undefined), "Order accepted")}>Accept</Button><Button size="sm" variant="danger-soft" disabled={busy} onClick={() => setReject(o)}>Refuse</Button></>}
                {canWork && o.state === "accepted" && <Button size="sm" disabled={busy} onClick={() => act(() => api.orderState(o.id, "ready"), "Marked ready")}>Food is ready</Button>}
                {canWork && (o.state === "accepted" || o.state === "ready") && <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(() => api.orderState(o.id, "picked_up"), "Marked picked up")}>Picked up</Button>}
                {canWork && o.state === "picked_up" && <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(() => api.orderState(o.id, "delivered"), "Marked delivered")}>Delivered</Button>}
              </div>
            </div>
          ))}
          <PagedControls page={page} pages={Math.ceil(data.meta.total / data.meta.limit)} limit={data.meta.limit} total={data.meta.total} onPageChange={setPage} />
        </>
      )}
      <ConfirmDialog open={!!reject} submitting={busy} danger requireReason title="Refuse this order?" description="The app is told why." confirmLabel="Refuse"
        onCancel={() => setReject(null)} onConfirm={({ reason }) => void run(() => api.reject(reject!.id, reason!), { success: "Order refused", onSuccess: reload }).then(() => setReject(null))} />
      <Modal open={!!detail} onClose={() => setDetail(null)} title="Order" size="lg">{detail && <AutoView data={detail} />}</Modal>
    </div>
  );
}

function Apps({ api, canManage }: { api: OutreachApi; canManage: boolean }) {
  const { data, error, reload } = useLoad(() => api.channels(), [api]);
  const { busy, run } = useAction();
  const [name, setName] = useState("");
  const [adapter, setAdapter] = useState("");
  const [pushes, setPushes] = useState<Row[] | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  const chosen = adapter || data.adapters[0] || "";
  const change = (c: Channel, body: Record<string, unknown>) => void run(() => api.changeChannel(c.id, body), { success: "Saved", onSuccess: reload });
  return (
    <div className="d-flex flex-column gap-3">
      {!data.data.length && <EmptyState title="No app connected yet" />}
      {data.data.map((c) => (
        <div key={c.id} className="border rounded-3 p-3 d-flex flex-column gap-2">
          <div className="d-flex flex-wrap gap-2 align-items-center">
            <span className="fw-bold">{c.name}</span><span className="text-secondary">({c.adapter})</span>
            <StatusChip tone={c.is_active ? "success" : "neutral"}>{c.is_active ? "On" : "Off"}</StatusChip>
            {!c.has_credentials && <StatusChip tone="danger">Secret not set on the server</StatusChip>}
          </div>
          <div className="text-secondary" style={{ fontSize: "0.8rem", overflowWrap: "anywhere" }}>Store number to give the app: {c.store_ref} · Secret name on the server: {c.credentials_ref}</div>
          {canManage && (
            <div className="d-flex flex-wrap gap-2 align-items-center">
              <label className="d-flex gap-2 align-items-center me-2"><input type="checkbox" className="form-check-input m-0" checked={c.auto_accept} disabled={busy} onChange={(e) => change(c, { auto_accept: e.target.checked })} /> Accept orders by itself</label>
              <label className="d-flex gap-2 align-items-center me-2"><input type="checkbox" className="form-check-input m-0" checked={c.platform_pays_gst} disabled={busy} onChange={(e) => change(c, { platform_pays_gst: e.target.checked })} /> The app pays the GST</label>
              <Button size="sm" variant="success-soft" disabled={busy || !c.has_credentials} onClick={() => void run(() => api.setStore(c.id, true), { success: "The app may take orders" })}>Open store</Button>
              <Button size="sm" variant="warning-soft" disabled={busy || !c.has_credentials} onClick={() => void run(() => api.setStore(c.id, false), { success: "Store closed on the app" })}>Close store</Button>
              <Button size="sm" variant="secondary" disabled={busy || !c.has_credentials} onClick={() => void run(() => api.pushMenu(c.id), { success: "Menu is being sent" })}>Send menu</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => api.pushes(c.id)).then((r) => r && setPushes(r.data))}>Menu history</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => change(c, { is_active: !c.is_active })}>{c.is_active ? "Switch off" : "Switch on"}</Button>
            </div>
          )}
        </div>
      ))}
      {canManage && (
        <div className="border rounded-3 p-3 d-flex flex-wrap gap-3 align-items-end">
          <div style={{ width: 220 }}><FormField label="Short name" hint="For example zomato">{(p) => <input {...p} className="form-control fv-input" maxLength={30} value={name} onChange={(e) => setName(e.target.value.toLowerCase())} />}</FormField></div>
          <div style={{ width: 200 }}><FormField label="Partner">{(p) => <Select id={p.id} value={chosen} onValueChange={setAdapter} options={data.adapters.map((a) => ({ value: a, label: a }))} />}</FormField></div>
          <Button disabled={busy || !chosen || !/^[a-z][a-z0-9_-]{1,29}$/.test(name)} onClick={() => void run(() => api.addChannel({ name, adapter: chosen }), { success: "App added", onSuccess: () => { setName(""); reload(); } })}>Add app</Button>
        </div>
      )}
      <Modal open={!!pushes} onClose={() => setPushes(null)} title="Menu sent to the app" size="xl">{pushes && (pushes.length ? <DataTable rows={pushes} /> : <p>Nothing sent yet.</p>)}</Modal>
    </div>
  );
}

function Payouts({ api, canAdd }: { api: OutreachApi; canAdd: boolean }) {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(() => api.payouts(page), [api, page]);
  const channels = useLoad(() => api.channels(), [api]);
  const [detail, setDetail] = useState<Row | null>(null);
  const [f, setF] = useState({ channel: "", reference: "", from: todayIso(), to: todayIso() });
  const { busy, run } = useAction();
  const upload = (file: File) => void run(async () => api.addPayout(f.channel, { reference: f.reference.trim(), period_from: f.from, period_to: f.to, lines: parsePayout(await file.text()) }), { success: "Payout added", onSuccess: reload });
  const ready = !!f.channel && !!f.reference.trim() && f.from <= f.to;
  return (
    <div className="d-flex flex-column gap-3">
      {canAdd && (
        <div className="border rounded-3 p-3 d-flex flex-wrap gap-3 align-items-end">
          <div style={{ width: 180 }}><FormField label="App">{(p) => <Select id={p.id} value={f.channel} onValueChange={(v) => setF({ ...f, channel: v })} options={(channels.data?.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />}</FormField></div>
          <div style={{ width: 180 }}><FormField label="Bank reference">{(p) => <input {...p} className="form-control fv-input" maxLength={60} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />}</FormField></div>
          <div style={{ width: 160 }}><FormField label="From">{(p) => <input {...p} type="date" className="form-control fv-input" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />}</FormField></div>
          <div style={{ width: 160 }}><FormField label="To">{(p) => <input {...p} type="date" className="form-control fv-input" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />}</FormField></div>
          <div style={{ minWidth: 260 }}><FormField label="Payout file (CSV)" hint="Order number, value, commission, GST on commission, TCS, TDS, other, amount received. In rupees.">{(p) => <input {...p} type="file" accept=".csv,text/csv" className="form-control" disabled={busy || !ready} onChange={(e) => { const file = e.target.files?.[0]; if (file) upload(file); e.target.value = ""; }} />}</FormField></div>
        </div>
      )}
      {error ? <ErrorState message={error} onRetry={reload} /> : !data ? <LoadingState /> : !data.data.length ? <EmptyState title="No payout yet" /> : (
        <>
          <DataTable rows={data.data} actions={(r) => <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => api.payout(String(r.id))).then((d) => d && setDetail(d))}>Open</Button>} />
          <PagedControls page={page} pages={Math.ceil(data.meta.total / data.meta.limit)} limit={data.meta.limit} total={data.meta.total} onPageChange={setPage} />
        </>
      )}
      <Modal open={!!detail} onClose={() => setDetail(null)} title="Payout" size="xl">{detail && <AutoView data={detail} />}</Modal>
    </div>
  );
}
