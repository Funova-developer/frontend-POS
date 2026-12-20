"use client";

import { ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FaTimes } from "react-icons/fa";
import { useBodyScrollLock } from "../../lib/useBodyScrollLock";
import Button from "./Button";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  /** Small round icon shown before the title. */
  icon?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  children: ReactNode;
  /** Buttons for the bottom bar. Leave out for a modal that has no actions of its own. */
  footer?: ReactNode;
  /**
   * false while the modal must not be dismissed (a request is running, or a one-time secret
   * has not been saved yet). Hides the X and ignores ESC and backdrop clicks.
   */
  dismissible?: boolean;
  closeOnBackdrop?: boolean;
  /** When true, closing asks "Discard changes?" first. */
  dirty?: boolean;
  /** Element to focus first (defaults to the first field in the modal). */
  initialFocusRef?: React.RefObject<HTMLElement | null>;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Open modals, topmost last: ESC closes only the top one, and later modals stack above earlier ones. */
const stack: symbol[] = [];

/**
 * The one modal for the whole app.
 *  - X button, ESC and click outside close it (unless `dismissible` is false)
 *  - the page behind cannot scroll
 *  - Tab stays inside, focus returns to the button that opened it
 *  - title is read by screen readers; asks before throwing away typed changes (`dirty`)
 */
export default function Modal({
  open,
  onClose,
  title,
  description,
  icon,
  size = "md",
  children,
  footer,
  dismissible = true,
  closeOnBackdrop = true,
  dirty = false,
  initialFocusRef,
}: ModalProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const tokenRef = useRef<symbol>(Symbol("modal"));
  const [askDiscard, setAskDiscard] = useState(false);
  const [layer, setLayer] = useState(0);

  useBodyScrollLock(open);

  const requestClose = useCallback(() => {
    if (!dismissible) return;
    if (dirty) {
      setAskDiscard(true);
      return;
    }
    onClose();
  }, [dismissible, dirty, onClose]);

  // Keep the latest requestClose without re-running the effect below.
  const requestCloseRef = useRef(requestClose);
  useEffect(() => {
    requestCloseRef.current = requestClose;
  }, [requestClose]);

  useEffect(() => {
    if (!open) return;
    const token = tokenRef.current;
    stack.push(token);
    const layerId = setTimeout(() => setLayer(stack.indexOf(token)), 0);
    const opener = document.activeElement as HTMLElement | null;

    const focusId = setTimeout(() => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      const target =
        initialFocusRef?.current ??
        dialog.querySelector<HTMLElement>(`.fv-modal-body ${FOCUSABLE}`) ??
        dialog.querySelector<HTMLElement>(FOCUSABLE) ??
        dialog;
      target.focus();
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== token) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        requestCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (items.length === 0) {
        e.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !dialog.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !dialog.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);

    return () => {
      clearTimeout(layerId);
      clearTimeout(focusId);
      document.removeEventListener("keydown", onKeyDown, true);
      const i = stack.indexOf(token);
      if (i >= 0) stack.splice(i, 1);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [open, initialFocusRef]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fv-modal-backdrop"
      style={{ zIndex: 1080 + layer * 10 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && closeOnBackdrop) requestClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`fv-modal fv-modal-${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
      >
        <div className="fv-modal-head">
          {icon && (
            <div
              className="d-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: 38, height: 38, borderRadius: 10, background: "var(--accent-soft)", color: "var(--accent)" }}
              aria-hidden="true"
            >
              {icon}
            </div>
          )}
          <div style={{ minWidth: 0 }}>
            <h2 id={titleId} className="fv-modal-title">
              {title}
            </h2>
            {description && (
              <p id={descId} className="fv-modal-desc">
                {description}
              </p>
            )}
          </div>
          {dismissible && (
            <button type="button" className="fv-modal-close" onClick={requestClose} aria-label="Close dialog">
              <FaTimes size={14} />
            </button>
          )}
        </div>

        <div className="fv-modal-body">{children}</div>
        {footer && <div className="fv-modal-foot">{footer}</div>}

        {askDiscard && (
          <div
            className="position-absolute top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-4"
            style={{ background: "color-mix(in srgb, var(--bg-surface) 88%, transparent)", borderRadius: 16 }}
            role="alertdialog"
            aria-label="Discard changes?"
          >
            <div className="text-center" style={{ maxWidth: 320 }}>
              <div className="fw-bold mb-1">Discard your changes?</div>
              <div className="fv-hint mb-3">What you typed will be lost.</div>
              <div className="d-flex justify-content-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => setAskDiscard(false)} autoFocus>
                  Keep editing
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setAskDiscard(false);
                    onClose();
                  }}
                >
                  Discard
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
