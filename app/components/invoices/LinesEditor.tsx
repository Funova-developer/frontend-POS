"use client";

import { FaPlus, FaTrash } from "react-icons/fa";
import type { HsnEntry } from "../../lib/api/invoicingApi";
import { blankLine, GST_RATES, lineBefore, lineProblems, rateText, type LineDraft } from "../../lib/invoiceText";
import { formatRupees } from "../../lib/money";
import Button from "../ui/Button";
import Select from "../ui/Select";
import { COLOR, panel, tint } from "../cash/ui";
import { HsnPick } from "./shared";

let counter = 0;
export const nextLineKey = () => `l${++counter}`;

const Label = ({ htmlFor, children, opt }: { htmlFor: string; children: React.ReactNode; opt?: boolean }) => <label className="fv-label d-flex align-items-baseline gap-1" style={{ whiteSpace: "nowrap", minHeight: 20 }} htmlFor={htmlFor}>{children}{opt && <span className="fv-opt" style={{ fontSize: 11, fontWeight: 400 }}>optional</span>}</label>;

/** The lines of an invoice: what is billed, HSN or SAC code (searchable), quantity, rate, discount and GST rate. */
export default function LinesEditor({ lines, onChange, hsn, showErrors, disabled, inclusive }: { lines: LineDraft[]; onChange: (l: LineDraft[]) => void; hsn: HsnEntry[]; showErrors: boolean; disabled?: boolean; inclusive?: boolean }) {
  const set = (key: string, patch: Partial<LineDraft>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const pickHsn = (key: string, code: string, rate: number | null) => {
    const patch: Partial<LineDraft> = { hsn_sac: code };
    if (rate !== null && (GST_RATES as readonly number[]).includes(rate)) patch.gst_bp = rate;
    set(key, patch);
  };
  return (
    <div>
      <div className="d-flex flex-column gap-3">
        {lines.map((l, i) => {
          const p = showErrors ? lineProblems(l) : {};
          const before = lineBefore(l);
          return (
            <div key={l.key} style={{ ...panel, padding: 16, background: "var(--bg-surface-muted, transparent)" }} data-testid={`line-${i}`}>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span className="d-inline-flex align-items-center gap-2" style={{ fontSize: 13.5, fontWeight: 700 }}>
                  <span style={{ width: 26, height: 26, borderRadius: 8, background: tint("var(--accent)", 18), color: "var(--accent)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12.5 }}>{i + 1}</span>Item
                </span>
                <span className="d-inline-flex align-items-center gap-3">
                  <span style={{ fontSize: 13, color: COLOR.mute }}>{inclusive ? "Line total (GST included)" : "Before GST"} <strong style={{ color: "inherit", fontSize: 15 }}>{before === null ? "—" : formatRupees(before)}</strong></span>
                  {lines.length > 1 && !disabled && <Button variant="ghost" size="sm" iconOnly aria-label={`Remove item ${i + 1}`} onClick={() => onChange(lines.filter((x) => x.key !== l.key))}><FaTrash /></Button>}
                </span>
              </div>
              <div className="row g-3 align-items-start">
                <div className="col-12 col-md-8">
                  <Label htmlFor={`d-${l.key}`}>What are you billing for?</Label>
                  <input id={`d-${l.key}`} className={`fv-input ${p.description ? "is-invalid" : ""}`} maxLength={300} value={l.description} disabled={disabled} placeholder="For example: Game play card" onChange={(e) => set(l.key, { description: e.target.value })} />
                  {p.description && <div className="fv-error">{p.description}</div>}
                </div>
                <div className="col-12 col-md-4">
                  <Label htmlFor={`h-${l.key}`}>HSN / SAC</Label>
                  <HsnPick id={`h-${l.key}`} value={l.hsn_sac} list={hsn} invalid={!!p.hsn_sac} disabled={disabled} onPick={(c, r) => pickHsn(l.key, c, r)} />
                  {p.hsn_sac && <div className="fv-error">{p.hsn_sac}</div>}
                </div>
                <div className="col-6 col-md-2">
                  <Label htmlFor={`q-${l.key}`}>Quantity</Label>
                  <input id={`q-${l.key}`} className={`fv-input ${p.quantity ? "is-invalid" : ""}`} inputMode="decimal" value={l.quantity} disabled={disabled} onChange={(e) => set(l.key, { quantity: e.target.value })} />
                  {p.quantity && <div className="fv-error">{p.quantity}</div>}
                </div>
                <div className="col-6 col-md-2">
                  <Label htmlFor={`u-${l.key}`} opt>Unit</Label>
                  <input id={`u-${l.key}`} className={`fv-input ${p.unit ? "is-invalid" : ""}`} maxLength={20} value={l.unit} disabled={disabled} placeholder="nos, kg, hr" onChange={(e) => set(l.key, { unit: e.target.value })} />
                  {p.unit && <div className="fv-error">{p.unit}</div>}
                </div>
                <div className="col-6 col-md-3">
                  <Label htmlFor={`r-${l.key}`}>{inclusive ? "Rate with GST (₹)" : "Rate (₹)"}</Label>
                  <input id={`r-${l.key}`} className={`fv-input ${p.rate ? "is-invalid" : ""}`} inputMode="decimal" value={l.rate} disabled={disabled} onChange={(e) => set(l.key, { rate: e.target.value })} />
                  {p.rate && <div className="fv-error">{p.rate}</div>}
                </div>
                <div className="col-6 col-md-3">
                  <Label htmlFor={`x-${l.key}`} opt>Discount (₹)</Label>
                  <input id={`x-${l.key}`} className={`fv-input ${p.discount ? "is-invalid" : ""}`} inputMode="decimal" value={l.discount} disabled={disabled} onChange={(e) => set(l.key, { discount: e.target.value })} />
                  {p.discount && <div className="fv-error">{p.discount}</div>}
                </div>
                <div className="col-12 col-md-2">
                  <Label htmlFor={`g-${l.key}`}>GST rate</Label>
                  <Select id={`g-${l.key}`} value={String(l.gst_bp)} disabled={disabled} searchable={false} onValueChange={(v) => set(l.key, { gst_bp: Number(v) })} options={GST_RATES.map((r) => ({ value: String(r), label: rateText(r) }))} />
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
