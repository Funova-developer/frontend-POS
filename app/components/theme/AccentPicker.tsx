"use client";

import { useState } from "react";
import { FaCheck } from "react-icons/fa";
import { isHex } from "../../lib/theme/color";

const PRESETS = ["#1D5BD8", "#4338CA", "#5B45C9", "#BE185D", "#8E1B3A", "#D92D3B", "#C2410C", "#B45309", "#0F766E", "#0E7490", "#2F6B4F", "#475569"];

/** Pick the theme's own colour, one of a few ready colours, or type any #RRGGBB. White text is kept readable automatically. */
export default function AccentPicker({
  value, onChange, themeColour, adjusted,
}: {
  value: string | null;
  onChange: (hex: string | null) => void;
  themeColour: string;
  adjusted: boolean;
}) {
  const [text, setText] = useState(value ?? "");
  const [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); setText(value ?? ""); }
  const same = (a: string | null, b: string) => (a ?? "").toUpperCase() === b.toUpperCase();
  const typed = text.trim().startsWith("#") ? text.trim() : `#${text.trim()}`;
  const bad = text.trim() !== "" && !isHex(typed);
  return (
    <div>
      <div className="d-flex flex-wrap gap-2 align-items-center">
        <button type="button" onClick={() => onChange(null)} aria-pressed={value === null} className="d-inline-flex align-items-center gap-2 px-3 py-2 rounded-pill fw-semibold" style={{ border: `2px solid ${value === null ? "var(--accent)" : "var(--border-color)"}`, background: "var(--bg-surface)", color: "var(--text-primary)", fontSize: "0.8rem" }}>
          <span style={{ width: 16, height: 16, borderRadius: 99, background: themeColour }} />
          Theme colour
        </button>
        {PRESETS.map((c) => (
          <button key={c} type="button" aria-label={`Use colour ${c}`} aria-pressed={same(value, c)} onClick={() => onChange(c)} style={{ width: 32, height: 32, borderRadius: 99, background: c, border: same(value, c) ? "3px solid var(--text-primary)" : "2px solid var(--bg-surface)", boxShadow: "0 0 0 1px var(--border-color)", display: "grid", placeItems: "center", color: "#fff" }}>
            {same(value, c) && <FaCheck size={11} />}
          </button>
        ))}
        <label className="d-inline-flex align-items-center gap-2 ms-1" style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
          <input type="color" aria-label="Pick any colour" value={isHex(value) ? value : themeColour} onChange={(e) => onChange(e.target.value.toUpperCase())} style={{ width: 36, height: 32, padding: 0, border: "1px solid var(--border-color)", borderRadius: 8, background: "none" }} />
          <input
            className="form-control form-control-sm"
            style={{ width: 104 }}
            placeholder="#1D5BD8"
            aria-label="Colour code"
            aria-invalid={bad}
            value={text}
            maxLength={7}
            onChange={(e) => { setText(e.target.value); const t = e.target.value.trim().startsWith("#") ? e.target.value.trim() : `#${e.target.value.trim()}`; if (isHex(t)) onChange(t.toUpperCase()); }}
          />
        </label>
      </div>
      {bad && <div className="mt-2" style={{ fontSize: "0.76rem", color: "var(--fv-red)" }}>Use a colour code like #1D5BD8 (a # and 6 letters or numbers).</div>}
      {adjusted && !bad && <div className="mt-2" style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>This colour was made a little darker so the white text on buttons stays easy to read.</div>}
    </div>
  );
}
