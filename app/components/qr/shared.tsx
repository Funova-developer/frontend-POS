"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";

/** A labelled on/off switch with a one line help text. */
export function Toggle({ label, help, checked, onChange, disabled }: { label: string; help?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="qc-row" style={{ cursor: disabled ? "not-allowed" : "pointer" }} onClick={() => { if (!disabled) onChange(!checked); }}>
      <span><b>{label}</b>{help ? <small>{help}</small> : null}</span>
      <button type="button" role="switch" className="qc-switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={(e) => { e.stopPropagation(); onChange(!checked); }} />
    </div>
  );
}

/** A card that groups related rules. */
export function Section({ title, subtitle, children, aside }: { title: string; subtitle?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="qc-card">
      <div className="qc-card-head">
        <div>
          <h2>{title}</h2>
          {subtitle ? <p className="sub">{subtitle}</p> : null}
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
    <div role="radiogroup" aria-label={label} className="qc-choice">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} disabled={o.disabled} className="qc-opt" onClick={() => onChange(o.value)}>
          <b>{o.label}</b>{o.help ? <small>{o.help}</small> : null}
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
