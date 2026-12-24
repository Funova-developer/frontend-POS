"use client";

import { ReactNode } from "react";

/** A labelled on/off switch. The label text says what "on" means, so colour is never the only signal. */
export default function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  return (
    <label className="d-flex align-items-start gap-2" style={{ cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.6 : 1 }}>
      <span className="fv-switch mt-1">
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="fv-switch-track" aria-hidden />
      </span>
      <span>
        <span className="fw-semibold" style={{ fontSize: "0.88rem" }}>{label}</span>
        {hint && <span className="d-block fv-hint">{hint}</span>}
      </span>
    </label>
  );
}
