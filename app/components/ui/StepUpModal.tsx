"use client";

import { useEffect, useRef, useState } from "react";
import { FaShieldAlt } from "react-icons/fa";
import { authApi } from "../../lib/api/authApi";
import { ApiError, registerStepUpHandler } from "../../lib/apiClient";

export default function StepUpModal() {
  const [open, setOpen] = useState(false);
  const [maxAgeMinutes, setMaxAgeMinutes] = useState<number | undefined>(undefined);
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resolverRef = useRef<((ok: boolean) => void) | null>(null);

  useEffect(() => {
    registerStepUpHandler((maxAge) => {
      return new Promise<boolean>((resolve) => {
        resolverRef.current = resolve;
        setMaxAgeMinutes(maxAge);
        setCode("");
        setUseRecovery(false);
        setError(null);
        setOpen(true);
      });
    });
    return () => registerStepUpHandler(null);
  }, []);

  if (!open) return null;

  const finish = (ok: boolean) => {
    setOpen(false);
    const resolve = resolverRef.current;
    resolverRef.current = null;
    if (resolve) resolve(ok);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError("Enter your verification code.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await authApi.stepUp2fa(
        useRecovery ? { recovery_code: trimmed } : { code: trimmed }
      );
      finish(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Verification failed. Check your code and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.65)", zIndex: 1090, backdropFilter: "blur(4px)" }}
      role="dialog"
      aria-modal="true"
    >
      <div className="pos-surface p-4 w-100" style={{ maxWidth: 420, boxShadow: "var(--shadow-md)" }}>
        <div className="d-flex align-items-center gap-2 mb-2">
          <div
            className="rounded-3 d-flex align-items-center justify-content-center"
            style={{ width: 36, height: 36, background: "var(--accent-soft)", color: "var(--accent)" }}
          >
            <FaShieldAlt size={16} />
          </div>
          <div>
            <h5 className="fw-bold mb-0">Confirm Two-Step Verification</h5>
            <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
              This sensitive action requires a fresh 2FA code
              {maxAgeMinutes ? ` (valid ${maxAgeMinutes} min)` : ""}.
            </div>
          </div>
        </div>

        {error && (
          <div className="alert alert-danger py-2 px-3 my-3" style={{ fontSize: "0.8rem" }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-3 d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">
              {useRecovery ? "Recovery Code" : "6-Digit Authenticator Code"}
            </label>
            <input
              type="text"
              autoFocus
              inputMode={useRecovery ? "text" : "numeric"}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={useRecovery ? "e.g. K7QM2-4TXD9" : "123 456"}
              className="pos-input w-100 px-3 py-2 tabular-nums"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setUseRecovery((v) => !v);
              setCode("");
              setError(null);
            }}
            className="btn btn-link p-0 text-start text-decoration-none"
            style={{ fontSize: "0.78rem", color: "var(--accent)" }}
          >
            {useRecovery ? "Use authenticator code instead" : "Use a recovery code instead"}
          </button>

          <div className="d-flex justify-content-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => finish(false)}
              disabled={submitting}
              className="pos-btn-icon px-3 py-2"
              style={{ fontSize: "0.82rem" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="pos-btn-primary px-3 py-2"
              style={{ fontSize: "0.82rem" }}
            >
              {submitting ? "Verifying..." : "Verify & Continue"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
