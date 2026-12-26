"use client";

import { useMemo, type CSSProperties } from "react";
import type { Finish, Mode } from "../../lib/theme/catalog";
import type { CustomThemeWire } from "../../lib/theme/custom";
import { deriveTheme } from "../../lib/theme/derive";

/**
 * A small picture of the app in a theme: the menu, a header, the "Today" card, buttons and a few rows.
 * It carries its own colours (set on this box only), so it never changes the page around it.
 */
export default function ThemePreview({
  themeId, accentHex, finish, mode, fontId, custom, compact = false, label,
}: {
  themeId: string;
  accentHex?: string | null;
  finish: Finish;
  mode: Mode;
  fontId?: string;
  /** The few colours of a theme the platform made. Leave out for a ready-made theme. */
  custom?: CustomThemeWire | null;
  compact?: boolean;
  label?: string;
}) {
  const { vars } = useMemo(() => deriveTheme({ id: themeId, accentHex, finish, mode, fontId, custom }), [themeId, accentHex, finish, mode, fontId, custom]);
  const box: CSSProperties = {
    ...(vars as CSSProperties),
    display: "flex",
    background: "var(--bg-app)",
    color: "var(--text-primary)",
    fontFamily: "var(--font-active)",
    border: "1px solid var(--border-color)",
    borderRadius: "var(--radius-card)",
    overflow: "hidden",
    height: compact ? 132 : 300,
    fontSize: compact ? 9 : 12,
    lineHeight: 1.3,
    pointerEvents: "none",
    userSelect: "none",
  };
  const pad = compact ? 6 : 12;
  const items = compact ? ["Home", "Orders", "Menu"] : ["Dashboard", "Counter POS", "Orders", "Menu", "Reports"];
  return (
    <div style={box} role="img" aria-label={label ?? "Preview of the theme"}>
      <div style={{ width: compact ? 46 : 130, background: "var(--sidebar-fill)", borderRight: "1px solid var(--sidebar-border)", padding: pad, display: "flex", flexDirection: "column", gap: compact ? 3 : 4, flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: compact ? 4 : 8 }}>
          <span style={{ width: compact ? 12 : 22, height: compact ? 12 : 22, borderRadius: 6, background: "var(--hero-fill)", flexShrink: 0 }} />
          {!compact && <b style={{ color: "var(--text-sidebar)", fontSize: 12 }}>Funova</b>}
        </div>
        {items.map((t, i) => (
          <div key={t} style={{ padding: compact ? "3px 4px" : "6px 8px", borderRadius: "var(--radius-btn)", background: i === 0 ? "var(--nav-active-bg)" : "transparent", boxShadow: i === 0 ? "inset 3px 0 0 var(--nav-bar)" : "none", color: i === 0 ? "var(--nav-active-text)" : "var(--text-sidebar-muted)", fontWeight: i === 0 ? 700 : 500, whiteSpace: "nowrap", overflow: "hidden" }}>
            {compact ? <span style={{ display: "block", height: 4, width: i === 0 ? "80%" : "60%", borderRadius: 3, background: "currentColor", opacity: 0.75 }} /> : t}
          </div>
        ))}
      </div>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <div style={{ background: "var(--bg-header)", borderBottom: "1px solid var(--border-color)", padding: compact ? "4px 6px" : "8px 12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <b style={{ color: "var(--header-text)" }}>{compact ? "Today" : "Good evening, Anita"}</b>
          <span style={{ width: compact ? 10 : 20, height: compact ? 10 : 20, borderRadius: 99, background: "var(--hero-fill)" }} />
        </div>
        <div style={{ padding: pad, display: "flex", flexDirection: "column", gap: compact ? 4 : 8, flex: 1 }}>
          <div style={{ background: "var(--hero-fill)", color: "var(--hero-text)", borderRadius: "var(--radius-card)", padding: compact ? "6px 8px" : "12px 14px" }}>
            <div style={{ opacity: 0.85 }}>Today&apos;s sales</div>
            <b style={{ fontSize: compact ? 13 : 22, fontFamily: "var(--font-numbers)" }}>₹48,250</b>
          </div>
          {!compact && (
            <div style={{ display: "flex", gap: 8 }}>
              {[["Open tables", "7"], ["Bills", "64"]].map(([k, v]) => (
                <div key={k} style={{ flex: 1, background: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: "var(--radius-card)", padding: "8px 10px", boxShadow: "var(--shadow-sm)" }}>
                  <div style={{ color: "var(--text-secondary)" }}>{k}</div>
                  <b style={{ fontSize: 16 }}>{v}</b>
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: compact ? 4 : 8 }}>
            <span style={{ background: "var(--btn-primary-fill)", color: "var(--btn-primary-text)", borderRadius: "var(--radius-btn)", padding: compact ? "2px 7px" : "6px 12px", fontWeight: 700 }}>New order</span>
            <span style={{ background: "var(--brand-soft)", color: "var(--brand-ink)", borderRadius: 99, padding: compact ? "1px 6px" : "3px 9px", fontWeight: 600 }}>Dine-in</span>
            {!compact && <span style={{ color: "var(--accent)", fontWeight: 600 }}>View all</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
