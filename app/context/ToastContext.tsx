"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePreferences } from "./PreferencesContext";
import { FaCheckCircle, FaExclamationCircle, FaExclamationTriangle, FaInfoCircle, FaTimes } from "react-icons/fa";

export type ToastType = "success" | "error" | "warning" | "info";

interface ToastItem {
  id: number;
  type: ToastType;
  title: string;
  message: string;
  duration: number;
  closing: boolean;
}

interface ToastContextValue {
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

let nextToastId = 1;

const DEFAULT_TITLE: Record<ToastType, string> = {
  success: "Done",
  error: "Something went wrong",
  warning: "Please note",
  info: "For your information",
};

/** Errors stay a little longer so they can be read. */
const DURATION: Record<ToastType, number> = { success: 4000, info: 4500, warning: 6000, error: 7000 };

const ICON: Record<ToastType, React.ReactNode> = {
  success: <FaCheckCircle size={16} />,
  error: <FaExclamationCircle size={16} />,
  warning: <FaExclamationTriangle size={15} />,
  info: <FaInfoCircle size={16} />,
};

function ToastCard({ toast, onClose }: { toast: ToastItem; onClose: (id: number) => void }) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(toast.duration);
  const startedAt = useRef(0);

  // Timer stops while the mouse is over the toast (or it is focused) so it can be read and copied.
  useEffect(() => {
    if (paused || toast.closing) return;
    startedAt.current = Date.now();
    const id = setTimeout(() => onClose(toast.id), remaining.current);
    const left = remaining;
    const started = startedAt;
    return () => {
      clearTimeout(id);
      left.current = Math.max(400, left.current - (Date.now() - started.current));
    };
  }, [paused, toast.closing, toast.id, onClose]);

  return (
    <div
      role={toast.type === "error" || toast.type === "warning" ? "alert" : "status"}
      className={`fv-toast fv-toast-${toast.type} ${toast.closing ? "is-leaving" : "is-entering"}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="fv-toast-icon">{ICON[toast.type]}</div>
      <div className="fv-toast-body">
        <div className="fv-toast-title">{toast.title}</div>
        {toast.message && <div className="fv-toast-msg">{toast.message}</div>}
      </div>
      <button type="button" className="fv-toast-close" onClick={() => onClose(toast.id)} aria-label="Dismiss notification">
        <FaTimes size={12} />
      </button>
      <div
        className="fv-toast-progress"
        style={{ animationDuration: `${toast.duration}ms`, animationPlayState: paused ? "paused" : "running" }}
        aria-hidden="true"
      />
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const { prefs } = usePreferences();

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, closing: true } : t)));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 220);
  }, []);

  const pushToast = useCallback((type: ToastType, message: string, title?: string) => {
    const id = nextToastId++;
    setToasts((prev) => {
      // Same message twice in a row: keep one.
      if (prev.some((t) => !t.closing && t.type === type && t.message === message && (title ?? DEFAULT_TITLE[type]) === t.title)) {
        return prev;
      }
      return [
        ...prev.slice(-3),
        { id, type, title: title || DEFAULT_TITLE[type], message, duration: DURATION[type], closing: false },
      ];
    });
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      success: (m, t) => pushToast("success", m, t),
      error: (m, t) => pushToast("error", m, t),
      warning: (m, t) => pushToast("warning", m, t),
      info: (m, t) => pushToast("info", m, t),
    }),
    [pushToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fv-toast-stack" data-position={prefs.toastPosition} aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <ToastCard key={t.id} toast={t} onClose={dismissToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
