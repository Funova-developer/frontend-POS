"use client";

import { useCallback, useEffect, useState } from "react";
import { FaCheckCircle, FaFileInvoiceDollar, FaHourglassHalf, FaPlus, FaSearch, FaUndo } from "react-icons/fa";
import type { InvoiceList as ListData, InvoiceQuery, InvoiceStatus, InvoicingApi } from "../../lib/api/invoicingApi";
import { formatDate } from "../../lib/format";
import { DOC_LABEL, rowLook } from "../../lib/invoiceText";
import { formatRupees } from "../../lib/money";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { errText } from "./shared";

type Filter = "all" | InvoiceStatus | "overdue";
const FILTERS: Array<{ key: Filter; label: string }> = [{ key: "all", label: "All" }, { key: "draft", label: "Drafts" }, { key: "issued", label: "Issued" }, { key: "overdue", label: "Overdue" }, { key: "paid", label: "Paid" }, { key: "cancelled", label: "Cancelled" }];

/** All invoices and credit notes of the outlet, with the money owed on top. */
export default function InvoiceList({ api, canCreate, refreshKey, onOpen, onNew }: { api: InvoicingApi; canCreate: boolean; refreshKey: number; onOpen: (id: string) => void; onNew: () => void }) {
  const [data, setData] = useState<ListData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState(""); const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [page, setPage] = useState(1);
  const bad = !!from && !!to && to < from;

  const load = useCallback(async () => {
    if (bad) return;
    const q: InvoiceQuery = { page, limit: 10, ...(search.trim() ? { search: search.trim() } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) };
    if (filter === "overdue") q.overdue = "true"; else if (filter !== "all") q.status = filter;
    try { setData(await api.list(q)); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, filter, search, from, to, page, bad]);
  useEffect(() => { const t = setTimeout(() => void load(), 250); return () => clearTimeout(t); }, [load, refreshKey]);
  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  if (error && !data) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return <LoadingState label="Loading the invoices..." />;
  const t = data.totals;
  return (
    <div>
      <div className="row g-3 mb-3">
        <div className="col-6 col-lg-3">
          <div className="fv-kpi-card fv-kpi-blue p-3 h-100 d-flex align-items-center gap-3">
            <div className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 42, height: 42, backgroundColor: "var(--fv-blue-soft)", color: "var(--fv-blue)" }}>
              <FaFileInvoiceDollar size={16} />
            </div>
            <div className="min-w-0 position-relative" style={{ zIndex: 1 }}>
              <div className="small fw-medium" style={{ color: "var(--text-secondary)" }}>Billed</div>
              <div className="h4 fw-bold mb-0 tabular-nums">{formatRupees(t.billed_paise)}</div>
              <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>Total invoiced</div>
            </div>
          </div>
        </div>

        <div className="col-6 col-lg-3">
          <div className="fv-kpi-card fv-kpi-green p-3 h-100 d-flex align-items-center gap-3">
            <div className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 42, height: 42, backgroundColor: "var(--fv-green-100)", color: "var(--fv-green-800)" }}>
              <FaCheckCircle size={16} />
            </div>
            <div className="min-w-0 position-relative" style={{ zIndex: 1 }}>
              <div className="small fw-medium" style={{ color: "var(--text-secondary)" }}>Received</div>
              <div className="h4 fw-bold mb-0 tabular-nums">{formatRupees(t.paid_paise)}</div>
              <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>Payments collected</div>
            </div>
          </div>
        </div>

        <div className="col-6 col-lg-3">
          <div className="fv-kpi-card fv-kpi-amber p-3 h-100 d-flex align-items-center gap-3">
            <div className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 42, height: 42, backgroundColor: "var(--fv-amber-soft)", color: "var(--fv-amber)" }}>
              <FaHourglassHalf size={15} />
            </div>
            <div className="min-w-0 position-relative" style={{ zIndex: 1 }}>
              <div className="small fw-medium" style={{ color: "var(--text-secondary)" }}>Still to receive</div>
              <div className="h4 fw-bold mb-0 tabular-nums" style={{ color: t.outstanding_paise > 0 ? "var(--fv-amber)" : undefined }}>{formatRupees(t.outstanding_paise)}</div>
              <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>Pending balance</div>
            </div>
          </div>
        </div>

        <div className="col-6 col-lg-3">
          <div className="fv-kpi-card fv-kpi-purple p-3 h-100 d-flex align-items-center gap-3">
            <div className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 42, height: 42, backgroundColor: "rgba(139, 92, 246, 0.14)", color: "#7c3aed" }}>
              <FaUndo size={14} />
            </div>
            <div className="min-w-0 position-relative" style={{ zIndex: 1 }}>
              <div className="small fw-medium" style={{ color: "var(--text-secondary)" }}>Credited back</div>
              <div className="h4 fw-bold mb-0 tabular-nums">{formatRupees(t.credited_paise)}</div>
              <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>Credit notes issued</div>
            </div>
          </div>
        </div>
      </div>

      <div className="d-flex flex-wrap gap-2 align-items-center justify-content-between mb-3">
        <div className="d-flex flex-wrap gap-2" role="tablist" aria-label="Filter by status">
          {FILTERS.map((f) => {
            const n = f.key === "all" ? Object.values(t.counts).reduce((a, b) => a + b, 0) : f.key === "overdue" ? null : t.counts[f.key];
            return <button key={f.key} type="button" role="tab" aria-selected={filter === f.key} className={`pos-pill ${filter === f.key ? "active" : ""}`} onClick={() => change(setFilter)(f.key)}>{f.label}{n !== null && n > 0 ? ` (${n})` : ""}</button>;
          })}
        </div>
        {canCreate && (
          <button type="button" onClick={onNew} className="pos-btn-primary rounded-pill px-4 py-2 d-inline-flex align-items-center gap-2" style={{ fontSize: "0.84rem" }}>
            <FaPlus size={11} />
            <span>New invoice</span>
          </button>
        )}
      </div>
      <div className="d-flex flex-wrap gap-2 mb-3 align-items-center">
        <label className="fv-search" style={{ minWidth: 260, flex: "1 1 260px", maxWidth: 340 }}>
          <FaSearch size={12} aria-hidden />
          <input placeholder="Search invoice number or client" aria-label="Search invoices" value={search} onChange={(e) => change(setSearch)(e.target.value)} />
        </label>
        <label className="d-flex align-items-center gap-2 small text-secondary">From <input className="fv-input" style={{ width: 155, padding: "5px 10px", minHeight: 38 }} type="date" value={from} onChange={(e) => change(setFrom)(e.target.value)} /></label>
        <label className="d-flex align-items-center gap-2 small text-secondary">To <input className="fv-input" style={{ width: 155, padding: "5px 10px", minHeight: 38 }} type="date" value={to} min={from || undefined} onChange={(e) => change(setTo)(e.target.value)} /></label>
        {(from || to || search || filter !== "all") && <Button variant="ghost" size="sm" onClick={() => { setFrom(""); setTo(""); setSearch(""); setFilter("all"); setPage(1); }}>Clear</Button>}
      </div>
      {bad && <div className="alert alert-warning py-2" role="status">The “to” date is before the “from” date.</div>}
      {!data.data.length ? (
        <div className="pos-surface-muted p-4 p-md-5 text-center my-2 rounded-4">
          <div className="rounded-circle d-inline-flex align-items-center justify-content-center mb-3" style={{ width: 72, height: 72, backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}>
            <FaFileInvoiceDollar size={28} />
          </div>
          <h6 className="fw-bold mb-1">{filter === "all" && !search && !from && !to ? "No invoices yet" : "No invoice matches"}</h6>
          <p className="mb-3" style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
            {filter === "all" && !search && !from && !to ? (canCreate ? "Make your first GST invoice. Add your GST details and a client first if you have not." : "Nothing has been made yet.") : "Try other filters."}
          </p>
          {canCreate && filter === "all" && !search && (
            <button type="button" onClick={onNew} className="pos-btn-primary rounded-pill px-4 py-2 d-inline-flex align-items-center gap-2" style={{ fontSize: "0.84rem" }}>
              <FaPlus size={11} />
              <span>New invoice</span>
            </button>
          )}
        </div>
      ) : (
        <div className="table-responsive">
          <table className="pos-table">
            <thead><tr><th>Number</th><th>Client</th><th>Date</th><th>Due</th><th className="text-end">Total</th><th className="text-end">To receive</th><th>Status</th></tr></thead>
            <tbody>
              {data.data.map((r) => {
                const look = rowLook(r);
                return (
                  <tr key={r.id} style={{ cursor: "pointer" }} onClick={() => onOpen(r.id)}>
                    <td className="fw-semibold"><button type="button" className="btn btn-link p-0 fw-semibold" onClick={(e) => { e.stopPropagation(); onOpen(r.id); }}>{r.invoice_no ?? "Draft"}</button>{r.doc_type === "credit_note" && <div className="text-secondary" style={{ fontSize: "0.72rem" }}>{DOC_LABEL.credit_note}</div>}</td>
                    <td>{r.client_name ?? "—"}</td>
                    <td>{r.invoice_date ? formatDate(r.invoice_date) : "—"}</td>
                    <td>{r.due_date ? formatDate(r.due_date) : "—"}</td>
                    <td className="text-end" style={{ fontVariantNumeric: "tabular-nums" }}>{formatRupees(r.grand_total_paise)}</td>
                    <td className="text-end" style={{ fontVariantNumeric: "tabular-nums" }}>{r.doc_type === "invoice" && (r.status === "issued" || r.status === "paid") ? formatRupees(r.due_paise) : "—"}</td>
                    <td><StatusChip tone={look.tone}>{look.label}</StatusChip></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {(data.meta.total > 10 || data.meta.pages > 1) && (
        <div className="d-flex justify-content-between align-items-center mt-3">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="text-secondary" style={{ fontSize: "0.85rem" }}>Page {data.meta.page} of {data.meta.pages} · {data.meta.total} in all</span>
          <Button variant="secondary" size="sm" disabled={page >= data.meta.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
