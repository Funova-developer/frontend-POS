"use client";

import { panel } from "./ui";

import { DENOMINATIONS, type Counts, denominationTotalPaise } from "../../lib/cashText";
import { formatRupees } from "../../lib/money";

/**
 * Count the notes and coins one by one. Typing how many of each is quicker and more honest than typing a total,
 * and the server keeps the record. The total is worked out here and shown while typing.
 */
export default function Denominations({ value, onChange, disabled, hideTotal }: { value: Counts; onChange: (next: Counts) => void; disabled?: boolean; hideTotal?: boolean }) {
  const total = denominationTotalPaise(value);
  return (
    <div>
      <div className="row g-2">
        {DENOMINATIONS.map((d) => (
          <div key={d} className="col-6 col-sm-4">
            <label className="d-flex align-items-center gap-2 px-2 py-1" style={{ ...panel, ...(value[String(d)] ? { borderColor: "var(--accent)", background: "var(--accent-soft)" } : {}) }}>
              <span className="fw-semibold" style={{ width: 56, fontVariantNumeric: "tabular-nums" }}>₹{d}</span>
              <span className="text-secondary">×</span>
              <input className="fv-input" inputMode="numeric" autoComplete="off" placeholder="0" aria-label={`How many ${d} rupee ${d >= 20 ? "notes" : "coins or notes"}`} disabled={disabled}
                value={value[String(d)] ? String(value[String(d)]) : ""}
                onChange={(e) => { const n = e.target.value.replace(/\D/g, "").slice(0, 6); onChange({ ...value, [String(d)]: n === "" ? 0 : Number(n) }); }}
                style={{ minWidth: 0, padding: "4px 8px" }} />
            </label>
          </div>
        ))}
      </div>
      {!hideTotal && <div className="d-flex justify-content-between align-items-center mt-2 px-1">
        <span className="text-secondary">Total counted</span>
        <strong style={{ fontSize: "1.15rem", fontVariantNumeric: "tabular-nums" }}>{formatRupees(total)}</strong>
      </div>}
    </div>
  );
}
