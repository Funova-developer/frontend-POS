"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaPlus, FaPrint } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { orgApi } from "../lib/api/orgApi";
import { PrintCatalog, PrintJob, Printer, printingApi } from "../lib/api/printingApi";
import { Outlet, PosDevice } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import { timeAgo } from "../lib/format";
import { useTabParam } from "../lib/useTabParam";
import PageHeader from "./PageHeader";
import PrinterModal from "./printing/PrinterModal";
import { CONNECTION_SHORT, JOB_STATUS, KIND_TEXT, ROLE_SHORT, STATUS } from "./printing/printText";
import Button from "./ui/Button";
import ConfirmDialog from "./ui/ConfirmDialog";
import Select from "./ui/Select";
import StatusChip from "./ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

const TABS = ["printers", "jobs"] as const;

export default function PrintingView() {
  const { can } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useTabParam(TABS, "printers");
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [outletId, setOutletId] = useState("");
  const [catalog, setCatalog] = useState<PrintCatalog | null>(null);
  const [printers, setPrinters] = useState<Printer[] | null>(null);
  const [jobs, setJobs] = useState<PrintJob[] | null>(null);
  const [counters, setCounters] = useState<PosDevice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Printer | "new" | null>(null);
  const [removing, setRemoving] = useState<Printer | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const canManage = !!outletId && can("printer.manage", outletId);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const o = (await orgApi.listOutlets()).filter((x) => x.is_active !== false && can("printer.view", x.id));
        if (!live) return;
        setOutlets(o); setOutletId((cur) => cur || o[0]?.id || "");
        if (o.length === 0) setError("You do not have access to the printers of any outlet.");
      } catch (e) { if (live) setError(e instanceof ApiError ? e.message : "Could not load the outlets."); }
    })();
    return () => { live = false; };
  }, [can]);

  const load = useCallback(async () => {
    if (!outletId) return;
    try {
      const [c, p, j] = await Promise.all([catalog ? Promise.resolve(catalog) : printingApi.catalog(outletId), printingApi.listPrinters(outletId), printingApi.listJobs(outletId).catch(() => [] as PrintJob[])]);
      setCatalog(c); setPrinters(p); setJobs(j); setError(null);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the printers."); }
  }, [outletId, catalog]);
  useEffect(() => {
    if (!outletId) return;
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [outletId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!outletId) return;
    void orgApi.listDevices().then((d) => setCounters(d.filter((x) => x.outlet_id === outletId && x.status === "active" && ["pos", "hub", "manager"].includes(String(x.kind))))).catch(() => setCounters([]));
  }, [outletId]);
  // Printer status and the queue follow reality: a quiet refresh every 8 seconds while the tab is open.
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") void load(); };
    const t = setInterval(tick, 8000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [load]);

  const counterName = useMemo(() => new Map(counters.map((d) => [d.id, d.name])), [counters]);
  const act = async (key: string, fn: () => Promise<unknown>, ok: string, title: string) => {
    setBusy(key);
    try { await fn(); toast.success(ok, title); await load(); } catch (e) { toast.error(e instanceof ApiError ? e.message : "That did not work. Try again.", "Failed"); } finally { setBusy(null); }
  };

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Printing" title="Printers" icon={<FaPrint />} subtitle="Bill, kitchen and sticker printers of an outlet. Slips are drawn by the server (Hindi, logo and QR included) and printed by the counter the printer belongs to."
        actions={canManage && catalog ? <Button leftIcon={<FaPlus size={11} />} onClick={() => setEditing("new")}>Add a printer</Button> : undefined} />

      {outlets.length > 1 && <div style={{ maxWidth: 320 }}><Select value={outletId} onValueChange={(v) => { setOutletId(v); setPrinters(null); setJobs(null); }} options={outlets.map((o) => ({ value: o.id, label: o.name }))} aria-label="Outlet" /></div>}

      <div className="fv-tabs" role="tablist">
        {([["printers", "Printers"], ["jobs", "Print queue"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`fv-tab ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {error ? <ErrorState message={error} onRetry={() => void load()} /> : printers === null || catalog === null ? <LoadingState label="Loading printers..." /> : tab === "printers" ? (
        printers.length === 0 ? (
          <EmptyState title="No printer added yet" description="Add your bill printer first. You need the counter app open on the computer the printer is connected to."
            action={canManage ? <Button onClick={() => setEditing("new")}>Add a printer</Button> : undefined} />
        ) : (
          <div className="row g-3">
            {printers.map((p) => {
              const st = STATUS[p.status] ?? STATUS.unknown;
              return (
                <div className="col-12 col-xl-6" key={p.id}>
                  <div className="pos-surface p-3 h-100 d-flex flex-column gap-2" style={p.is_active ? undefined : { opacity: 0.6 }}>
                    <div className="d-flex align-items-start justify-content-between gap-2">
                      <div>
                        <div className="fw-bold">{p.name}{!p.is_active && <span className="text-secondary fw-normal"> (not in use)</span>}</div>
                        <div className="small text-secondary">{ROLE_SHORT[p.role] ?? p.role} · {p.paper === "label" ? `${p.label_width_mm}x${p.label_height_mm} mm sticker` : p.paper.toUpperCase()} · {CONNECTION_SHORT[p.connection] ?? p.connection}{p.address ? ` ${p.address}` : ""}</div>
                        <div className="small text-secondary">{p.host_device_id ? `Printed by ${counterName.get(p.host_device_id) ?? "a counter"}` : p.connection === "lan" ? "Any counter of this outlet" : "No counter chosen yet"} · {p.characters_per_line} characters per line</div>
                      </div>
                      <StatusChip tone={st.tone}>{st.label}</StatusChip>
                    </div>
                    {p.status_detail && st.tone !== "success" && <div className="small" style={{ color: "var(--danger, #b3261e)" }}>{p.status_detail}</div>}
                    {p.last_seen_at && <div className="fv-hint">Checked {timeAgo(p.last_seen_at)}</div>}
                    <div className="d-flex flex-wrap gap-2 mt-auto">
                      {canManage && <>
                        <Button size="sm" variant="secondary" loading={busy === `${p.id}:text`} onClick={() => void act(`${p.id}:text`, () => printingApi.testPrint(outletId, p.id, "text"), "A test page is on its way.", "Test sent")}>Test page</Button>
                        {p.role !== "document" && p.role !== "label" && <Button size="sm" variant="secondary" loading={busy === `${p.id}:image`} onClick={() => void act(`${p.id}:image`, () => printingApi.testPrint(outletId, p.id, "image"), "A picture page (Hindi, logo, QR, width) is on its way.", "Test sent")}>Hindi / QR test</Button>}
                        {p.has_drawer && <Button size="sm" variant="secondary" loading={busy === `${p.id}:drawer`} onClick={() => void act(`${p.id}:drawer`, () => printingApi.testPrint(outletId, p.id, "drawer"), "The drawer was told to open.", "Drawer")}>Open drawer</Button>}
                        <Button size="sm" variant="secondary" onClick={() => setEditing(p)}>Edit</Button>
                        <Button size="sm" variant="danger-soft" onClick={() => setRemoving(p)}>Remove</Button>
                      </>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : jobs === null || jobs.length === 0 ? (
        <EmptyState title="Nothing in the queue" description="Bills, kitchen slips and test pages show up here while they print, and stay so you can see what failed." />
      ) : (
        <div className="pos-surface p-3 p-md-4">
          <div className="table-responsive">
            <table className="table fv-table align-middle mb-0">
              <thead><tr><th>Slip</th><th className="d-none d-md-table-cell">Printer</th><th>Status</th><th className="d-none d-lg-table-cell">When</th><th /></tr></thead>
              <tbody>
                {jobs.map((j) => {
                  const st = JOB_STATUS[j.status] ?? JOB_STATUS.queued;
                  return (
                    <tr key={j.id}>
                      <td><div className="fw-semibold">{j.title}</div><div className="small text-secondary">{KIND_TEXT[j.kind] ?? j.kind}{j.copies > 1 ? ` · ${j.copies} copies` : ""}</div>{j.error && <div className="small" style={{ color: "var(--danger, #b3261e)" }}>{j.error}</div>}</td>
                      <td className="d-none d-md-table-cell">{j.printer_name ?? "-"}</td>
                      <td><StatusChip tone={st.tone}>{st.label}</StatusChip></td>
                      <td className="d-none d-lg-table-cell small text-secondary">{timeAgo(j.printed_at ?? j.created_at)}</td>
                      <td className="text-end">
                        {["failed", "expired", "cancelled"].includes(j.status) && <Button size="sm" variant="secondary" loading={busy === j.id} onClick={() => void act(j.id, () => printingApi.retryJob(outletId, j.id), "It will print again.", "Printing again")}>Print again</Button>}
                        {["queued", "failed"].includes(j.status) && <Button size="sm" variant="danger-soft" className="ms-2" onClick={() => void act(j.id, () => printingApi.cancelJob(outletId, j.id), "It was cancelled.", "Cancelled")}>Cancel</Button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editing && catalog && <PrinterModal outletId={outletId} catalog={catalog} counters={counters} printer={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={load} />}
      <ConfirmDialog open={!!removing} title={`Remove ${removing?.name ?? "this printer"}?`} description="Slips that were meant for it will not print. Kitchen stations that use it must be given another printer." confirmLabel="Remove printer" danger hint="You can add it again later."
        submitting={busy === "remove"} onCancel={() => setRemoving(null)}
        onConfirm={() => { const p = removing; if (p) void act("remove", () => printingApi.deletePrinter(outletId, p.id), "The printer was removed.", "Removed").then(() => setRemoving(null)); }} />
    </div>
  );
}
