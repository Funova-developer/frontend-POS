"use client";

import type { ReactNode } from "react";
import { FaCheckCircle, FaExclamationTriangle } from "react-icons/fa";
import { formatRupees } from "../../lib/money";
import { COLOR, Num, tint } from "./ui";

/** Two choices as one rounded switch: "Type the total" / "Count notes and coins". */
export function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: "inline-flex", padding: 4, gap: 4, borderRadius: 999, border: `1px solid ${COLOR.line}`, background: "var(--bg-surface-muted, transparent)" }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            style={{ minHeight: 36, padding: "0 16px", borderRadius: 999, border: 0, fontSize: 14, fontWeight: 600, cursor: "pointer", background: on ? "var(--accent)" : "transparent", color: on ? "var(--accent-contrast, #fff)" : "inherit", transition: "background .15s" }}>{o.label}</button>
        );
      })}
    </div>
  );
}

/**
 * The count at a glance: what the box should hold, what you counted (live), and the result in one colour.
 * `expected` is null when the owner hides the expected amount (blind count): then only the counted figure shows.
 */
export default function CountCard({ title, expected, counted }: { title?: ReactNode; expected: number | null; counted: number | null }) {
  const diff = expected !== null && counted !== null ? counted - expected : null;
  const tone = diff === null ? COLOR.mute : diff === 0 ? COLOR.good : diff < 0 ? COLOR.bad : COLOR.petty;
  return (
    <div style={{ border: `1px solid ${diff === null ? COLOR.line : tint(tone, 40)}`, background: diff === null ? "transparent" : tint(tone, 9), borderRadius: 16, padding: "16px 18px", transition: "background .2s, border-color .2s" }}>
      {title && <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>{title}</div>}
      <div style={{ display: "grid", gridTemplateColumns: expected === null ? "1fr" : "1fr 1fr", gap: 14 }}>
        {expected !== null && (
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: COLOR.mute }}>Should hold</div>
            <Num size={26}>{formatRupees(expected)}</Num>
          </div>
        )}
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: COLOR.mute }}>You counted</div>
          <Num size={26}>{counted === null ? "-" : formatRupees(counted)}</Num>
        </div>
      </div>
      {diff !== null && (
        <div className="d-flex align-items-center gap-2" style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${tint(tone, 30)}`, color: tone, fontWeight: 700, fontSize: 14.5 }}>
          {diff === 0 ? <FaCheckCircle /> : <FaExclamationTriangle />}
          {diff === 0 ? "Matches the book" : `${formatRupees(Math.abs(diff))} ${diff < 0 ? "short" : "extra"}`}
          {diff !== 0 && <span style={{ fontWeight: 500, color: COLOR.mute }}>· write why below</span>}
        </div>
      )}
    </div>
  );
}
