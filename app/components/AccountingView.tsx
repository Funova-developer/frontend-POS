"use client";

import { useState } from "react";
import { FaDownload, FaFileExport } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { insightsApi, type InsightsApi } from "../lib/api/insightsApi";
import { daysAgoIso, label, todayIso, type Row } from "../lib/autoView";
import { saveFile } from "../lib/saveFile";
import { useAction } from "../lib/useAction";
import { useLoad } from "../lib/useLoad";
import AutoView, { DataTable } from "./data/AutoView";
import OutletPage, { Tabs } from "./data/OutletPage";
import Button from "./ui/Button";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "./ui/StateBoxes";

const FORMATS: [string, string][] = [["ledgers", "Ledgers (import first)"], ["xml", "Vouchers for Tally"], ["xlsx", "Excel"], ["csv", "CSV"]];

export default function AccountingView() {
  return (
    <OutletPage permissions={["report.view"]} badge="Accounting" title="Send to Tally" icon={<FaFileExport />} subtitle="Turn sales, payments and purchases of a period into vouchers your accountant can import.">
      {(outletId) => <Inner outletId={outletId} />}
    </OutletPage>
  );
}

function Inner({ outletId }: { outletId: string }) {
  const [api] = useState(() => insightsApi(outletId));
  const { can } = useAuth();
  const [tab, setTab] = useState<"export" | "past" | "ledgers">("export");
  const [made, setMade] = useState(0);
  return (
    <div className="pos-surface p-3 p-md-4">
      <Tabs tabs={[["export", "New export"], ["past", "Past exports"], ["ledgers", "Ledger names"]]} value={tab} onChange={setTab} />
      {tab === "export" && <NewExport api={api} onMade={() => { setMade((n) => n + 1); setTab("past"); }} />}
      {tab === "past" && <Past key={made} api={api} />}
      {tab === "ledgers" && <Ledgers api={api} canEdit={can("report.manage", outletId)} />}
    </div>
  );
}

function NewExport({ api, onMade }: { api: InsightsApi; onMade: () => void }) {
  const [from, setFrom] = useState(daysAgoIso(7));
  const [to, setTo] = useState(daysAgoIso(1));
  const [closed, setClosed] = useState(true);
  const [preview, setPreview] = useState<(Row & { ready: boolean }) | null>(null);
  const { busy, run } = useAction();
  const body = { from, to, only_closed: closed };
  const date = (text: string, value: string, set: (v: string) => void) => (
    <div style={{ width: 170 }}><FormField label={text}>{(p) => <input {...p} type="date" className="form-control fv-input" value={value} max={todayIso()} onChange={(e) => { if (e.target.value) { set(e.target.value); setPreview(null); } }} />}</FormField></div>
  );
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap gap-3 align-items-end">
        {date("From", from, setFrom)}
        {date("To", to, setTo)}
        <label className="d-flex gap-2 align-items-center mb-2"><input type="checkbox" className="form-check-input m-0" checked={closed} onChange={(e) => { setClosed(e.target.checked); setPreview(null); }} /> Only closed days (recommended)</label>
      </div>
      <div className="d-flex gap-2">
        <Button variant="secondary" loading={busy} disabled={from > to} onClick={() => void run(() => api.previewTally(body)).then((r) => r && setPreview(r))}>Check first</Button>
        <Button disabled={busy || !preview?.ready} onClick={() => void run(() => api.exportTally(body), { success: "Export ready" }).then((r) => r && onMade())}>Make the export</Button>
      </div>
      {preview && !preview.ready && <div className="alert alert-warning mb-0">This period is not ready to export. See the problems below.</div>}
      {preview && <AutoView data={preview} skip={["from", "to"]} />}
    </div>
  );
}

function Past({ api }: { api: InsightsApi }) {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(() => api.exports(page), [api, page]);
  const { busy, run } = useAction();
  const [vouchers, setVouchers] = useState<Row[] | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  if (!data.data.length) return <EmptyState title="No export yet" />;
  return (
    <>
      <DataTable rows={data.data} only={["period_from", "period_to", "version", "voucher_count", "sales_paise", "created_by_name", "created_at"]} actions={(r) => (
        <div className="d-inline-flex gap-1 flex-wrap justify-content-end">
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => api.exportVouchers(String(r.id))).then((v) => v && setVouchers(v.vouchers))}>View</Button>
          {FORMATS.map(([f, text]) => <Button key={f} size="sm" variant="secondary" leftIcon={<FaDownload />} disabled={busy} onClick={() => void run(async () => saveFile(await api.exportFile(String(r.id), f)))}>{text}</Button>)}
        </div>
      )} />
      <PagedControls page={page} pages={Math.ceil(data.meta.total / data.meta.limit)} limit={data.meta.limit} total={data.meta.total} onPageChange={setPage} />
      <Modal open={!!vouchers} onClose={() => setVouchers(null)} title="Vouchers" size="xl">
        {vouchers && <DataTable rows={vouchers} />}
      </Modal>
    </>
  );
}

function Ledgers({ api, canEdit }: { api: InsightsApi; canEdit: boolean }) {
  const { data, error, reload } = useLoad(() => api.ledgers(), [api]);
  const [changed, setChanged] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  const send = Object.fromEntries(Object.entries(changed).filter(([k, v]) => v.trim() && v.trim() !== data.ledgers[k]).map(([k, v]) => [k, v.trim()]));
  return (
    <div className="d-flex flex-column gap-3">
      <p className="text-secondary mb-0">Type the ledger names exactly as your accountant has them in Tally.</p>
      <div className="row g-3">
        {Object.entries(data.ledgers).map(([key, name]) => (
          <div key={key} className="col-md-6 col-xl-4"><FormField label={label(key)} hint={data.groups[key]}>{(p) => <input {...p} className="form-control fv-input" maxLength={100} disabled={!canEdit} value={changed[key] ?? name} onChange={(e) => setChanged((c) => ({ ...c, [key]: e.target.value }))} />}</FormField></div>
        ))}
      </div>
      {canEdit && <div><Button loading={busy} disabled={!Object.keys(send).length} onClick={() => void run(() => api.saveLedgers(send), { success: "Saved", onSuccess: () => { setChanged({}); reload(); } })}>Save names</Button></div>}
    </div>
  );
}
