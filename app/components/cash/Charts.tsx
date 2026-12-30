"use client";

import type { ReactNode } from "react";
import { formatRupees } from "../../lib/money";
import { COLOR } from "./ui";

export interface Part { key: string; label: string; value: number; color: string }

/** A ring that shows how a total is split. Pure SVG, so it follows the theme and needs no library. */
export function Donut({ parts, centre, sub, size = 190 }: { parts: Part[]; centre: ReactNode; sub?: ReactNode; size?: number }) {
  const total = parts.reduce((n, p) => n + Math.max(0, p.value), 0);
  const r = 70, c = 2 * Math.PI * r;
  let at = 0;
  return (
    <div style={{ position: "relative", width: size, height: size, flex: "none" }}>
      <svg viewBox="0 0 180 180" width={size} height={size} role="img" aria-label={parts.map((p) => `${p.label} ${formatRupees(p.value)}`).join(", ")}>
        <circle cx="90" cy="90" r={r} fill="none" stroke="var(--border-color, #E2E6EC)" strokeWidth="20" opacity="0.6" />
        {total > 0 && parts.filter((p) => p.value > 0).map((p) => {
          const len = (p.value / total) * c;
          const el = <circle key={p.key} cx="90" cy="90" r={r} fill="none" stroke={p.color} strokeWidth="20" strokeDasharray={`${Math.max(0, len - 2)} ${c - Math.max(0, len - 2)}`} strokeDashoffset={-at} transform="rotate(-90 90 90)" />;
          at += len;
          return el;
        })}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 34 }}>
        <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", lineHeight: 1.1 }}>{centre}</div>
        {sub && <div style={{ fontSize: 12, color: COLOR.mute, marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
}

export const Legend = ({ parts }: { parts: Part[] }) => {
  const total = parts.reduce((n, p) => n + Math.max(0, p.value), 0);
  return (
    <div className="d-flex flex-column gap-2" style={{ minWidth: 0, flex: 1 }}>
      {parts.map((p) => (
        <div key={p.key} className="d-flex align-items-center justify-content-between gap-3" style={{ fontSize: 14.5 }}>
          <span className="d-flex align-items-center gap-2"><span style={{ width: 12, height: 12, borderRadius: 4, background: p.color, flex: "none" }} />{p.label}</span>
          <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}><strong>{formatRupees(p.value)}</strong> <span style={{ color: COLOR.mute, fontSize: 12.5 }}>{total ? `${Math.round((p.value / total) * 100)}%` : "0%"}</span></span>
        </div>
      ))}
    </div>
  );
};

/** One bar split into parts. `max` makes several bars comparable: the longest outlet fills the row. */
export function StackBar({ parts, max, height = 14 }: { parts: Part[]; max: number; height?: number }) {
  const total = parts.reduce((n, p) => n + Math.max(0, p.value), 0);
  const width = max > 0 ? (total / max) * 100 : 0;
  return (
    <div style={{ height, borderRadius: 999, background: "var(--bg-surface-muted, rgba(127,127,127,0.12))", overflow: "hidden" }}>
      <div style={{ display: "flex", height: "100%", width: `${Math.max(total > 0 ? 2 : 0, width)}%`, borderRadius: 999, overflow: "hidden" }}>
        {parts.filter((p) => p.value > 0).map((p) => <div key={p.key} title={`${p.label} ${formatRupees(p.value)}`} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />)}
      </div>
    </div>
  );
}
