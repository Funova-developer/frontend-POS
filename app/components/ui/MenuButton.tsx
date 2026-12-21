"use client";

import { ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FaEllipsisH } from "react-icons/fa";
import { layers } from "../../lib/layers";

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  tone?: "default" | "danger" | "success" | "warning";
  disabled?: boolean;
  /** Draws a divider above this item. */
  separated?: boolean;
}

/** "⋯" button that opens a small action menu. Keyboard: Enter/Space/Arrow open, arrows move, Esc closes. */
export default function MenuButton({ items, label = "More actions" }: { items: MenuItem[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [token] = useState(() => Symbol("menu"));
  const menuId = useId();
  const enabled = items.map((it, i) => (it.disabled ? -1 : i)).filter((i) => i >= 0);

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) btnRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const h = menuRef.current?.offsetHeight ?? 220;
    const w = 220;
    const below = r.bottom + 6 + h < window.innerHeight;
    setPos({
      top: below ? r.bottom + 6 : Math.max(8, r.top - h - 6),
      left: Math.min(Math.max(8, r.right - w), window.innerWidth - w - 8),
    });
  }, [open, items.length]);

  useEffect(() => {
    if (!open) return;
    layers.push(token);
    const onKey = (e: KeyboardEvent) => {
      if (!layers.isTop(token)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const idx = enabled.indexOf(active);
        const next = enabled[(idx + (e.key === "ArrowDown" ? 1 : enabled.length - 1)) % enabled.length];
        setActive(next);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const it = items[active];
        if (it && !it.disabled) {
          close(false);
          it.onSelect();
        }
      } else if (e.key === "Tab") {
        close(false);
      }
    };
    const onOutside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      close(false);
    };
    const onMove = () => close(false);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onOutside, true);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      layers.remove(token);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onOutside, true);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, active, items, enabled, close, token]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="fv-menu-btn"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setActive(enabled[0] ?? 0);
          setOpen((o) => !o);
        }}
      >
        <FaEllipsisH size={14} />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            className="fv-menu"
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, zIndex: 1100 + layers.size() * 10 }}
          >
            {items.map((it, i) => (
              <div key={it.label}>
                {it.separated && <div className="fv-menu-sep" role="separator" />}
                <button
                  type="button"
                  role="menuitem"
                  disabled={it.disabled}
                  className={`fv-menu-item tone-${it.tone ?? "default"} ${i === active ? "is-active" : ""}`}
                  onMouseEnter={() => !it.disabled && setActive(i)}
                  onClick={() => {
                    close(false);
                    it.onSelect();
                  }}
                >
                  {it.icon && <span className="fv-menu-icon">{it.icon}</span>}
                  {it.label}
                </button>
              </div>
            ))}
          </div>,
          document.body
        )}
    </>
  );
}
