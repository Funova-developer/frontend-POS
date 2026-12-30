"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FaSearch } from "react-icons/fa";
import { COLOR, panel } from "../cash/ui";
import type { HsnEntry, InvoicingApi } from "../../lib/api/invoicingApi";
import { ApiError } from "../../lib/apiClient";
import { GST_STATES } from "../../lib/gstStates";
import { invoiceErrorText } from "../../lib/invoiceText";
import Select from "../ui/Select";

export const errText = (e: unknown) => {
  if (!(e instanceof ApiError)) return "Could not do that. Check the internet and try again.";
  return invoiceErrorText(e.code, e.message || "Could not do that.");
};

/** Pick an Indian state or union territory (the two digit GST code is kept behind the name). */
export function StatePick({ value, onChange, id, invalid, placeholder = "Choose the state" }: { value: string; onChange: (code: string) => void; id?: string; invalid?: boolean; placeholder?: string }) {
  return (
    <Select id={id} value={value} onValueChange={onChange} searchable placeholder={placeholder} aria-invalid={invalid ? "true" : undefined}
      options={GST_STATES.map((s) => ({ value: s.code, label: `${s.name} (${s.code})` }))} />
  );
}

/** The list of HSN / SAC codes with their usual GST rate, loaded once for the page. */
export function useHsn(api: InvoicingApi) {
  const [list, setList] = useState<HsnEntry[]>([]);
  useEffect(() => {
    let live = true;
    api.hsn().then((r) => { if (live) setList(r.data); }).catch(() => { /* the codes can still be typed by hand */ });
    return () => { live = false; };
  }, [api]);
  return list;
}

export const Money = ({ paise, strong }: { paise: number; strong?: boolean }) => (
  <span className={strong ? "fw-bold" : undefined} style={{ fontVariantNumeric: "tabular-nums" }}>{paiseText(paise)}</span>
);
import { formatRupees } from "../../lib/money";
const paiseText = (p: number) => formatRupees(p);

/** A box of the form with a round icon, a title and one line saying what it is for. */
export function Panel({ icon, title, sub, right, children }: { icon: ReactNode; title: string; sub?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section style={{ ...panel, padding: 20, background: "var(--bg-surface, transparent)" }}>
      <div className="d-flex align-items-center gap-3" style={{ marginBottom: 16 }}>
        <span aria-hidden="true" className="d-inline-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 40, height: 40, borderRadius: 12, background: "var(--accent-soft)", color: "var(--accent)" }}>{icon}</span>
        <div className="flex-grow-1" style={{ minWidth: 0 }}><div style={{ fontSize: 16, fontWeight: 700 }}>{title}</div>{sub && <div style={{ fontSize: 13, color: COLOR.mute }}>{sub}</div>}</div>
        {right}
      </div>
      {children}
    </section>
  );
}

/**
 * The HSN / SAC code of an item. Type to search the list by code or by name ("card", "9504"), pick one and the usual GST rate comes with it.
 * A code that is not in the list can still be typed: it only has to have 4 to 8 digits.
 */
export function HsnPick({ value, onPick, list, id, invalid, disabled }: { value: string; onPick: (code: string, rateBp: number | null) => void; list: HsnEntry[]; id?: string; invalid?: boolean; disabled?: boolean }) {
  const box = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ left: number; top: number; width: number } | null>(null);
  const [cursor, setCursor] = useState(0);
  const q = value.trim().toLowerCase();
  const hits = useMemo(() => {
    const all = q ? list.filter((h) => h.code.startsWith(q) || h.title.toLowerCase().includes(q) || h.description.toLowerCase().includes(q)) : list;
    return all.slice(0, 40);
  }, [list, q]);
  const place = () => { const r = box.current?.getBoundingClientRect(); if (r) setAt({ left: r.left, top: r.bottom + 4, width: Math.max(r.width, 340) }); };
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(place, 0);
    const on = () => place();
    window.addEventListener("resize", on); window.addEventListener("scroll", on, true);
    return () => { clearTimeout(t); window.removeEventListener("resize", on); window.removeEventListener("scroll", on, true); };
  }, [open]);
  const choose = (h: HsnEntry) => { onPick(h.code, h.rate_bp); setOpen(false); };
  return (
    <>
      <div className="position-relative">
        <FaSearch aria-hidden="true" size={11} className="position-absolute" style={{ left: 12, top: 15, color: COLOR.mute, pointerEvents: "none" }} />
        <input ref={box} id={id} className={`fv-input ${invalid ? "is-invalid" : ""}`} style={{ paddingLeft: 32 }} role="combobox" aria-expanded={open} aria-controls={`${id ?? "hsn"}-list`} aria-autocomplete="list" inputMode="text" autoComplete="off" disabled={disabled}
          value={value} maxLength={30} placeholder="Search or type: 9504" onFocus={() => { setOpen(true); setCursor(0); }} onBlur={() => setTimeout(() => setOpen(false), 120)}
          onChange={(e) => { onPick(e.target.value.slice(0, 30), null); setOpen(true); setCursor(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(hits.length - 1, c + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
            else if (e.key === "Enter" && open && hits[cursor]) { e.preventDefault(); choose(hits[cursor]); }
            else if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); }
          }} />
      </div>
      {open && at && hits.length > 0 && typeof document !== "undefined" && createPortal(
        <ul role="listbox" className="list-unstyled mb-0" style={{ position: "fixed", left: at.left, top: at.top, width: at.width, maxHeight: 300, overflowY: "auto", zIndex: 3000, background: "var(--bg-surface, #fff)", border: `1px solid ${COLOR.line}`, borderRadius: 12, boxShadow: "0 12px 32px rgba(0,0,0,0.22)", padding: 6 }}>
          {hits.map((h, i) => (
            <li key={h.code} role="option" aria-selected={i === cursor} onMouseDown={(e) => { e.preventDefault(); choose(h); }} onMouseEnter={() => setCursor(i)}
              style={{ padding: "8px 10px", borderRadius: 8, cursor: "pointer", background: i === cursor ? "var(--accent-soft)" : "transparent" }}>
              <div className="d-flex justify-content-between gap-3"><span style={{ fontWeight: 700 }}>{h.code} <span style={{ fontWeight: 500 }}>· {h.title}</span></span><span style={{ fontSize: 12.5, color: COLOR.mute, whiteSpace: "nowrap" }}>{h.rate_bp !== null ? `${h.rate_bp / 100}%` : h.rate_note ?? ""}</span></div>
              {h.description && <div style={{ fontSize: 12.5, color: COLOR.mute }} className="text-truncate">{h.description}</div>}
            </li>
          ))}
        </ul>, document.body)}
    </>
  );
}

/** The watermark the person last chose. It is kept in this browser and used for the preview and for downloads. */
export interface WatermarkChoice { text: string; logo: boolean }
const WM_KEY = "invoice-watermark";
export function loadWatermark(): WatermarkChoice {
  try { const v = JSON.parse(window.localStorage.getItem(WM_KEY) ?? "null"); if (v && typeof v.text === "string") return { text: v.text.slice(0, 30), logo: !!v.logo }; } catch { /* nothing saved */ }
  return { text: "", logo: false };
}
export function saveWatermark(w: WatermarkChoice) { try { window.localStorage.setItem(WM_KEY, JSON.stringify(w)); } catch { /* the choice just is not remembered */ } }
