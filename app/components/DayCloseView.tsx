"use client";

import { useState } from "react";
import { FaCalendarCheck, FaDownload, FaLock, FaLockOpen, FaPrint, FaSyncAlt } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { insightsApi, type Blocker, type DayDoc, type InsightsApi } from "../lib/api/insightsApi";
import { cell, todayIso } from "../lib/autoView";
import { saveFile } from "../lib/saveFile";
import { useAction } from "../lib/useAction";
import { useLoad } from "../lib/useLoad";
import { DataTable } from "./data/AutoView";
import OutletPage, { Tabs } from "./data/OutletPage";
import DayReport from "./dayclose/DayReport";
import Button from "./ui/Button";
import ConfirmDialog from "./ui/ConfirmDialog";
import FormField from "./ui/FormField";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "./ui/StateBoxes";
import StatusChip from "./ui/StatusChip";

const WHY: Record<Blocker, string> = {
  DAY_LATER_CLOSED: "A later day is already closed, so this day cannot change any more.",
  DAY_EARLIER_OPEN: "An earlier day is still open. Close that one first.",
  SHIFTS_OPEN: "A cash shift is still open. Count the cash and close it first.",
  ORDERS_OPEN: "Some orders are not paid yet. Settle them, or carry them to the next day.",
  VARIANCE_REASON_REQUIRED: "The counted cash differs from the expected cash. Say why.",
  TERMINALS_PENDING: "A terminal has not sent all its work yet.",
};

export default function DayCloseView() {
  return (
    <OutletPage permissions={["report.view"]} badge="Day close" title="Day report and close" icon={<FaCalendarCheck />}
      subtitle="See today's sales at any time (X report). Closing the day locks its sales and makes the numbered Z report that the accountant gets. To count the safe, use Cash.">
      {(outletId) => <Inner outletId={outletId} />}
    </OutletPage>
  );
}

function Inner({ outletId }: { outletId: string }) {
  const [api] = useState(() => insightsApi(outletId));
  const [tab, setTab] = useState<"now" | "close" | "past">("now");
  const [date, setDate] = useState(todayIso());
  return (
    <div className="pos-surface p-3 p-md-4">
      <Tabs tabs={[["now", "So far today"], ["close", "Close a day"], ["past", "Past days"]]} value={tab} onChange={setTab} />
      {tab === "now" && <Now api={api} />}
      {tab === "close" && <Close api={api} outletId={outletId} date={date} onDate={setDate} />}
      {tab === "past" && <Past api={api} onPick={(d) => { setDate(d); setTab("close"); }} />}
    </div>
  );
}

function Now({ api }: { api: InsightsApi }) {
  const [shift, setShift] = useState<{ id: string; name: string } | null>(null);
  const { data, error, loading, reload } = useLoad(() => api.xReport(shift?.id), [api, shift?.id]);
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center gap-2 justify-content-between">
        <div className="text-secondary" style={{ fontSize: "0.85rem" }}>{data ? `${shift ? `Shift of ${shift.name}` : "Whole day"}, business day ${cell("day", data.business_date)}. Nothing is closed or saved.` : ""}</div>
        <div className="d-flex gap-2">
          {shift && <Button size="sm" variant="ghost" onClick={() => setShift(null)}>Whole day</Button>}
          <Button size="sm" variant="secondary" leftIcon={<FaSyncAlt />} loading={loading} onClick={reload}>Refresh</Button>
        </div>
      </div>
      {error ? <ErrorState message={error} onRetry={reload} /> : !data ? <LoadingState /> : (
        <>
          {!shift && data.report.shifts.length > 1 && (
            <div className="d-flex flex-wrap gap-2">{data.report.shifts.map((s) => <Button key={String(s.shift_id)} size="sm" variant="soft" onClick={() => setShift({ id: String(s.shift_id), name: String(s.register_name) })}>Only {String(s.register_name)}, {cell("at", s.opened_at)}</Button>)}</div>
          )}
          <DayReport report={data.report} extras={data.extras} />
        </>
      )}
    </div>
  );
}

function Close({ api, outletId, date, onDate }: { api: InsightsApi; outletId: string; date: string; onDate: (d: string) => void }) {
  const { can } = useAuth();
  const { data, error, loading, reload } = useLoad(() => api.day(date), [api, date]);
  return (
    <div className="d-flex flex-column gap-3">
      <div style={{ maxWidth: 220 }}>
        <FormField label="Business day">{(p) => <input {...p} type="date" className="form-control fv-input" value={date} max={todayIso()} onChange={(e) => e.target.value && onDate(e.target.value)} />}</FormField>
      </div>
      {error ? <ErrorState message={error} onRetry={reload} /> : loading || !data ? <LoadingState /> : <Day key={date} api={api} d={data} canClose={can("day.close", outletId)} canExport={can("report.export", outletId)} reload={reload} />}
    </div>
  );
}

function Day({ api, d, canClose, canExport, reload }: { api: InsightsApi; d: DayDoc; canClose: boolean; canExport: boolean; reload: () => void }) {
  const { busy, run } = useAction();
  const [carry, setCarry] = useState(false);
  const [variance, setVariance] = useState("");
  const [ask, setAsk] = useState<"close" | "force" | "reopen" | null>(null);
  const answers = { open_orders: carry ? ("carry_forward" as const) : ("block" as const), ...(variance.trim() ? { variance_reason: variance.trim() } : {}) };
  const blockers = d.blockers.filter((b) => !(b === "ORDERS_OPEN" && carry) && !(b === "VARIANCE_REASON_REQUIRED" && variance.trim().length >= 3));
  const hard = blockers.filter((b) => b !== "TERMINALS_PENDING");

  const act = async (reason?: string) => {
    const fn = ask === "close" ? () => api.closeDay({ business_date: d.business_date, ...answers })
      : ask === "force" ? () => api.forceClose(d.day_close!.id, { reason: reason!, ...answers })
      : () => api.reopenDay(d.day_close!.id, reason!);
    const success = ask === "reopen" ? "The day is open again" : "Done";
    await run(async () => { await fn(); return true; }, { success });
    setAsk(null);
    reload();
  };
  const download = (format: string) => void run(async () => saveFile(await api.exportDay(d.business_date, format)), { errorTitle: "Could not make the file" });

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center gap-2">
        {d.state === "final" ? <StatusChip tone="success">Closed</StatusChip> : d.state === "pending_sync" ? <StatusChip tone="warning">Waiting for terminals</StatusChip> : <StatusChip tone="neutral">Open</StatusChip>}
        {d.z && <span className="fw-semibold">Z report {d.z.z_no}{d.z.revision > 1 ? ` (revision ${d.z.revision})` : ""}</span>}
        {d.z && !d.z.hash_valid && <StatusChip tone="danger">This report was changed after it was made</StatusChip>}
        {d.state !== "open" && d.day_close?.closed_at && <span className="text-secondary" style={{ fontSize: "0.82rem" }}>{cell("at", d.day_close.closed_at)} by {d.day_close.closed_by_name ?? "-"}{d.day_close.forced ? " (forced)" : ""}</span>}
        <div className="ms-auto d-flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" leftIcon={<FaPrint />} disabled={busy} onClick={() => void run(() => api.printDay(d.business_date), { success: "Sent to the printer" })}>Print</Button>
          {canExport && ["pdf", "xlsx", "csv"].map((f) => <Button key={f} size="sm" variant="secondary" leftIcon={<FaDownload />} disabled={busy} onClick={() => download(f)}>{f.toUpperCase()}</Button>)}
          {canClose && d.state !== "open" && d.day_close && <Button size="sm" variant="warning-soft" leftIcon={<FaLockOpen />} disabled={busy} onClick={() => setAsk("reopen")}>Open again</Button>}
          {canClose && d.state === "pending_sync" && d.day_close && <Button size="sm" variant="danger-soft" disabled={busy} onClick={() => setAsk("force")}>Close without the terminals</Button>}
        </div>
      </div>

      {d.state === "open" && (
        <div className="border rounded-3 p-3 d-flex flex-column gap-3">
          {blockers.length === 0 ? <div className="text-success fw-semibold">Nothing stands in the way of closing this day.</div> : <ul className="mb-0">{blockers.map((b) => <li key={b}>{WHY[b]}</li>)}</ul>}
          {d.unclosed_days.length > 0 && <div>Still open: {d.unclosed_days.map((x) => cell("day", x)).join(", ")}</div>}
          {d.open_shifts.length > 0 && <DataTable rows={d.open_shifts} />}
          {d.open_orders.length > 0 && (
            <>
              <DataTable rows={d.open_orders} />
              <label className="d-flex gap-2 align-items-center"><input type="checkbox" className="form-check-input m-0" checked={carry} onChange={(e) => setCarry(e.target.checked)} /> Carry these orders to the next day</label>
            </>
          )}
          {d.pending_terminals.length > 0 && <DataTable rows={d.pending_terminals} />}
          {d.blockers.includes("VARIANCE_REASON_REQUIRED") && (
            <FormField label="Why does the counted cash differ?" required>{(p) => <input {...p} className="form-control fv-input" maxLength={300} value={variance} onChange={(e) => setVariance(e.target.value)} />}</FormField>
          )}
          {canClose && <div><Button leftIcon={<FaLock />} disabled={busy || hard.length > 0} onClick={() => setAsk("close")}>Close this day</Button></div>}
        </div>
      )}

      <DayReport report={d.report} extras={d.extras} />
      {d.carried_forward.length > 0 && <section><h3 className="fw-semibold mb-2" style={{ fontSize: "0.95rem" }}>Orders carried to the next day</h3><DataTable rows={d.carried_forward} /></section>}
      {d.adjustments.length > 0 && <section><h3 className="fw-semibold mb-2" style={{ fontSize: "0.95rem" }}>Work of earlier closed days that arrived late</h3><DataTable rows={d.adjustments.map((a) => ({ business_date: a.business_date, ...((a.report as { totals: object }).totals) }))} only={["business_date", "bill_count", "net_sales_paise", "void_total_paise", "refund_total_paise"]} /></section>}

      <ConfirmDialog open={ask !== null} submitting={busy}
        title={ask === "reopen" ? "Open this day again?" : "Close this day?"}
        description={ask === "reopen" ? "Sales of this day can change again. A new revision of the Z report is made at the next close." : "No more sales can be added to this day after closing it."}
        confirmLabel={ask === "reopen" ? "Open again" : "Close the day"} danger={ask !== "close"} requireReason={ask !== "close"} hint="The Z report is made now."
        onCancel={() => setAsk(null)} onConfirm={({ reason }) => void act(reason)} />
    </div>
  );
}

function Past({ api, onPick }: { api: InsightsApi; onPick: (date: string) => void }) {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(() => api.days(page), [api, page]);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  if (!data.data.length) return <EmptyState title="No closed day yet" description="Days appear here after the first close." />;
  return (
    <>
      <DataTable rows={data.data} only={["business_date", "state", "z_no", "net_sales_paise", "variance_paise", "closed_by_name", "closed_at"]} actions={(r) => <Button size="sm" variant="ghost" onClick={() => onPick(String(r.business_date))}>Open</Button>} />
      <PagedControls page={page} pages={Math.ceil(data.meta.total / data.meta.limit)} limit={data.meta.limit} total={data.meta.total} onPageChange={setPage} />
    </>
  );
}
