"use client";

import { ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FaExclamationTriangle, FaTimes } from "react-icons/fa";
import { layers } from "../../lib/layers";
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
    layers.push(token);
    const layerId = setTimeout(() => setLayer(layers.indexOf(token)), 0);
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
      if (!layers.isTop(token)) return;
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
      layers.remove(token);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [open, initialFocusRef]);

  if (!open || typeof document === "undefined") return null;

  return (
    <>
    {createPortal(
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

      </div>
    </div>,
    document.body
  )}
      <Modal
        open={askDiscard}
        onClose={() => setAskDiscard(false)}
        size="sm"
        title="Discard your changes?"
        icon={<FaExclamationTriangle size={15} />}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAskDiscard(false)}>
              Keep editing
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setAskDiscard(false);
                onClose();
              }}
            >
              Discard
            </Button>
          </>
        }
      >
        <p className="mb-0" style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>
          What you typed will be lost if you close this form now.
        </p>
      </Modal>
    </>
  );
}
