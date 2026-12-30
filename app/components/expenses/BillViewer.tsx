"use client";

/* The pictures are bills held in memory as blob links, which next/image cannot optimise. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FaChevronLeft, FaChevronRight, FaDownload, FaFilePdf, FaTimes } from "react-icons/fa";
import type { BillFile, ExpenseApi } from "../../lib/api/expenseApi";
import { isPdf, sizeText } from "../../lib/expenseText";
import { layers } from "../../lib/layers";
import { COLOR, tint } from "../cash/ui";
import { errText, saveBlob } from "./shared";

/** Loads a bill file with the person's sign-in and gives a link the browser can show. The link is thrown away when the screen closes. */
function useBill(api: ExpenseApi, file: BillFile | null) {
  const [state, setState] = useState<{ id: string; url: string | null; blob: Blob | null; filename: string; error: string | null } | null>(null);
  useEffect(() => {
    if (!file) return;
    let live = true; let made: string | null = null;
    api.openFile(file.url).then(({ blob, filename }) => {
      if (!live) return;
      made = URL.createObjectURL(blob);
      setState({ id: file.id, url: made, blob, filename, error: null });
    }).catch((e) => { if (live) setState({ id: file.id, url: null, blob: null, filename: "bill", error: errText(e) }); });
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [api, file]);
  return file && state?.id === file.id ? state : null;
}

/** A small picture (or a PDF tile) of one bill file. Opens bigger on a click. */
export function BillThumb({ api, file, index, onOpen }: { api: ExpenseApi; file: BillFile; index: number; onOpen: () => void }) {
  const pdf = isPdf(file.content_type);
  const bill = useBill(api, pdf ? null : file);
  return (
    <button type="button" onClick={onOpen} className="p-0 overflow-hidden position-relative border-0 d-block" style={{ width: 132, height: 132, borderRadius: 14, border: `1px solid ${COLOR.line}`, background: tint(COLOR.ink, 6), boxShadow: "inset 0 0 0 1px var(--border-color)" }} aria-label={`Open bill ${index + 1}, ${pdf ? "PDF" : "photo"}, ${sizeText(file.size_bytes)}`}>
      {pdf ? <span className="h-100 d-flex flex-column align-items-center justify-content-center" style={{ fontSize: 13, color: COLOR.mute, gap: 4 }}><FaFilePdf size={34} color="#b42318" aria-hidden="true" />PDF</span>
        : bill?.url ? <img src={bill.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        : <span className="h-100 d-flex align-items-center justify-content-center" style={{ fontSize: 12, color: COLOR.mute }}>{bill?.error ? "Could not load" : "Loading..."}</span>}
      <span className="position-absolute bottom-0 start-0 end-0 d-flex align-items-center justify-content-between text-white" style={{ fontSize: 11.5, padding: "14px 10px 6px", background: "linear-gradient(transparent, rgba(0,0,0,0.65))" }}><span>Bill {index + 1}</span><span style={{ opacity: 0.85 }}>{sizeText(file.size_bytes)}</span></span>
    </button>
  );
}

const roundBtn: React.CSSProperties = { width: 44, height: 44, borderRadius: 999, border: "1px solid rgba(255,255,255,0.22)", background: "rgba(255,255,255,0.10)", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer" };

/**
 * One bill, looked at on its own: the picture fills the screen on a dark background, with the arrows to the other bills and a button to save it.
 * Esc or a click outside the picture closes it. A PDF shows inside the same frame.
 */
export default function BillViewer({ api, file, index, count, onClose, onStep }: { api: ExpenseApi; file: BillFile | null; index: number; count: number; onClose: () => void; onStep: (delta: -1 | 1) => void }) {
  const bill = useBill(api, file);
  const pdf = !!file && isPdf(file.content_type);
  const open = !!file;
  const [mounted, setMounted] = useState(false);
  const keys = useRef({ onClose, onStep, index, count });
  useEffect(() => { keys.current = { onClose, onStep, index, count }; });
  useEffect(() => { const t = setTimeout(() => setMounted(true), 0); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (!open) return;
    const token = Symbol("bill-viewer"); layers.push(token);
    const keydown = (e: KeyboardEvent) => {
      if (!layers.isTop(token)) return;
      const k = keys.current;
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); k.onClose(); }
      else if (e.key === "ArrowLeft" && k.index > 0) k.onStep(-1);
      else if (e.key === "ArrowRight" && k.index < k.count - 1) k.onStep(1);
    };
    window.addEventListener("keydown", keydown, true);
    return () => { window.removeEventListener("keydown", keydown, true); layers.remove(token); };
  }, [open]);
  if (!mounted || !file) return null;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Bill ${index + 1} of ${count}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{ position: "fixed", inset: 0, zIndex: 4000, background: "rgba(8,10,14,0.88)", display: "flex", flexDirection: "column", color: "#fff" }}>
      <div className="d-flex align-items-center gap-3" style={{ padding: "14px 20px" }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div style={{ minWidth: 0 }}><div style={{ fontWeight: 700, fontSize: 16 }}>Bill {index + 1}{count > 1 ? ` of ${count}` : ""}</div><div style={{ fontSize: 13, opacity: 0.7 }}>{pdf ? "PDF" : "Photo"} · {sizeText(file.size_bytes)}</div></div>
        <div className="ms-auto d-flex gap-2">
          <button type="button" style={{ ...roundBtn, width: "auto", padding: "0 18px", gap: 8, fontWeight: 600, fontSize: 14, opacity: bill?.blob ? 1 : 0.5 }} disabled={!bill?.blob} onClick={() => bill?.blob && saveBlob(bill.blob, bill.filename)}><FaDownload size={13} />Save</button>
          <button type="button" style={roundBtn} onClick={onClose} aria-label="Close"><FaTimes /></button>
        </div>
      </div>
      <div className="flex-grow-1 d-flex align-items-center justify-content-center position-relative" style={{ minHeight: 0, padding: "0 70px 24px" }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        {count > 1 && <button type="button" aria-label="Previous bill" disabled={index === 0} onClick={() => onStep(-1)} style={{ ...roundBtn, position: "absolute", left: 14, opacity: index === 0 ? 0.3 : 1 }}><FaChevronLeft /></button>}
        {bill?.error ? <div style={{ maxWidth: 420, textAlign: "center" }}>{bill.error}</div> : !bill?.url ? <div style={{ opacity: 0.8 }}>Opening the bill...</div>
          : pdf ? <iframe title={`Bill ${index + 1}`} src={bill.url} style={{ width: "min(960px, 100%)", height: "100%", border: 0, borderRadius: 12, background: "#fff" }} />
          : <img src={bill.url} alt={`Bill ${index + 1}`} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", borderRadius: 10, boxShadow: "0 20px 60px rgba(0,0,0,0.5)" }} />}
        {count > 1 && <button type="button" aria-label="Next bill" disabled={index >= count - 1} onClick={() => onStep(1)} style={{ ...roundBtn, position: "absolute", right: 14, opacity: index >= count - 1 ? 0.3 : 1 }}><FaChevronRight /></button>}
      </div>
    </div>, document.body);
}
