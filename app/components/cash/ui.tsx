"use client";

import type { CSSProperties, ReactNode } from "react";

const BASE = { green: "#12915F", red: "#D92D20", blue: "var(--accent)", teal: "#14A39B", amber: "#E39A0B", purple: "#8B63F0", grey: "var(--text-secondary)" } as const;
/** A soft tint of a colour that reads on both the light and the dark theme. */
export const tint = (c: string, pct = 15) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;
const ink = (c: string, pct = 72) => `color-mix(in srgb, ${c} ${pct}%, var(--text-primary, #14181F))`;

/** The look of every cash screen: surfaces and text come from the theme, one colour per kind of money. */
export const COLOR = { safe: "var(--accent)", counter: BASE.teal, petty: BASE.amber, way: BASE.purple, good: BASE.green, bad: BASE.red, ink: "var(--text-primary, #14181F)", mute: "var(--text-secondary, #5B6472)", line: "var(--border-color, #E2E6EC)" } as const;

export type Tone = keyof typeof BASE;
export const toneColor = (t: Tone) => BASE[t];

export const cardStyle: CSSProperties = { background: "var(--bg-surface, #fff)", border: `1px solid ${COLOR.line}`, borderRadius: 14 };
/** A quiet box inside a dialog or a card. */
export const panel: CSSProperties = { background: "transparent", border: `1px solid ${COLOR.line}`, borderRadius: 12 };
/** A box tinted with the theme colour, for notes. */
export const noteStyle: CSSProperties = { background: "var(--accent-soft, rgba(29,91,216,0.1))", border: "1px solid color-mix(in srgb, var(--accent) 28%, transparent)", borderRadius: 14 };

/** An error message box that reads on light and dark. */
export const errorStyle: CSSProperties = { background: tint(BASE.red, 12), border: `1px solid ${tint(BASE.red, 35)}`, color: ink(BASE.red, 60), borderRadius: 12, padding: "10px 14px", fontSize: 14 };

export function Card({ children, style, pad = "20px 24px", top }: { children: ReactNode; style?: CSSProperties; pad?: string; top?: string }) {
  return <div style={{ ...cardStyle, padding: pad, minWidth: 0, ...(top ? { borderTop: `4px solid ${top}` } : {}), ...style }}>{children}</div>;
}

export function Chip({ tone = "grey", children, size = "sm" }: { tone?: Tone; children: ReactNode; size?: "sm" | "md" }) {
  const c = BASE[tone];
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: size === "md" ? 13 : 12, fontWeight: 600, padding: size === "md" ? "6px 12px" : "3px 10px", borderRadius: 999, whiteSpace: "nowrap", background: tint(c, 16), color: ink(c) }}>{children}</span>;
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

/** The theme colour as a clean gradient: bright at the top left, deeper at the bottom right, never black. */
export const THEME_FILL = "linear-gradient(135deg, color-mix(in srgb, var(--accent) 88%, #fff), color-mix(in srgb, var(--accent) 62%, #000))";
/** Deep slate with a soft glow of the theme colour, so it is not a flat black. */
export const INK_FILL = "radial-gradient(circle at 90% 0%, color-mix(in srgb, var(--accent) 38%, transparent), transparent 58%), linear-gradient(135deg, #2A3650, #121A2B)";

const FILLS = {
  theme: THEME_FILL,
  amber: "linear-gradient(135deg, #F59E0B, #C2700B)",
  purple: "linear-gradient(135deg, #8B63F0, #5A34C4)",
  teal: "linear-gradient(135deg, #14A39B, #0A6B66)",
  dark: INK_FILL,
} as const;

/** A big number card. With `fill` it is a solid colour card with white text, like the main cash and petty cash cards of the old screen. */
export function Tile({ label, value, hint, top, fill, right, onClick }: { label: ReactNode; value: ReactNode; hint?: ReactNode; top?: string; fill?: keyof typeof FILLS; right?: ReactNode; onClick?: () => void }) {
  const inner = (
    <div style={{ ...cardStyle, padding: "20px 22px", height: "100%", textAlign: "left", ...(top ? { borderTop: `4px solid ${top}` } : {}), ...(fill ? { background: FILLS[fill], border: "none", color: "#fff", boxShadow: "0 6px 18px rgba(0,0,0,0.12)" } : {}) }}>
      <div className="d-flex justify-content-between align-items-center gap-2"><span style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", opacity: fill ? 0.9 : 1, color: fill ? undefined : COLOR.mute }}>{label}</span>{right}</div>
      <div style={{ margin: "8px 0 4px" }}><Num>{value}</Num></div>
      {hint && <div style={{ fontSize: 13, opacity: fill ? 0.88 : 1, color: fill ? undefined : COLOR.mute }}>{hint}</div>}
    </div>
  );
  return onClick ? <button type="button" onClick={onClick} className="border-0 bg-transparent p-0 w-100 h-100" style={{ textAlign: "left" }}>{inner}</button> : inner;
}

/** A tab or filter pill. */
export const Tab = ({ on, onClick, children, big }: { on: boolean; onClick: () => void; children: ReactNode; big?: boolean }) => (
  <button type="button" role={big ? "tab" : undefined} aria-selected={big ? on : undefined} aria-pressed={big ? undefined : on} onClick={onClick}
    style={{ display: "inline-flex", alignItems: "center", minHeight: big ? 44 : 38, padding: big ? "0 20px" : "0 16px", borderRadius: 999, fontSize: 14, fontWeight: 600, cursor: "pointer",
      border: `1px solid ${on ? "var(--accent)" : COLOR.line}`, background: on ? "var(--accent)" : "var(--bg-surface, #fff)", color: on ? "var(--accent-contrast, #fff)" : "inherit" }}>{children}</button>
);

export const Grid = ({ children, min = 220, gap = 16 }: { children: ReactNode; min?: number; gap?: number }) => (
  <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap }}>{children}</div>
);

export const th: CSSProperties = { padding: "10px 12px", fontSize: 12.5, fontWeight: 600, color: COLOR.mute, textAlign: "left", borderBottom: `1px solid ${COLOR.line}`, whiteSpace: "nowrap" };
export const td: CSSProperties = { padding: "12px", fontSize: 14, borderBottom: `1px solid ${COLOR.line}`, verticalAlign: "top" };

/** A figure with a coloured icon badge: money in, money out, net. Easy to spot at a glance, on light and dark. */
export function Figure({ icon, color, label, value, hint }: { icon: ReactNode; color: string; label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <div style={{ ...cardStyle, padding: "18px 20px 18px 24px", position: "relative", overflow: "hidden", background: `linear-gradient(135deg, ${tint(color, 14)}, transparent 65%), var(--bg-surface, #fff)`, border: `1px solid ${tint(color, 32)}`, boxShadow: "0 1px 2px rgba(15,27,45,0.05)", minWidth: 0, height: "100%" }}>
      <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 6, background: color }} />
      <div className="d-flex align-items-center gap-2">
        <span style={{ width: 34, height: 34, borderRadius: 11, background: tint(color, 24), color, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{icon}</span>
        <span style={{ fontSize: 13.5, fontWeight: 700, color: COLOR.mute }}>{label}</span>
      </div>
      <div style={{ margin: "10px 0 2px" }}><Num size={30} color={color}>{value}</Num></div>
      {hint && <div style={{ fontSize: 12.5, color: COLOR.mute }}>{hint}</div>}
    </div>
  );
}

/** A warning box (amber) that reads on light and dark. */
export const warnStyle: CSSProperties = { background: tint(BASE.amber, 14), border: `1px solid ${tint(BASE.amber, 40)}`, color: "var(--text-primary, #14181F)", borderRadius: 12, padding: "10px 14px", fontSize: 14 };
