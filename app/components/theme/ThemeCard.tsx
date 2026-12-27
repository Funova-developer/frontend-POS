"use client";

import type { ReactNode } from "react";
import { FaCheck } from "react-icons/fa";
import type { ThemeInfo } from "../../lib/api/themeApi";
import type { Finish, Mode } from "../../lib/theme/catalog";
import { shortDay } from "../../lib/theme/text";
import ThemePreview from "./ThemePreview";

export interface CardBadge { text: string; tone: "brand" | "new" | "muted" | "warn" }

const TONES: Record<CardBadge["tone"], { bg: string; fg: string }> = {
  brand: { bg: "var(--brand-soft)", fg: "var(--brand-ink)" },
  new: { bg: "var(--btn-primary-bg)", fg: "var(--btn-primary-text)" },
  muted: { bg: "var(--bg-surface-muted)", fg: "var(--text-secondary)" },
  warn: { bg: "var(--fv-amber-soft)", fg: "var(--fv-amber)" },
};

/** One theme as a picture with its name, a line about who it suits and a few small badges. Used on both theme pages. */
export default function ThemeCard({
  theme, finish, mode, fontId, selected = false, dimmed = false, badges = [], onClick, footer, accentHex,
}: {
  theme: Pick<ThemeInfo, "id" | "name" | "good_for" | "def" | "custom" | "ends_on" | "is_new">;
  finish: Finish;
  mode: Mode;
  fontId?: string;
  selected?: boolean;
  dimmed?: boolean;
  badges?: CardBadge[];
  accentHex?: string | null;
  onClick?: () => void;
  footer?: ReactNode;
}) {
  const body = (
    <>
      <div style={{ position: "relative" }}>
        <ThemePreview themeId={theme.id} custom={theme.def} accentHex={accentHex} finish={finish} mode={mode} fontId={fontId} compact label={`${theme.name} theme`} />
        {selected && (
          <span aria-hidden style={{ position: "absolute", top: 8, right: 8, width: 24, height: 24, borderRadius: 99, background: "var(--btn-primary-bg)", color: "var(--btn-primary-text)", display: "grid", placeItems: "center", boxShadow: "var(--shadow-sm)" }}>
            <FaCheck size={11} />
          </span>
        )}
      </div>
      <div className="d-flex flex-wrap align-items-center gap-1 mt-2 px-1">
        <span className="fw-bold me-1">{theme.name}</span>
        {theme.is_new && <Badge b={{ text: "New", tone: "new" }} />}
        {theme.ends_on && <Badge b={{ text: `Until ${shortDay(theme.ends_on)}`, tone: "warn" }} />}
        {badges.map((b) => <Badge key={b.text} b={b} />)}
      </div>
      <div className="px-1" style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>{theme.good_for || (theme.custom ? "Made by Funova" : "")}</div>
    </>
  );
  const frame = { borderRadius: "var(--radius-card)", border: `2px solid ${selected ? "var(--accent)" : "var(--border-color)"}`, background: "var(--bg-surface)", color: "var(--text-primary)", opacity: dimmed ? 0.62 : 1 } as const;
  return (
    <div className="h-100 d-flex flex-column p-2 theme-transition" style={frame}>
      {onClick ? (
        <button type="button" onClick={onClick} aria-pressed={selected} className="text-start p-0 border-0 bg-transparent w-100" style={{ color: "inherit" }}>{body}</button>
      ) : body}
      {footer && <div className="mt-auto pt-2 px-1">{footer}</div>}
    </div>
  );
}

function Badge({ b }: { b: CardBadge }) {
  const t = TONES[b.tone];
  return <span className="fw-semibold" style={{ background: t.bg, color: t.fg, borderRadius: 99, padding: "1px 8px", fontSize: "0.68rem", whiteSpace: "nowrap" }}>{b.text}</span>;
}
