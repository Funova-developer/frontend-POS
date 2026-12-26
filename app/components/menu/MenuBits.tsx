"use client";

import type { Diet } from "../../lib/api/menuApi";

const DIET: Record<string, { label: string; color: string }> = {
  veg: { label: "Veg", color: "#2e9d57" }, non_veg: { label: "Non-veg", color: "#c0392b" }, egg: { label: "Egg", color: "#d4a017" }, vegan: { label: "Vegan", color: "#1f8a70" },
};

export function DietMark({ diet }: { diet: Diet | string | null }) {
  const d = diet ? DIET[diet] : null;
  if (!d) return null;
  return <span title={d.label} role="img" aria-label={d.label} className="mn-diet" style={{ borderColor: d.color }}><i style={{ background: d.color }} /></span>;
}

/** On / off switch. `label` is read out; the visible words sit next to it. */
export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} className={`mn-switch ${on ? "on" : ""}`} onClick={() => onChange(!on)}><i /></button>
  );
}
