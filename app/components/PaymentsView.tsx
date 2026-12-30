"use client";

import { useState } from "react";
import { FaMoneyCheckAlt } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { insightsApi, type InsightsApi } from "../lib/api/insightsApi";
import { daysAgoIso, todayIso, type Row } from "../lib/autoView";
import { parseSettlement } from "../lib/settlementFile";
import { useAction } from "../lib/useAction";
import { useLoad } from "../lib/useLoad";
import AutoView, { DataTable } from "./data/AutoView";
import OutletPage, { Tabs } from "./data/OutletPage";
import Button from "./ui/Button";
import ConfirmDialog from "./ui/ConfirmDialog";
import FormField from "./ui/FormField";
import Select from "./ui/Select";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "./ui/StateBoxes";

type Tab = "all" | "duplicates" | "unapplied" | "reconcile";

export default function PaymentsView() {
  return (
    <OutletPage permissions={["payment.view"]} badge="Payments" title="Payments and reconciliation" icon={<FaMoneyCheckAlt />} subtitle="Every payment of the outlet, payments that look double, money that reached the gateway without a bill, and the match with the bank payout.">
      {(outletId) => <Inner outletId={outletId} />}
    </OutletPage>
  );
}

function Inner({ outletId }: { outletId: string }) {
  const [api] = useState(() => insightsApi(outletId));
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>("all");
  return (
    <div className="pos-surface p-3 p-md-4">
      <Tabs tabs={[["all", "All payments"], ["duplicates", "Possible doubles"], ["unapplied", "Money without a bill"], ["reconcile", "Match with the bank"]]} value={tab} onChange={setTab} />
      {tab === "all" && <All api={api} />}
      {tab === "duplicates" && <Duplicates api={api} />}
      {tab === "unapplied" && <Unapplied api={api} canRefund={can("payment.refund", outletId)} />}
      {tab === "reconcile" && <Reconcile api={api} />}
    </div>
  );
}

const DateBox = ({ text, value, set }: { text: string; value: string; set: (v: string) => void }) => (
  <div style={{ width: 170 }}><FormField label={text}>{(p) => <input {...p} type="date" className="form-control fv-input" value={value} max={todayIso()} onChange={(e) => e.target.value && set(e.target.value)} />}</FormField></div>
);

function All({ api }: { api: InsightsApi }) {
  const [from, setFrom] = useState(daysAgoIso(6));
  const [to, setTo] = useState(todayIso());
  const [method, setMethod] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(() => api.payments({ from, to, method, page, limit: 50 }), [api, from, to, method, page]);
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap gap-3">
        <DateBox text="From" value={from} set={(v) => { setFrom(v); setPage(1); }} />
        <DateBox text="To" value={to} set={(v) => { setTo(v); setPage(1); }} />
        <div style={{ width: 200 }}><FormField label="Method">{(p) => <Select id={p.id} value={method} onValueChange={(v) => { setMethod(v); setPage(1); }} options={[["", "All"], ["cash", "Cash"], ["card", "Card"], ["upi", "UPI"], ["wallet", "Wallet"], ["store_credit", "Store credit"], ["credit", "Credit"], ["other", "Other"]].map(([value, label]) => ({ value, label }))} />}</FormField></div>
      </div>
      {error ? <ErrorState message={error} onRetry={reload} /> : !data ? <LoadingState /> : !data.data.length ? <EmptyState title="No payment in this period" /> : (
        <>
          <DataTable rows={data.data} only={["bill_number", "amount_paise", "method", "kind", "reference", "received_by_name", "order_status", "created_at"]} />
          <PagedControls page={page} pages={Math.ceil(data.meta.total / data.meta.limit)} limit={data.meta.limit} total={data.meta.total} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}

function Duplicates({ api }: { api: InsightsApi }) {
  const [from, setFrom] = useState(daysAgoIso(6));
  const [to, setTo] = useState(todayIso());
  const { data, error, reload } = useLoad(() => api.duplicates({ from, to }), [api, from, to]);
  const empty = data && Object.values(data).every((v) => !Array.isArray(v) || v.length === 0);
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap gap-3"><DateBox text="From" value={from} set={setFrom} /><DateBox text="To" value={to} set={setTo} /></div>
      {error ? <ErrorState message={error} onRetry={reload} /> : !data ? <LoadingState /> : empty ? <EmptyState title="Nothing looks double" /> : <AutoView data={data} skip={["from", "to"]} />}
    </div>
  );
}

function Unapplied({ api, canRefund }: { api: InsightsApi; canRefund: boolean }) {
  const { data, error, reload } = useLoad(() => api.unapplied(), [api]);
  const { busy, run } = useAction();
  const [refund, setRefund] = useState<Row | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  if (!data.data.length) return <EmptyState title="Nothing waiting" description="Money paid online that could not be put on a bill appears here." />;
  return (
    <>
      <DataTable rows={data.data} actions={canRefund ? (r) => (r.refund_status ? null : <Button size="sm" variant="danger-soft" disabled={busy} onClick={() => setRefund(r)}>Send back</Button>) : undefined} />
      <ConfirmDialog open={!!refund} submitting={busy} danger requireReason title="Send this money back?" description="The gateway returns it to the guest." confirmLabel="Send back"
        onCancel={() => setRefund(null)} onConfirm={({ reason }) => void run(() => api.refundUnapplied(String(refund!.id), reason!), { success: "Refund started", onSuccess: reload }).then(() => setRefund(null))} />
    </>
  );
}

function Reconcile({ api }: { api: InsightsApi }) {
  const [date, setDate] = useState(todayIso());
  const [gateway, setGateway] = useState("");
  const { data, error, reload } = useLoad(() => api.reconciliation(date), [api, date]);
  const { busy, run } = useAction();
  const gatewayOk = /^[a-z0-9_-]{2,20}$/.test(gateway.trim().toLowerCase());
  const upload = (file: File) => void run(async () => {
    const rows = parseSettlement(await file.text());
    return api.importSettlement({ gateway: gateway.trim().toLowerCase(), rows: rows as unknown as Row[] });
  }, { success: "Payout file read", onSuccess: reload });
  return (
    <div className="d-flex flex-column gap-3">
      <div className="border rounded-3 p-3 d-flex flex-wrap gap-3 align-items-end">
        <div style={{ width: 220 }}><FormField label="Gateway or bank" hint="For example razorpay">{(p) => <input {...p} className="form-control fv-input" value={gateway} maxLength={20} onChange={(e) => setGateway(e.target.value)} />}</FormField></div>
        <div style={{ minWidth: 260 }}><FormField label="Payout file (CSV)" hint="Columns: payment id, amount, fee, tax, settled on (YYYY-MM-DD). Amounts in rupees.">{(p) => <input {...p} type="file" accept=".csv,text/csv" className="form-control" disabled={busy || !gatewayOk} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />}</FormField></div>
      </div>
      <DateBox text="Business day" value={date} set={setDate} />
      {error ? <ErrorState message={error} onRetry={reload} /> : !data ? <LoadingState /> : <AutoView data={data} />}
    </div>
  );
}
