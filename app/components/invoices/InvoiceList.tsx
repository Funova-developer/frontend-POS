"use client";

import { useCallback, useEffect, useState } from "react";
import { FaDownload, FaFileInvoice, FaSearch } from "react-icons/fa";
import type { InvoiceList as ListData, InvoiceQuery, InvoiceRow, InvoiceStatus, InvoicingApi } from "../../lib/api/invoicingApi";
import { formatDate } from "../../lib/format";
import { DOC_LABEL, rowLook } from "../../lib/invoiceText";
import { formatRupees } from "../../lib/money";
import { useToast } from "../../context/ToastContext";
import { Card, Chip, COLOR, Grid, Tab, th, td, Tile, type Tone } from "../cash/ui";
import { PeriodBar, saveBlob, usePeriod } from "../expenses/shared";
import Button from "../ui/Button";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import { errText } from "./shared";

type Filter = "all" | InvoiceStatus | "overdue";
const FILTERS: Array<{ key: Filter; label: string }> = [{ key: "all", label: "All" }, { key: "draft", label: "Draft" }, { key: "issued", label: "Issued" }, { key: "overdue", label: "Overdue" }, { key: "paid", label: "Paid" }, { key: "cancelled", label: "Cancelled" }];
const HOVER = "color-mix(in srgb, var(--accent) 9%, transparent)";
const TONE: Record<string, Tone> = { neutral: "grey", info: "blue", success: "green", danger: "red", warning: "amber" };

/** All invoices and credit notes of the outlet, with the money owed on top. */
export default function InvoiceList({ api, canCreate, refreshKey, onOpen, onNew }: { api: InvoicingApi; canCreate: boolean; refreshKey: number; onOpen: (id: string) => void; onNew: () => void }) {
  const toast = useToast();
  const [data, setData] = useState<ListData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState(""); const [page, setPage] = useState(1); const [limit, setLimit] = useState(20);
  const [busyId, setBusyId] = useState<string | null>(null);
  const per = usePeriod("all");
  const { from, to } = per.range;
  const bad = !!from && !!to && to < from;

  const load = useCallback(async () => {
    if (bad) return;
    const q: InvoiceQuery = { page, limit, ...(search.trim() ? { search: search.trim() } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) };
    if (filter === "overdue") q.overdue = "true"; else if (filter !== "all") q.status = filter;
    try { setData(await api.list(q)); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, filter, search, from, to, page, limit, bad]);
  useEffect(() => { const t = setTimeout(() => void load(), 250); return () => clearTimeout(t); }, [load, refreshKey]);
  const reset = () => setPage(1);
  useEffect(() => { const t = setTimeout(() => setPage(1), 0); return () => clearTimeout(t); }, [per.period, from, to]);

  const download = async (r: InvoiceRow) => {
    setBusyId(r.id);
    try { const { blob, filename } = await api.document(r.id, "pdf"); saveBlob(blob, filename.includes(".") ? filename : `${filename}.pdf`); }
    catch (e) { toast.error(errText(e), "Could not download"); } finally { setBusyId(null); }
  };

  if (error && !data) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return <LoadingState label="Loading the invoices..." />;
  const t = data.totals;
  const total = Object.values(t.counts).reduce((a, b) => a + b, 0);
  const filtered = filter !== "all" || !!search || per.period !== "all";
  return (
    <div className="d-flex flex-column gap-3">
      <Grid min={210}>
        <Tile fill="theme" label="Invoices" value={String(total)} hint={`${t.counts.issued + t.counts.paid} issued, ${t.counts.draft} draft`} />
        <Tile fill="teal" label="Total billed" value={formatRupees(t.billed_paise)} hint="All issued invoices" />
        <Tile top={COLOR.good} label="Received" value={formatRupees(t.paid_paise)} hint="Payments taken so far" />
        <Tile fill={t.outstanding_paise > 0 ? "amber" : undefined} top={t.outstanding_paise > 0 ? undefined : COLOR.good} label="Still to receive" value={formatRupees(t.outstanding_paise)} hint={t.credited_paise > 0 ? `${formatRupees(t.credited_paise)} credited back` : "Nothing is waiting"} />
      </Grid>

      <Card pad="16px 20px">
        <div className="d-flex flex-wrap gap-3 align-items-center justify-content-between">
          <div className="d-flex flex-wrap gap-2" role="group" aria-label="Filter by status">
            {FILTERS.map((f) => {
              const n = f.key === "all" ? total : f.key === "overdue" ? 0 : t.counts[f.key];
              return <Tab key={f.key} on={filter === f.key} onClick={() => { setFilter(f.key); reset(); }}>{f.label}{n > 0 ? ` (${n})` : ""}</Tab>;
            })}
          </div>
          <div style={{ position: "relative", width: 300, maxWidth: "100%" }}>
            <FaSearch aria-hidden="true" style={{ position: "absolute", left: 14, top: 14, color: COLOR.mute, fontSize: 13 }} />
            <input className="fv-input" style={{ paddingLeft: 38 }} placeholder="Search invoice number or client" aria-label="Search invoices" value={search} onChange={(e) => { setSearch(e.target.value); reset(); }} />
          </div>
        </div>
        <div style={{ marginTop: 14 }}><PeriodBar state={per} /></div>
        {bad && <div className="alert alert-warning py-2 mt-3 mb-0" role="status">The “to” date is before the “from” date.</div>}
      </Card>

      <Card pad="0">
        {!data.data.length ? (
          <EmptyState title={filtered ? "No invoice matches" : "No invoices yet"}
            description={filtered ? "Try another status, period or search." : canCreate ? "Make your first GST invoice. Add your GST details and a client first if you have not." : "Invoices will show here."}
            action={filtered ? <Button variant="secondary" onClick={() => { setFilter("all"); setSearch(""); per.setPeriod("all"); reset(); }}>Clear the filters</Button> : canCreate ? <Button onClick={onNew}>New invoice</Button> : undefined} />
        ) : (
          <div className="table-responsive">
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 860 }}>
              <thead><tr><th style={th}>Invoice</th><th style={th}>Client</th><th style={th}>Date</th><th style={th}>Status</th><th style={{ ...th, textAlign: "right" }}>Total</th><th style={{ ...th, textAlign: "right" }}>To receive</th><th style={{ ...th, textAlign: "right" }}>Actions</th></tr></thead>
              <tbody>
                {data.data.map((r) => {
                  const look = rowLook(r); const live = r.status === "issued" || r.status === "paid";
                  return (
                    <tr key={r.id} onClick={() => onOpen(r.id)} style={{ cursor: "pointer", opacity: r.status === "cancelled" ? 0.65 : 1 }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = HOVER; }} onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                      <td style={{ ...td, verticalAlign: "middle" }}>
                        <div className="d-flex align-items-center gap-3">
                          <span aria-hidden="true" className="d-inline-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 38, height: 38, borderRadius: 11, background: "var(--accent-soft)", color: "var(--accent)" }}><FaFileInvoice /></span>
                          <div><div style={{ fontWeight: 700 }}>{r.invoice_no ?? "Draft"}</div><div style={{ fontSize: 12.5, color: COLOR.mute }}>{DOC_LABEL[r.doc_type]}</div></div>
                        </div>
                      </td>
                      <td style={{ ...td, verticalAlign: "middle", fontWeight: 600 }}>{r.client_name ?? "—"}</td>
                      <td style={{ ...td, verticalAlign: "middle", whiteSpace: "nowrap" }}><div>{r.invoice_date ? formatDate(r.invoice_date) : "—"}</div>{r.due_date && <div style={{ fontSize: 12.5, color: r.is_overdue ? COLOR.bad : COLOR.mute }}>Due {formatDate(r.due_date)}</div>}</td>
                      <td style={{ ...td, verticalAlign: "middle" }}><Chip tone={TONE[look.tone] ?? "grey"}>{look.label}</Chip></td>
                      <td style={{ ...td, verticalAlign: "middle", textAlign: "right", fontWeight: 800, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{formatRupees(r.grand_total_paise)}</td>
                      <td style={{ ...td, verticalAlign: "middle", textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", fontWeight: 600, color: r.due_paise > 0 && r.doc_type === "invoice" && live ? (r.is_overdue ? COLOR.bad : undefined) : COLOR.mute }}>{r.doc_type === "invoice" && live ? formatRupees(r.due_paise) : "—"}</td>
                      <td style={{ ...td, verticalAlign: "middle", textAlign: "right", whiteSpace: "nowrap" }}>
                        <span className="d-inline-flex gap-2 justify-content-end">
                          {live && <Button variant="secondary" size="sm" iconOnly aria-label={`Download ${r.invoice_no ?? "invoice"} as PDF`} title="Download PDF" loading={busyId === r.id} onClick={(e) => { e.stopPropagation(); void download(r); }}><FaDownload /></Button>}
                          <Button variant="soft" size="sm" onClick={(e) => { e.stopPropagation(); onOpen(r.id); }}>Open</Button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {data.meta.total > 0 && <div style={{ padding: "0 20px 14px" }}><PagedControls page={data.meta.page} pages={data.meta.pages} total={data.meta.total} limit={limit} onPageChange={setPage} onLimitChange={(n) => { setLimit(n); setPage(1); }} /></div>}
      </Card>
    </div>
  );
}
