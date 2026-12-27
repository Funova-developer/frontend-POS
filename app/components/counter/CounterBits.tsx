"use client";

import { ReactNode, useEffect } from "react";
import { FaTimes } from "react-icons/fa";

export const METHOD_COLOR: Record<string, string> = { cash: "var(--cash)", upi: "var(--upi)", card: "var(--card)", split: "var(--split)" };
export const DIET_COLOR: Record<string, string> = { veg: "#2e9d57", non_veg: "#c0392b", egg: "#d4a017", vegan: "#1f8a70" };
const CAT_COLORS = ["#1d5bd8", "#c2410c", "#0f766e", "#7c3aed", "#be185d", "#4d7c0f", "#b45309", "#0369a1"];
export const catColor = (i: number) => CAT_COLORS[i % CAT_COLORS.length];

export function DietDot({ diet }: { diet: string | null }) {
  if (!diet || !DIET_COLOR[diet]) return null;
  return <span className="cp-diet" style={{ borderColor: DIET_COLOR[diet] }} aria-label={diet.replace("_", "-")} role="img"><i style={{ background: DIET_COLOR[diet] }} /></span>;
}

/** A sheet over the counter. Escape closes it. */
export function Sheet({ title, onClose, children, footer, size }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: "wide" | "narrow" }) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, [onClose]);
  return (
    <div className="cp-ov" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`cp-sheet ${size ?? ""}`}>
        <div className="cp-sheet-h"><h3>{title}</h3><button className="cp-x" onClick={onClose} aria-label="Close"><FaTimes /></button></div>
        <div className="cp-sheet-b">{children}</div>
        {footer && <div className="cp-sheet-f">{footer}</div>}
      </div>
    </div>
  );
}
