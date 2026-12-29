"use client";

import type { Client, Registration } from "../../lib/api/invoicingApi";
import { formatDate } from "../../lib/format";
import { lineBefore, rateText, type LineDraft } from "../../lib/invoiceText";
import { formatRupees } from "../../lib/money";

export interface Watermark { text: string; logo: boolean }
export interface PreviewData {
  reg: Registration | null; client: Client | null; logoUrl: string | null; invoiceNo?: string | null; date: string; due: string; reference: string; supplyName: string;
  lines: LineDraft[]; est: { taxable: number; cgst: number; sgst: number; igst: number; total: number }; intra: boolean; inclusive: boolean; reverse: boolean;
  notes: string; terms: string; watermark: Watermark;
}

const INK = "#1c2433"; const SOFT = "#6b7385"; const LINE = "#e3e7ee";

/** The invoice as the client will see it, drawn from what is typed in the form. The final PDF is made by the server when you save. */
export default function InvoicePreview({ d }: { d: PreviewData }) {
  const { reg, client, est } = d;
  const mark = d.watermark.text.trim();
  return (
    <div style={{ background: "var(--bg-surface-muted, #eef1f6)", borderRadius: 14, padding: 16 }}>
      <div data-testid="invoice-preview" style={{ position: "relative", overflow: "hidden", background: "#fff", color: INK, maxWidth: 820, margin: "0 auto", padding: "34px 38px", borderRadius: 6, boxShadow: "0 4px 22px rgba(20,30,50,0.14)", fontSize: 13, lineHeight: 1.45 }}>
        {(mark || (d.watermark.logo && d.logoUrl)) && (
          <div aria-hidden="true" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
            {mark ? <span style={{ transform: "rotate(-30deg)", fontSize: 84, fontWeight: 800, letterSpacing: 6, color: "#16a34a", opacity: 0.09, whiteSpace: "nowrap" }}>{mark}</span>
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={d.logoUrl!} alt="" style={{ transform: "rotate(-30deg)", width: "62%", opacity: 0.09 }} />}
          </div>
        )}
        <div style={{ position: "relative" }}>
          <div className="d-flex justify-content-between align-items-start gap-3">
            <div>
              <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.01em" }}>Tax Invoice</div>
              <div style={{ color: SOFT, marginTop: 4 }}>Invoice no. <strong style={{ color: INK }}>{d.invoiceNo ?? "Given when issued"}</strong></div>
              <div style={{ color: SOFT }}>Date <strong style={{ color: INK }}>{d.date ? formatDate(d.date) : "—"}</strong>{d.due && <> · Due <strong style={{ color: INK }}>{formatDate(d.due)}</strong></>}</div>
              {d.reference && <div style={{ color: SOFT }}>Reference <strong style={{ color: INK }}>{d.reference}</strong></div>}
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {d.logoUrl && <img src={d.logoUrl} alt="Logo" style={{ maxHeight: 56, maxWidth: 170, objectFit: "contain" }} />}
          </div>

          <div className="row g-3" style={{ marginTop: 18 }}>
            <Party title="Billed by" name={reg ? (reg.trade_name || reg.legal_name) : "Choose your GST details"} rows={reg ? [[reg.address_line1, reg.address_line2, reg.city, reg.pincode].filter(Boolean).join(", "), reg.state ?? "", `GSTIN ${reg.gstin}`, reg.phone ?? ""] : []} />
            <Party title="Billed to" name={client?.name ?? "Choose a client"} rows={client ? [[client.address_line1, client.address_line2, client.city, client.pincode].filter(Boolean).join(", "), client.state ?? "", client.gstin ? `GSTIN ${client.gstin}` : "", client.phone ?? ""] : []} />
          </div>
          <div style={{ marginTop: 10, color: SOFT }}>Place of supply: <strong style={{ color: INK }}>{d.supplyName || "—"}</strong>{d.reverse && <> · Tax is paid by the client (reverse charge)</>}</div>

          <div className="table-responsive" style={{ marginTop: 14 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 560 }}>
              <thead><tr style={{ background: "#16a34a", color: "#fff" }}>
                {["#", "Item", "HSN/SAC", "Qty", "Rate", "GST", "Amount"].map((h, i) => <th key={h} style={{ padding: "8px 10px", fontSize: 12, textAlign: i >= 3 ? "right" : "left", fontWeight: 700 }}>{h}</th>)}
              </tr></thead>
              <tbody>
                {d.lines.map((l, i) => {
                  const before = lineBefore(l);
                  return (
                    <tr key={l.key} style={{ borderBottom: `1px solid ${LINE}` }}>
                      <td style={{ padding: "8px 10px", color: SOFT }}>{i + 1}</td>
                      <td style={{ padding: "8px 10px", fontWeight: 600 }}>{l.description || <span style={{ color: SOFT }}>Item {i + 1}</span>}</td>
                      <td style={{ padding: "8px 10px" }}>{l.hsn_sac || "—"}</td>
                      <td style={{ padding: "8px 10px", textAlign: "right" }}>{l.quantity}{l.unit ? ` ${l.unit}` : ""}</td>
                      <td style={{ padding: "8px 10px", textAlign: "right" }}>{l.rate || "—"}</td>
                      <td style={{ padding: "8px 10px", textAlign: "right" }}>{rateText(l.gst_bp)}</td>
                      <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 700 }}>{before === null ? "—" : formatRupees(before)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="d-flex justify-content-end" style={{ marginTop: 12 }}>
            <div style={{ minWidth: 250 }}>
              <T k={d.inclusive ? "Before GST (worked out)" : "Before GST"} v={formatRupees(est.taxable)} />
              {d.intra ? <><T k="CGST" v={formatRupees(est.cgst)} /><T k="SGST" v={formatRupees(est.sgst)} /></> : <T k="IGST" v={formatRupees(est.igst)} />}
              <div style={{ borderTop: `2px solid ${INK}`, marginTop: 6, paddingTop: 6 }}><T k="Total" v={formatRupees(est.total)} strong /></div>
              <div style={{ fontSize: 11, color: SOFT, marginTop: 4, textAlign: "right" }}>An estimate. The exact total, with round off, is worked out when you save.</div>
            </div>
          </div>

          {reg?.bank && (
            <div style={{ marginTop: 16, border: `1px solid ${LINE}`, borderRadius: 8, padding: "10px 14px" }}>
              <div style={{ fontWeight: 700, marginBottom: 2 }}>Bank details</div>
              <div style={{ color: SOFT }}>{reg.bank.account_name} · {reg.bank.bank_name} · A/c {reg.bank.account_number} · IFSC {reg.bank.ifsc}{reg.bank.upi_id ? ` · UPI ${reg.bank.upi_id}` : ""}</div>
            </div>
          )}
          {(d.notes.trim() || d.terms.trim() || reg?.terms) && (
            <div style={{ marginTop: 14, color: SOFT, whiteSpace: "pre-wrap" }}>
              {d.notes.trim() && <div><strong style={{ color: INK }}>Note:</strong> {d.notes.trim()}</div>}
              {(d.terms.trim() || reg?.terms) && <div style={{ marginTop: 6 }}><strong style={{ color: INK }}>Terms:</strong> {d.terms.trim() || reg?.terms}</div>}
            </div>
          )}
          <div style={{ marginTop: 18, textAlign: "center", fontSize: 11, color: SOFT }}>This is an electronically generated document, no signature is required.</div>
        </div>
      </div>
    </div>
  );
}

const T = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => (
  <div className="d-flex justify-content-between gap-4" style={{ padding: "2px 0", fontWeight: strong ? 800 : 500, fontSize: strong ? 15 : 13 }}><span style={{ color: strong ? INK : SOFT }}>{k}</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{v}</span></div>
);
function Party({ title, name, rows }: { title: string; name: string; rows: string[] }) {
  return (
    <div className="col-6"><div style={{ border: `1px solid ${LINE}`, borderRadius: 8, padding: "10px 14px", height: "100%" }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "#16a34a", textTransform: "uppercase", letterSpacing: "0.06em" }}>{title}</div>
      <div style={{ fontWeight: 700, fontSize: 14, marginTop: 2 }}>{name}</div>
      {rows.filter(Boolean).map((r, i) => <div key={i} style={{ color: SOFT }}>{r}</div>)}
    </div></div>
  );
}
