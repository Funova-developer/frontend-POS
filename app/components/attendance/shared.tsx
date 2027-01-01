"use client";

import { FaChevronLeft, FaChevronRight } from "react-icons/fa";
import type { DayStatus, DayState } from "../../lib/api/attendanceApi";
import { ApiError } from "../../lib/apiClient";
import { addDays, attendanceErrorText, initials, longDay, STATE_TEXT, STATUS_TEXT, type Tone } from "../../lib/attendanceText";
import StatusChip from "../ui/StatusChip";

export { saveBlob } from "../expenses/shared";
export { newKey } from "../../lib/cashText";

export const errText = (e: unknown): string => (e instanceof ApiError ? attendanceErrorText(e.code, e.message, e.details) : "Could not do that. Check the internet and try again.");

/** The colours of a tone, as a soft background and a readable text colour (both work in dark mode through the variables). */
const soft = (c: string) => `color-mix(in srgb, ${c} 17%, var(--bg-surface))`;
const ink = (c: string) => `color-mix(in srgb, ${c} 62%, var(--text-primary))`;
export const TONE: Record<Tone, { bg: string; fg: string; edge: string }> = {
  success: { bg: soft("var(--fv-green-500)"), fg: ink("var(--fv-green-500)"), edge: "var(--fv-green-500)" },
  warning: { bg: soft("var(--fv-amber)"), fg: ink("var(--fv-amber)"), edge: "var(--fv-amber)" },
  danger: { bg: soft("var(--fv-red)"), fg: ink("var(--fv-red)"), edge: "var(--fv-red)" },
  info: { bg: soft("var(--fv-blue)"), fg: ink("var(--fv-blue)"), edge: "var(--fv-blue)" },
  neutral: { bg: "var(--bg-surface-muted)", fg: "var(--text-secondary)", edge: "var(--border-color)" },
};

/** The status of a day as a small label. When nothing is written and nobody came, it says so instead of a bare "Absent". */
export function StatusPill({ status, unmarked, state, text }: { status: DayStatus | null; unmarked?: boolean; state?: DayState; text?: string }) {
  if (status) {
    const t = STATUS_TEXT[status];
    return <StatusChip tone={t.tone}>{unmarked && status === "absent" ? "Absent (nobody came)" : text ?? t.title}</StatusChip>;
  }
  const s = state ? STATE_TEXT[state] : { title: text ?? "Not marked", tone: "neutral" as Tone };
  return <StatusChip tone={s.tone}>{text ?? s.title}</StatusChip>;
}

/** A round badge with the two letters of a name. */
export function Badge({ name, size = 36, tone = "neutral" }: { name: string; size?: number; tone?: Tone }) {
  const t = TONE[tone === "neutral" ? "success" : tone];
  return (
    <span aria-hidden="true" className="d-inline-flex align-items-center justify-content-center rounded-circle fw-bold flex-shrink-0"
      style={{ width: size, height: size, background: t.bg, color: t.fg, fontSize: size * 0.36 }}>{initials(name)}</span>
  );
}

/** One person: badge, name, and a small line under it. */
export function PersonCell({ name, code, line, tone, dim }: { name: string; code?: string; line?: string; tone?: Tone; dim?: boolean }) {
  return (
    <div className="d-flex align-items-center gap-2" style={{ opacity: dim ? 0.6 : 1, minWidth: 0 }}>
      <Badge name={name} tone={tone} />
      <div style={{ minWidth: 0 }}>
        <div className="fw-semibold text-truncate">{name}{code && <span className="text-secondary fw-normal" style={{ fontSize: "0.78rem" }}> · {code}</span>}</div>
        {line && <div className="text-secondary text-truncate" style={{ fontSize: "0.78rem" }}>{line}</div>}
      </div>
    </div>
  );
}

/** "◀ Friday, 25 December 2026 ▶" with Today. The next arrow stops at today: nothing is written for a day that has not come. */
export function DayNav({ date, today, onChange }: { date: string; today: string; onChange: (d: string) => void }) {
  return (
    <div className="d-flex flex-wrap align-items-center gap-2">
      <button type="button" className="pos-pill" aria-label="Previous day" onClick={() => onChange(addDays(date, -1))}><FaChevronLeft size={11} /></button>
      <input type="date" className="fv-input" aria-label="Day" value={date} max={today} onChange={(e) => e.target.value && onChange(e.target.value)} style={{ width: 160 }} />
      <button type="button" className="pos-pill" aria-label="Next day" disabled={date >= today} onClick={() => onChange(addDays(date, 1))}><FaChevronRight size={11} /></button>
      {date !== today && <button type="button" className="pos-pill" onClick={() => onChange(today)}>Today</button>}
      <span className="text-secondary d-none d-md-inline" style={{ fontSize: "0.85rem" }}>{longDay(date)}</span>
    </div>
  );
}

/** A small square for a day in the register and the legend. */
export function Swatch({ status, size = 22 }: { status: DayStatus; size?: number }) {
  const t = TONE[STATUS_TEXT[status].tone];
  return (
    <span className="d-inline-flex align-items-center justify-content-center rounded-2 fw-bold flex-shrink-0" style={{ width: size, height: size, background: t.bg, color: t.fg, fontSize: size * 0.42, border: `1px solid color-mix(in srgb, ${t.edge} 35%, transparent)` }}>
      {STATUS_TEXT[status].short}
    </span>
  );
}

export const Note = ({ children, tone = "neutral" }: { children: React.ReactNode; tone?: Tone }) => {
  const t = TONE[tone];
  return <div className="rounded-3 px-3 py-2" style={{ background: t.bg, color: t.fg, fontSize: "0.85rem", borderLeft: `3px solid ${t.edge}` }}>{children}</div>;
};

/** A switch with a title and a help line, used on the setup screen. */
export function Toggle({ checked, onChange, title, help, disabled }: { checked: boolean; onChange: (v: boolean) => void; title: string; help?: string; disabled?: boolean }) {
  return (
    <label className="d-flex align-items-start gap-3 py-2" style={{ cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.55 : 1 }}>
      <span className="form-check form-switch m-0 pt-1"><input className="form-check-input" type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} style={{ width: "2.4em", height: "1.25em" }} /></span>
      <span><span className="fw-semibold d-block">{title}</span>{help && <span className="text-secondary d-block" style={{ fontSize: "0.82rem" }}>{help}</span>}</span>
    </label>
  );
}
