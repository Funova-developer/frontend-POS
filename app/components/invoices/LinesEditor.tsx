"use client";

import { FaPlus, FaTrash } from "react-icons/fa";
import type { HsnEntry } from "../../lib/api/invoicingApi";
import { blankLine, GST_RATES, lineBefore, lineProblems, rateText, type LineDraft } from "../../lib/invoiceText";
import { formatRupees } from "../../lib/money";
import Button from "../ui/Button";

let counter = 0;
export const nextLineKey = () => `l${++counter}`;

/** The lines of an invoice: what is billed, HSN or SAC code, quantity, rate, discount and GST rate. */
export default function LinesEditor({ lines, onChange, hsn, showErrors, disabled }: { lines: LineDraft[]; onChange: (l: LineDraft[]) => void; hsn: HsnEntry[]; showErrors: boolean; disabled?: boolean }) {
  const set = (key: string, patch: Partial<LineDraft>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const setHsn = (key: string, code: string) => {
    const hit = hsn.find((h) => h.code === code.trim());
    const patch: Partial<LineDraft> = { hsn_sac: code };
    if (hit && hit.rate_bp !== null && (GST_RATES as readonly number[]).includes(hit.rate_bp)) patch.gst_bp = hit.rate_bp;
    set(key, patch);
  };
  return (
    <div>
      <datalist id="hsn-codes">{hsn.map((h) => <option key={h.code} value={h.code}>{h.title}</option>)}</datalist>
      <div className="d-flex flex-column gap-3">
        {lines.map((l, i) => {
          const p = showErrors ? lineProblems(l) : {};
          const before = lineBefore(l);
          return (
            <div key={l.key} className="pos-surface-muted p-3 rounded-3" data-testid={`line-${i}`}>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span className="fw-semibold" style={{ fontSize: "0.85rem" }}>Item {i + 1}</span>
                {lines.length > 1 && !disabled && <Button variant="ghost" size="sm" iconOnly aria-label={`Remove item ${i + 1}`} onClick={() => onChange(lines.filter((x) => x.key !== l.key))}><FaTrash /></Button>}
              </div>
              <div className="row g-2">
                <div className="col-12">
                  <label className="fv-label" htmlFor={`d-${l.key}`}>What are you billing for?</label>
                  <input id={`d-${l.key}`} className={`fv-input ${p.description ? "is-invalid" : ""}`} maxLength={300} value={l.description} disabled={disabled} placeholder="For example: Game play card" onChange={(e) => set(l.key, { description: e.target.value })} />
                  {p.description && <div className="fv-error">{p.description}</div>}
                </div>
                <div className="col-6 col-md-3">
                  <label className="fv-label" htmlFor={`h-${l.key}`}>HSN / SAC</label>
                  <input id={`h-${l.key}`} className={`fv-input ${p.hsn_sac ? "is-invalid" : ""}`} list="hsn-codes" inputMode="numeric" maxLength={8} value={l.hsn_sac} disabled={disabled} placeholder="For example: 9504" onChange={(e) => setHsn(l.key, e.target.value.replace(/\D/g, ""))} />
                  {p.hsn_sac && <div className="fv-error">{p.hsn_sac}</div>}
                </div>
                <div className="col-6 col-md-2">
                  <label className="fv-label" htmlFor={`q-${l.key}`}>Quantity</label>
                  <input id={`q-${l.key}`} className={`fv-input ${p.quantity ? "is-invalid" : ""}`} inputMode="decimal" value={l.quantity} disabled={disabled} onChange={(e) => set(l.key, { quantity: e.target.value })} />
                  {p.quantity && <div className="fv-error">{p.quantity}</div>}
                </div>
                <div className="col-6 col-md-2">
                  <label className="fv-label" htmlFor={`u-${l.key}`}>Unit <span className="fv-opt">(optional)</span></label>
                  <input id={`u-${l.key}`} className="fv-input" maxLength={20} value={l.unit} disabled={disabled} placeholder="nos, kg, hr" onChange={(e) => set(l.key, { unit: e.target.value })} />
                </div>
                <div className="col-6 col-md-2">
                  <label className="fv-label" htmlFor={`r-${l.key}`}>Rate (₹)</label>
                  <input id={`r-${l.key}`} className={`fv-input ${p.rate ? "is-invalid" : ""}`} inputMode="decimal" value={l.rate} disabled={disabled} onChange={(e) => set(l.key, { rate: e.target.value })} />
                  {p.rate && <div className="fv-error">{p.rate}</div>}
                </div>
                <div className="col-6 col-md-3">
                  <label className="fv-label" htmlFor={`g-${l.key}`}>GST rate</label>
                  <select id={`g-${l.key}`} className="fv-input" value={l.gst_bp} disabled={disabled} onChange={(e) => set(l.key, { gst_bp: Number(e.target.value) })}>
                    {GST_RATES.map((r) => <option key={r} value={r}>{rateText(r)}</option>)}
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <label className="fv-label" htmlFor={`x-${l.key}`}>Discount (₹) <span className="fv-opt">(optional)</span></label>
                  <input id={`x-${l.key}`} className={`fv-input ${p.discount ? "is-invalid" : ""}`} inputMode="decimal" value={l.discount} disabled={disabled} onChange={(e) => set(l.key, { discount: e.target.value })} />
                  {p.discount && <div className="fv-error">{p.discount}</div>}
                </div>
                <div className="col-12 col-md-6 d-flex align-items-end justify-content-md-end">
                  <span className="text-secondary" style={{ fontSize: "0.85rem" }}>This item before GST: <strong className="text-body">{before === null ? "—" : formatRupees(before)}</strong></span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {!disabled && <Button variant="soft" size="sm" className="mt-3" leftIcon={<FaPlus />} onClick={() => onChange([...lines, blankLine(nextLineKey())])}>Add another item</Button>}
    </div>
  );
}
