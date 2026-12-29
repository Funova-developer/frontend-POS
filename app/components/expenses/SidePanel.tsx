"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FaTimes } from "react-icons/fa";
import { layers } from "../../lib/layers";
import { useBodyScrollLock } from "../../lib/useBodyScrollLock";
import { COLOR } from "../cash/ui";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** A sheet that slides in from the right: the page stays visible behind it, so one expense can be looked at without losing the list. */
export default function SidePanel({ open, onClose, title, subtitle, badge, footer, children, width = 600 }: {
  open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; badge?: ReactNode; footer?: ReactNode; children: ReactNode; width?: number;
}) {
  const titleId = useId();
  const token = useRef<symbol>(Symbol("side-panel"));
  const box = useRef<HTMLDivElement>(null);
  const [layer, setLayer] = useState(0);
  const [shown, setShown] = useState(false);
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const t = token.current;
    layers.push(t);
    const a = setTimeout(() => { setLayer(layers.indexOf(t)); setShown(true); }, 10);
    const opener = document.activeElement as HTMLElement | null;
    const f = setTimeout(() => box.current?.focus(), 40);
    const key = (e: KeyboardEvent) => {
      if (!layers.isTop(t)) return;
      if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
      if (e.key !== "Tab" || !box.current) return;
      const items = Array.from(box.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => x.offsetParent !== null);
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0]; const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !box.current.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !box.current.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", key, true);
    return () => { clearTimeout(a); clearTimeout(f); document.removeEventListener("keydown", key, true); layers.remove(t); setShown(false); if (opener && document.contains(opener)) opener.focus(); };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{ position: "fixed", inset: 0, zIndex: 1080 + layer * 10, background: shown ? "rgba(10,14,22,0.42)" : "rgba(10,14,22,0)", transition: "background 200ms ease", display: "flex", justifyContent: "flex-end" }}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        style={{ width: `min(${width}px, 100vw)`, height: "100%", display: "flex", flexDirection: "column", background: "var(--bg-app, var(--bg-surface, #fff))", borderLeft: `1px solid ${COLOR.line}`,
          boxShadow: "-18px 0 48px rgba(0,0,0,0.22)", transform: shown ? "translateX(0)" : "translateX(36px)", opacity: shown ? 1 : 0, transition: "transform 220ms cubic-bezier(.2,.8,.2,1), opacity 180ms ease", outline: "none" }}>
        <div className="d-flex align-items-start gap-3" style={{ padding: "18px 22px", background: "var(--bg-surface, #fff)", borderBottom: `1px solid ${COLOR.line}` }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="d-flex flex-wrap align-items-center gap-2"><h2 id={titleId} style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: "-0.01em" }}>{title}</h2>{badge}</div>
            {subtitle && <div style={{ marginTop: 3, fontSize: 13.5, color: COLOR.mute }}>{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="border-0 d-inline-flex align-items-center justify-content-center"
            style={{ width: 36, height: 36, borderRadius: 10, background: "var(--bg-surface-muted, rgba(127,127,127,0.12))", color: "inherit", cursor: "pointer", flex: "none" }}><FaTimes size={14} /></button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: 20 }}>{children}</div>
        {footer && <div className="d-flex flex-wrap justify-content-end gap-2" style={{ padding: "14px 22px", background: "var(--bg-surface, #fff)", borderTop: `1px solid ${COLOR.line}` }}>{footer}</div>}
      </div>
    </div>,
    document.body);
}
