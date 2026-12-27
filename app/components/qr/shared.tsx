"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";

/** A labelled on/off switch with a one line help text. */
export function Toggle({ label, help, checked, onChange, disabled }: { label: string; help?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="d-flex align-items-start justify-content-between gap-3 py-2" style={{ cursor: disabled ? "not-allowed" : "pointer" }}>
      <span>
        <span className="d-block fw-semibold" style={{ fontSize: "0.9rem" }}>{label}</span>
        {help ? <span className="d-block text-secondary" style={{ fontSize: "0.8rem" }}>{help}</span> : null}
      </span>
      <span className="form-check form-switch m-0 flex-shrink-0">
        <input className="form-check-input" type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      </span>
    </label>
  );
}

/** A card that groups related rules. */
export function Section({ title, subtitle, children, aside }: { title: string; subtitle?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="pos-surface p-3 p-md-4 mb-3">
      <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
        <div>
          <h2 className="h6 fw-bold mb-1">{title}</h2>
          {subtitle ? <p className="text-secondary mb-0" style={{ fontSize: "0.82rem" }}>{subtitle}</p> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A row of choices where exactly one is picked (looks like big buttons, works with the keyboard). */
export function Choice<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; label: string; help?: string; disabled?: boolean }>; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="d-flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} disabled={o.disabled}
          className={`text-start rounded-3 border px-3 py-2 ${value === o.value ? "border-primary" : ""}`}
          style={{ background: value === o.value ? "var(--accent-soft)" : "var(--bg-surface)", minWidth: 150, flex: "1 1 150px", opacity: o.disabled ? 0.5 : 1 }}
          onClick={() => onChange(o.value)}>
          <span className="d-block fw-semibold" style={{ fontSize: "0.86rem" }}>{o.label}</span>
          {o.help ? <span className="d-block text-secondary" style={{ fontSize: "0.76rem" }}>{o.help}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** One small question with an optional or required text answer (reject reason, bank reference, refund note). */
export function AskModal({ open, title, description, label, placeholder, required, suggestions, confirmLabel, danger, busy, error, onCancel, onConfirm }: {
  open: boolean; title: string; description?: string; label: string; placeholder?: string; required?: boolean; suggestions?: string[];
  confirmLabel: string; danger?: boolean; busy?: boolean; error?: string | null; onCancel: () => void; onConfirm: (text: string) => void;
}) {
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  const was = useRef(false);
  useEffect(() => { if (open && !was.current) { const t = setTimeout(() => { setText(""); setTouched(false); }, 0); was.current = true; return () => clearTimeout(t); } if (!open) was.current = false; }, [open]);
  const bad = required && text.trim().length < 2;
  return (
    <Modal open={open} onClose={onCancel} title={title} description={description} size="sm" dismissible={!busy}
      footer={<><Button variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button><Button variant={danger ? "danger" : "primary"} loading={busy} onClick={() => { setTouched(true); if (!bad) onConfirm(text.trim()); }}>{confirmLabel}</Button></>}>
      <FormField label={label} required={required} optional={!required} error={touched && bad ? "Type a few words." : error ?? null}>
        {(p) => <input className="fv-input" {...p} value={text} maxLength={200} placeholder={placeholder} onChange={(e) => setText(e.target.value)} />}
      </FormField>
      {suggestions?.length ? (
        <div className="d-flex flex-wrap gap-2 mt-2">
          {suggestions.map((s) => <button key={s} type="button" className="pos-pill" style={{ minHeight: 30, fontSize: "0.76rem" }} onClick={() => setText(s)}>{s}</button>)}
        </div>
      ) : null}
    </Modal>
  );
}

/** Runs `load` now and every `every` ms while the tab is visible, so a captain sees new orders without refreshing. */
export function usePolling(load: () => void | Promise<void>, every = 15000) {
  const ref = useRef(load);
  useEffect(() => { ref.current = load; });
  useEffect(() => {
    const first = setTimeout(() => void ref.current(), 0);
    const timer = setInterval(() => { if (document.visibilityState === "visible") void ref.current(); }, every);
    const onShow = () => { if (document.visibilityState === "visible") void ref.current(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { clearTimeout(first); clearInterval(timer); document.removeEventListener("visibilitychange", onShow); };
  }, [every]);
}
