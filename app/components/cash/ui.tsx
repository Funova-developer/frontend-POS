"use client";

import type { CSSProperties, ReactNode } from "react";

/** The look of every cash screen: white cards with a thin border, big clear numbers, one colour per kind of money. */
export const COLOR = { safe: "#1D5BD8", counter: "#0B7A75", petty: "#C27A00", way: "#7A4FE0", good: "#0B6B43", bad: "#B42318", ink: "#14181F", mute: "#5B6472", line: "var(--border-color, #E2E6EC)" } as const;

export const TONES = {
  green: { bg: "#E3F5EC", fg: "#0B6B43" }, red: { bg: "#FDE8E6", fg: "#9B1C12" }, blue: { bg: "#E8EFFD", fg: "#174AB0" }, teal: { bg: "#DDF3F1", fg: "#0A5E5A" },
  amber: { bg: "#FFF1D6", fg: "#8A4B00" }, purple: { bg: "#EDE6FB", fg: "#4B2BA8" }, grey: { bg: "#EEF1F5", fg: "#3A4350" },
} as const;
export type Tone = keyof typeof TONES;

export const cardStyle: CSSProperties = { background: "var(--bg-surface, #fff)", border: `1px solid ${COLOR.line}`, borderRadius: 14 };

export function Card({ children, style, pad = "20px 24px", top }: { children: ReactNode; style?: CSSProperties; pad?: string; top?: string }) {
  return <div style={{ ...cardStyle, padding: pad, minWidth: 0, ...(top ? { borderTop: `4px solid ${top}` } : {}), ...style }}>{children}</div>;
}

export function Chip({ tone = "grey", children, size = "sm" }: { tone?: Tone; children: ReactNode; size?: "sm" | "md" }) {
  const t = TONES[tone];
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: size === "md" ? 13 : 12, fontWeight: 600, padding: size === "md" ? "6px 12px" : "3px 10px", borderRadius: 999, whiteSpace: "nowrap", background: t.bg, color: t.fg }}>{children}</span>;
}

export const H = ({ children, right, sub }: { children: ReactNode; right?: ReactNode; sub?: ReactNode }) => (
  <div style={{ marginBottom: 6 }}>
    <div className="d-flex justify-content-between align-items-baseline gap-2"><div style={{ fontSize: 17, fontWeight: 700 }}>{children}</div>{right}</div>
    {sub && <div style={{ fontSize: 13, color: COLOR.mute, marginTop: 2 }}>{sub}</div>}
  </div>
);

/** A label on the left, an amount on the right, with a thin line above. */
export const Line = ({ children, right, first, muted }: { children: ReactNode; right: ReactNode; first?: boolean; muted?: boolean }) => (
  <div className="d-flex justify-content-between align-items-center gap-3" style={{ padding: "11px 0", borderTop: first ? undefined : `1px solid ${COLOR.line}`, fontSize: 14, opacity: muted ? 0.65 : 1 }}>
    <span>{children}</span><span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{right}</span>
  </div>
);

export const Num = ({ children, size = 32, color }: { children: ReactNode; size?: number; color?: string }) => (
  <span style={{ fontSize: size, fontWeight: 700, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", color, lineHeight: 1.1 }}>{children}</span>
);

/** A big number card with a coloured top edge. */
export function Tile({ label, value, hint, top, dark, right, onClick }: { label: ReactNode; value: ReactNode; hint?: ReactNode; top?: string; dark?: boolean; right?: ReactNode; onClick?: () => void }) {
  const inner = (
    <div style={{ ...cardStyle, padding: 20, height: "100%", textAlign: "left", ...(top ? { borderTop: `4px solid ${top}` } : {}), ...(dark ? { background: "#14181F", borderColor: "#14181F", color: "#fff" } : {}) }}>
      <div className="d-flex justify-content-between align-items-center gap-2"><span style={{ fontSize: 14, fontWeight: 600, color: dark ? "#C9D1DC" : COLOR.mute }}>{label}</span>{right}</div>
      <div style={{ margin: "6px 0 4px" }}><Num>{value}</Num></div>
      {hint && <div style={{ fontSize: 13, color: dark ? "#C9D1DC" : COLOR.mute }}>{hint}</div>}
    </div>
  );
  return onClick ? <button type="button" onClick={onClick} className="border-0 bg-transparent p-0 w-100 h-100" style={{ textAlign: "left" }}>{inner}</button> : inner;
}

/** A tab or filter pill. */
export const Tab = ({ on, onClick, children, big }: { on: boolean; onClick: () => void; children: ReactNode; big?: boolean }) => (
  <button type="button" role={big ? "tab" : undefined} aria-selected={big ? on : undefined} aria-pressed={big ? undefined : on} onClick={onClick}
    style={{ display: "inline-flex", alignItems: "center", minHeight: big ? 44 : 38, padding: big ? "0 20px" : "0 16px", borderRadius: 999, fontSize: 14, fontWeight: 600, cursor: "pointer",
      border: `1px solid ${on ? COLOR.ink : COLOR.line}`, background: on ? COLOR.ink : "var(--bg-surface, #fff)", color: on ? "#fff" : "inherit" }}>{children}</button>
);

export const Grid = ({ children, min = 220, gap = 16 }: { children: ReactNode; min?: number; gap?: number }) => (
  <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap }}>{children}</div>
);

export const th: CSSProperties = { padding: "10px 12px", fontSize: 12.5, fontWeight: 600, color: COLOR.mute, textAlign: "left", borderBottom: `1px solid ${COLOR.line}`, whiteSpace: "nowrap" };
export const td: CSSProperties = { padding: "12px", fontSize: 14, borderBottom: `1px solid ${COLOR.line}`, verticalAlign: "top" };
