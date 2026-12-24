"use client";

import { ReactNode } from "react";
import { FaArrowLeft } from "react-icons/fa";
import FormField from "../../ui/FormField";
import Select from "../../ui/Select";
import { formatPaise } from "../../../lib/api/posTypes";
import type { PosOrder, PosTable } from "../../../lib/api/posTypes";

export function Back({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="ot-back" onClick={onClick}>
      <FaArrowLeft size={11} /> Back to order tools
    </button>
  );
}

export function PanelTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-3">
      <h3 className="h6 fw-bold mb-1">{title}</h3>
      {hint && <p className="small text-secondary mb-0">{hint}</p>}
    </div>
  );
}

export function Actions({ children }: { children: ReactNode }) {
  return <div className="d-flex justify-content-end gap-2 mt-4">{children}</div>;
}

/** Why it is done. A few taps for the usual reasons, or type your own. */
export function ReasonField({
  value,
  onChange,
  suggestions,
  label = "Reason",
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  suggestions: string[];
  label?: string;
  error?: string | null;
}) {
  return (
    <FormField label={label} required error={error} hint="The manager sees this in the audit log.">
      {(p) => (
        <>
          <div className="d-flex flex-wrap gap-2 mb-2">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                className={`fv-chip ${value === s ? "fv-chip-success" : ""}`}
                style={{ border: 0, cursor: "pointer" }}
                onClick={() => onChange(s)}
              >
                {s}
              </button>
            ))}
          </div>
          <textarea className="fv-input" {...p} rows={2} maxLength={300} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Why are you doing this?" />
        </>
      )}
    </FormField>
  );
}

export const reasonOk = (v: string) => v.trim().length >= 3;

/** Tables a person can tap. Tables that cannot be chosen are greyed out and say why. */
export function TablePicker({
  tables,
  value,
  onChange,
  isFree,
}: {
  tables: PosTable[];
  value: string;
  onChange: (id: string) => void;
  isFree: (t: PosTable) => boolean;
}) {
  const floors = Array.from(new Set(tables.map((t) => t.floor_name || "Tables")));
  return (
    <div className="d-flex flex-column gap-3">
      {floors.map((f) => (
        <div key={f}>
          {floors.length > 1 && <div className="small fw-semibold text-secondary mb-2">{f}</div>}
          <div className="ot-table-pick">
            {tables
              .filter((t) => (t.floor_name || "Tables") === f)
              .map((t) => {
                const free = isFree(t);
                return (
                  <button
                    key={t.id}
                    type="button"
                    className="ot-table-btn"
                    aria-pressed={value === t.id}
                    disabled={!free}
                    onClick={() => onChange(t.id)}
                  >
                    {t.name}
                    <small>{free ? `${t.seats ?? t.capacity ?? ""} seats`.trim() : t.status === "blocked" ? "blocked" : "in use"}</small>
                  </button>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** A short, readable line for an order in a list: "#4 · T2 · 3 items · ₹483". */
export function orderLine(o: PosOrder): string {
  const where = o.table_name ? `Table ${o.table_name}` : o.channel === "takeaway" ? "Takeaway" : o.channel === "delivery" ? "Delivery" : "Counter";
  return `#${o.order_no ?? o.id.slice(0, 5)} · ${where} · ${o.item_count ?? o.items?.length ?? 0} items · ${formatPaise(o.total_paise)}`;
}

export function OrderPicker({
  orders,
  value,
  onChange,
  empty,
}: {
  orders: PosOrder[];
  value: string;
  onChange: (id: string) => void;
  empty: string;
}) {
  if (orders.length === 0) return <div className="small text-secondary py-3">{empty}</div>;
  return (
    <div className="ot-list">
      {orders.map((o) => (
        <div key={o.id} className={`ot-row ot-pick ${value === o.id ? "ot-on" : ""}`} onClick={() => onChange(o.id)} role="radio" aria-checked={value === o.id} tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onChange(o.id); } }}>
          <input type="radio" readOnly checked={value === o.id} tabIndex={-1} />
          <span>{orderLine(o)}</span>
        </div>
      ))}
    </div>
  );
}

export const METHOD_OPTIONS = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "card", label: "Card" },
  { value: "wallet", label: "Wallet" },
  { value: "other", label: "Other" },
];

export function MethodSelect({ value, onChange, label = "How" }: { value: string; onChange: (v: string) => void; label?: string }) {
  return (
    <FormField label={label}>{(p) => <Select id={p.id} value={value} onValueChange={onChange} options={METHOD_OPTIONS} />}</FormField>
  );
}

