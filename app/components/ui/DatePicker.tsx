"use client";

import { CSSProperties, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FaChevronLeft, FaChevronRight, FaRegCalendarAlt, FaTimes } from "react-icons/fa";
import { addDays, addMonths, clampYmd, longDate, MONTHS, monthGrid, parseYmd, WEEKDAYS } from "../../lib/calendar";
import { layers } from "../../lib/layers";
import { todayYmd } from "../../lib/cashText";

export interface DatePickerProps {
  /** "YYYY-MM-DD", or "" when nothing is picked. */
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  /** Show a small x that empties the date. */
  clearable?: boolean;
  size?: "sm" | "md";
  id?: string;
  "aria-label"?: string;
  style?: CSSProperties;
}

const mut = "var(--text-secondary)";
const navBtn: CSSProperties = { width: 34, height: 34, borderRadius: 10, border: "1px solid var(--border-color)", background: "transparent", color: "var(--text-primary)", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer" };

/**
 * Our own calendar. Same look in every browser and in light and dark, in the theme colour.
 * Keyboard: arrows move by a day or a week, PageUp/PageDown by a month, Enter picks, Esc closes.
 */
export default function DatePicker({ value, onChange, min, max, placeholder = "Pick a date", disabled, clearable, size = "md", id, style, ...aria }: DatePickerProps) {
  const autoId = useId();
  const today = todayYmd();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"days" | "months">("days");
  const [focus, setFocus] = useState(value || today);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; z: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const token = useRef<symbol>(Symbol("date"));

  const shown = parseYmd(focus) ?? parseYmd(today)!;
  const cells = useMemo(() => monthGrid(shown.y, shown.m), [shown.y, shown.m]);
  const off = useCallback((v: string) => (!!min && v < min) || (!!max && v > max), [min, max]);

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);

  const place = useCallback(() => {
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    const width = 332;
    const flip = window.innerHeight - r.bottom < 420 && r.top > window.innerHeight - r.bottom;
    setPos({ left: Math.min(Math.max(8, r.left), Math.max(8, window.innerWidth - width - 8)), ...(flip ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }), z: 1100 + layers.size() * 10 });
  }, []);

  const openIt = () => {
    if (disabled) return;
    setFocus(clampYmd(value || today, min, max));
    setView("days");
    place();
    setOpen(true);
  };

  const pick = useCallback((v: string) => {
    if (off(v)) return;
    onChange(v);
    close();
  }, [off, onChange, close]);

  useEffect(() => {
    if (!open) return;
    const t = token.current;
    layers.push(t);
    const onKey = (e: KeyboardEvent) => {
      if (!layers.isTop(t)) return;
      const step: Record<string, () => string> = {
        ArrowLeft: () => addDays(focus, -1), ArrowRight: () => addDays(focus, 1), ArrowUp: () => addDays(focus, -7), ArrowDown: () => addDays(focus, 7),
        PageUp: () => addMonths(focus, -1), PageDown: () => addMonths(focus, 1),
      };
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
      else if (view === "days" && step[e.key]) { e.preventDefault(); setFocus(step[e.key]()); }
      else if (view === "days" && e.key === "Enter") { e.preventDefault(); pick(focus); }
      else if (e.key === "Tab") close(false);
    };
    const onPointer = (e: PointerEvent) => {
      const n = e.target as Node;
      if (popRef.current?.contains(n) || triggerRef.current?.contains(n)) return;
      close(false);
    };
    const opened = Date.now();
    const away = (e: Event) => {
      if (e.target instanceof Node && popRef.current?.contains(e.target)) return;
      if (e.type === "scroll" && Date.now() - opened < 250) return;
      close(false);
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("scroll", away, true);
    window.addEventListener("resize", away);
    return () => {
      layers.remove(t);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("scroll", away, true);
      window.removeEventListener("resize", away);
    };
  }, [open, focus, view, close, pick]);

  const label = value ? longDate(value) : "";
  const monthStart = `${shown.y}-${String(shown.m + 1).padStart(2, "0")}-01`;
  const canPrev = !min || min < monthStart;
  const canNext = !max || max >= addMonths(monthStart, 1);

  return (
    <>
      <div style={{ position: "relative", ...style }}>
        <button ref={triggerRef} id={id} type="button" role="combobox" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${autoId}-pop` : undefined} disabled={disabled}
          className={`fv-select ${size === "sm" ? "fv-select-sm" : ""}`} onClick={() => (open ? close() : openIt())} aria-label={aria["aria-label"]}
          style={clearable && value ? { paddingRight: 38 } : undefined}>
          <span className={`fv-select-value ${label ? "" : "is-placeholder"}`}>{label || placeholder}</span>
          <FaRegCalendarAlt size={13} style={{ color: open ? "var(--accent)" : mut, flex: "none" }} aria-hidden="true" />
        </button>
        {clearable && value && !disabled && (
          <button type="button" aria-label="Clear the date" onClick={() => onChange("")} style={{ position: "absolute", right: 34, top: "50%", transform: "translateY(-50%)", border: 0, background: "transparent", color: mut, padding: 4, cursor: "pointer", display: "inline-flex" }}><FaTimes size={11} /></button>
        )}
      </div>

      {open && pos && typeof document !== "undefined" && createPortal(
        <div ref={popRef} id={`${autoId}-pop`} role="dialog" aria-label="Choose a date" className="fv-select-pop" style={{ left: pos.left, top: pos.top, bottom: pos.bottom, width: 332, zIndex: pos.z, padding: 14, gap: 10 }}>
          <div className="d-flex align-items-center justify-content-between gap-2">
            <button type="button" onClick={() => setView(view === "days" ? "months" : "days")} aria-label="Choose month and year"
              style={{ border: 0, background: "transparent", color: "var(--text-primary)", fontWeight: 700, fontSize: 16, padding: "4px 8px", borderRadius: 8, cursor: "pointer" }}>
              {view === "days" ? `${MONTHS[shown.m]} ${shown.y}` : shown.y}
            </button>
            <div className="d-flex gap-1">
              <button type="button" style={{ ...navBtn, opacity: canPrev ? 1 : 0.35 }} disabled={!canPrev && view === "days"} aria-label={view === "days" ? "Previous month" : "Previous year"} onClick={() => setFocus(view === "days" ? addMonths(focus, -1) : addMonths(focus, -12))}><FaChevronLeft size={11} /></button>
              <button type="button" style={{ ...navBtn, opacity: canNext ? 1 : 0.35 }} disabled={!canNext && view === "days"} aria-label={view === "days" ? "Next month" : "Next year"} onClick={() => setFocus(view === "days" ? addMonths(focus, 1) : addMonths(focus, 12))}><FaChevronRight size={11} /></button>
            </div>
          </div>

          {view === "months" ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
              {MONTHS.map((m, i) => {
                const on = i === shown.m;
                return <button key={m} type="button" onClick={() => { setFocus(clampYmd(addMonths(`${shown.y}-01-15`, i).slice(0, 8) + "15", min, max)); setView("days"); }}
                  style={{ padding: "12px 0", borderRadius: 12, border: `1px solid ${on ? "var(--accent)" : "var(--border-color)"}`, background: on ? "var(--accent)" : "transparent", color: on ? "var(--accent-contrast, #fff)" : "var(--text-primary)", fontWeight: 600, cursor: "pointer" }}>{m.slice(0, 3)}</button>;
              })}
            </div>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", textAlign: "center", fontSize: 12, fontWeight: 600, color: mut }}>
                {WEEKDAYS.map((w) => <span key={w} style={{ padding: "4px 0" }}>{w}</span>)}
              </div>
              <div role="grid" style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 2 }}>
                {cells.map((c) => {
                  const sel = c.ymd === value, isToday = c.ymd === today, dis = off(c.ymd), foc = c.ymd === focus;
                  return (
                    <button key={c.ymd} type="button" role="gridcell" aria-selected={sel} aria-label={longDate(c.ymd)} disabled={dis} tabIndex={foc ? 0 : -1}
                      onClick={() => pick(c.ymd)} onMouseEnter={() => !dis && setFocus(c.ymd)}
                      style={{
                        height: 38, borderRadius: 10, fontSize: 14, fontWeight: sel || isToday ? 700 : 500, cursor: dis ? "not-allowed" : "pointer", fontVariantNumeric: "tabular-nums",
                        border: isToday && !sel ? "1.5px solid var(--accent)" : "1.5px solid transparent",
                        background: sel ? "var(--accent)" : foc && !dis ? "var(--accent-soft, rgba(29,91,216,0.12))" : "transparent",
                        color: sel ? "var(--accent-contrast, #fff)" : dis ? "color-mix(in srgb, var(--text-secondary) 45%, transparent)" : c.inMonth ? "var(--text-primary)" : mut,
                        opacity: !c.inMonth && !sel ? 0.55 : 1,
                      }}>{parseYmd(c.ymd)!.d}</button>
                  );
                })}
              </div>
            </>
          )}

          <div className="d-flex align-items-center justify-content-between gap-2" style={{ borderTop: "1px solid var(--border-color)", paddingTop: 10 }}>
            <div className="d-flex gap-2">
              {!off(today) && <button type="button" onClick={() => pick(today)} style={{ border: 0, background: "var(--accent-soft, transparent)", color: "var(--accent)", fontWeight: 600, fontSize: 13, padding: "6px 12px", borderRadius: 999, cursor: "pointer" }}>Today</button>}
              {!off(addDays(today, -1)) && <button type="button" onClick={() => pick(addDays(today, -1))} style={{ border: "1px solid var(--border-color)", background: "transparent", color: "var(--text-primary)", fontWeight: 600, fontSize: 13, padding: "6px 12px", borderRadius: 999, cursor: "pointer" }}>Yesterday</button>}
            </div>
            {clearable && value && <button type="button" onClick={() => { onChange(""); close(); }} style={{ border: 0, background: "transparent", color: mut, fontSize: 13, cursor: "pointer" }}>Clear</button>}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
