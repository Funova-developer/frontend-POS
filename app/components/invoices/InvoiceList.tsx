"use client";

import { useCallback, useEffect, useState } from "react";
import { FaPlus } from "react-icons/fa";
import type { InvoiceList as ListData, InvoiceQuery, InvoiceStatus, InvoicingApi } from "../../lib/api/invoicingApi";
import { formatDate } from "../../lib/format";
import { DOC_LABEL, rowLook } from "../../lib/invoiceText";
import { formatRupees } from "../../lib/money";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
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
    const q: InvoiceQuery = { page, limit: 20, ...(search.trim() ? { search: search.trim() } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) };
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
      <div className="row g-2 mb-3">
        <Card k="Billed" v={formatRupees(t.billed_paise)} />
        <Card k="Received" v={formatRupees(t.paid_paise)} />
        <Card k="Still to receive" v={formatRupees(t.outstanding_paise)} tone={t.outstanding_paise > 0 ? "warn" : undefined} />
        <Card k="Credited back" v={formatRupees(t.credited_paise)} />
      </div>
      <div className="d-flex flex-wrap gap-2 align-items-center justify-content-between mb-3">
        <div className="d-flex flex-wrap gap-2" role="tablist" aria-label="Filter by status">
          {FILTERS.map((f) => {
            const n = f.key === "all" ? Object.values(t.counts).reduce((a, b) => a + b, 0) : f.key === "overdue" ? null : t.counts[f.key];
            return <button key={f.key} type="button" role="tab" aria-selected={filter === f.key} className={`pos-pill ${filter === f.key ? "active" : ""}`} onClick={() => change(setFilter)(f.key)}>{f.label}{n !== null && n > 0 ? ` (${n})` : ""}</button>;
          })}
        </div>
        {canCreate && <Button leftIcon={<FaPlus />} onClick={onNew}>New invoice</Button>}
      </div>
      <div className="d-flex flex-wrap gap-2 mb-3 align-items-end">
        <input className="fv-input" style={{ maxWidth: 300 }} placeholder="Search invoice number or client" aria-label="Search invoices" value={search} onChange={(e) => change(setSearch)(e.target.value)} />
        <label className="d-flex align-items-center gap-2" style={{ fontSize: "0.85rem" }}>From <input className="fv-input" type="date" value={from} onChange={(e) => change(setFrom)(e.target.value)} /></label>
        <label className="d-flex align-items-center gap-2" style={{ fontSize: "0.85rem" }}>To <input className="fv-input" type="date" value={to} min={from || undefined} onChange={(e) => change(setTo)(e.target.value)} /></label>
        {(from || to || search || filter !== "all") && <Button variant="ghost" size="sm" onClick={() => { setFrom(""); setTo(""); setSearch(""); setFilter("all"); setPage(1); }}>Clear</Button>}
      </div>
      {bad && <div className="alert alert-warning py-2" role="status">The “to” date is before the “from” date.</div>}
      {!data.data.length ? (
        <EmptyState title={filter === "all" && !search && !from && !to ? "No invoices yet" : "No invoice matches"} description={filter === "all" && !search && !from && !to ? (canCreate ? "Make your first GST invoice. Add your GST details and a client first if you have not." : "Nothing has been made yet.") : "Try other filters."} action={canCreate && filter === "all" && !search ? <Button leftIcon={<FaPlus />} onClick={onNew}>New invoice</Button> : undefined} />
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
      {data.meta.pages > 1 && (
        <div className="d-flex justify-content-between align-items-center mt-3">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="text-secondary" style={{ fontSize: "0.85rem" }}>Page {data.meta.page} of {data.meta.pages} · {data.meta.total} in all</span>
          <Button variant="secondary" size="sm" disabled={page >= data.meta.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
const Card = ({ k, v, tone }: { k: string; v: string; tone?: "warn" }) => (
  <div className="col-6 col-lg-3"><div className="pos-surface-muted rounded-3 p-3 h-100"><div className="text-secondary" style={{ fontSize: "0.78rem" }}>{k}</div><div className="fw-bold" style={{ fontSize: "1.2rem", color: tone === "warn" ? "var(--bs-warning-text-emphasis, #92400e)" : undefined, fontVariantNumeric: "tabular-nums" }}>{v}</div></div></div>
);
