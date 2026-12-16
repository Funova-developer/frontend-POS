"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { FaCheckCircle, FaExclamationTriangle, FaTimes } from "react-icons/fa";

export type ToastType = "success" | "error";

interface ToastItem {
  id: number;
  type: ToastType;
  title: string;
  message: string;
  closing: boolean;
}

interface ToastContextValue {
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

let nextToastId = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, closing: true } : t))
    );
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 240);
  }, []);

  const pushToast = useCallback(
    (type: ToastType, message: string, title?: string) => {
      const id = nextToastId++;
      const resolvedTitle = title || (type === "success" ? "Success" : "Action Failed");
      setToasts((prev) => [
        ...prev.slice(-3),
        { id, type, title: resolvedTitle, message, closing: false },
      ]);
      setTimeout(() => {
        dismissToast(id);
      }, 3800);
    },
    [dismissToast]
  );

  const success = useCallback(
    (message: string, title?: string) => pushToast("success", message, title),
    [pushToast]
  );
  const error = useCallback(
    (message: string, title?: string) => pushToast("error", message, title),
    [pushToast]
  );

  return (
    <ToastContext.Provider value={{ success, error }}>
      {children}

      {/* Top-Right Toast Stack */}
      <div className="pos-toast-container" aria-live="polite" aria-atomic="true">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="alert"
            className={`pos-toast ${t.type} ${
              t.closing ? "pos-toast-exit" : "pos-toast-enter"
            }`}
          >
            <div className="pos-toast-icon flex-shrink-0">
              {t.type === "success" ? (
                <FaCheckCircle size={15} />
              ) : (
                <FaExclamationTriangle size={14} />
              )}
            </div>
            <div className="flex-grow-1 min-w-0">
              <div className="fw-bold mb-0" style={{ fontSize: "0.82rem" }}>
                {t.title}
              </div>
              <div
                className="text-break"
                style={{ fontSize: "0.79rem", color: "var(--text-secondary)" }}
              >
                {t.message}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="btn btn-sm border-0 p-1 flex-shrink-0"
              style={{ color: "var(--text-secondary)" }}
              aria-label="Close notification"
            >
              <FaTimes size={12} />
            </button>
            <div className="pos-toast-progress" />
          </div>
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
