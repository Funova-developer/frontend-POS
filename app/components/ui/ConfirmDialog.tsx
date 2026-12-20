"use client";

import { useEffect, useState } from "react";
import { FaExclamationTriangle } from "react-icons/fa";
import PasswordInput from "../PasswordInput";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  requirePassword?: boolean;
  passwordLabel?: string;
  requireReason?: boolean;
  reasonOptional?: boolean;
  reasonLabel?: string;
  requireConfirmText?: string;
  error?: string | null;
  passwordError?: string | null;
  submitting?: boolean;
  onCancel: () => void;
  onConfirm: (data: { password?: string; reason?: string }) => void;
}

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  danger = false,
  requirePassword = false,
  passwordLabel = "Your Current Password",
  requireReason = false,
  reasonOptional = false,
  reasonLabel = "Reason",
  requireConfirmText,
  error,
  passwordError,
  submitting = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const [password, setPassword] = useState("");
  const [reason, setReason] = useState("");
  const [typedConfirm, setTypedConfirm] = useState("");

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => {
      setPassword("");
      setReason("");
      setTypedConfirm("");
    }, 0);
    return () => clearTimeout(id);
  }, [open]);

  if (!open) return null;

  const canSubmit =
    !submitting &&
    (!requirePassword || password.length > 0) &&
    (!requireReason || reasonOptional || reason.trim().length > 0) &&
    (!requireConfirmText || typedConfirm.trim() === requireConfirmText);

  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.65)", zIndex: 1080, backdropFilter: "blur(4px)" }}
      role="dialog"
      aria-modal="true"
    >
      <div className="pos-surface p-4 w-100" style={{ maxWidth: 460, boxShadow: "var(--shadow-md)" }}>
        <div className="d-flex align-items-start gap-2 mb-2">
          <FaExclamationTriangle
            size={18}
            className={`mt-1 flex-shrink-0 ${danger ? "text-danger" : "text-warning"}`}
          />
          <div>
            <h5 className="fw-bold mb-1">{title}</h5>
            <p className="mb-0" style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
              {description}
            </p>
          </div>
        </div>

        {error && (
          <div className="alert alert-danger py-2 px-3 my-3" style={{ fontSize: "0.8rem" }}>
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!canSubmit) return;
            onConfirm({
              password: requirePassword ? password : undefined,
              reason: requireReason ? reason.trim() || undefined : undefined,
            });
          }}
          className="mt-3 d-flex flex-column gap-3"
        >
          {requireReason && (
            <div>
              <label className="form-label small fw-semibold">
                {reasonLabel} {!reasonOptional && <span className="text-danger">*</span>}
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={reasonOptional ? "Optional reason..." : "Enter reason..."}
                className="pos-input w-100 px-3 py-2"
                style={{ fontSize: "0.84rem" }}
              />
            </div>
          )}

          {requireConfirmText && (
            <div>
              <label className="form-label small fw-semibold">
                Type <code>{requireConfirmText}</code> to confirm <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                value={typedConfirm}
                onChange={(e) => setTypedConfirm(e.target.value)}
                placeholder={requireConfirmText}
                className="pos-input w-100 px-3 py-2"
                style={{ fontSize: "0.84rem" }}
              />
            </div>
          )}

          {requirePassword && (
            <div>
              <label className="form-label small fw-semibold">
                {passwordLabel} <span className="text-danger">*</span>
              </label>
              <PasswordInput
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your current password"
                isInvalid={Boolean(passwordError)}
              />
              {passwordError && (
                <div className="invalid-feedback d-block small mt-1">{passwordError}</div>
              )}
            </div>
          )}

          <div className="d-flex justify-content-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="pos-btn-icon px-3 py-2"
              style={{ fontSize: "0.82rem" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className={`btn px-3 py-2 fw-semibold ${danger ? "btn-danger" : "pos-btn-primary"}`}
              style={{ fontSize: "0.82rem", borderRadius: "var(--radius-btn)" }}
            >
              {submitting ? "Processing..." : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
