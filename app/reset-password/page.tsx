"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import React, { Suspense, useEffect, useState } from "react";
import { FaArrowLeft, FaCheckCircle, FaKey, FaUtensils } from "react-icons/fa";
import PasswordInput from "../components/PasswordInput";
import { useToast } from "../context/ToastContext";
import { authApi } from "../lib/api/authApi";
import { ApiError, extractFieldErrors } from "../lib/apiClient";
import { validatePassword } from "../lib/validation";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const toast = useToast();

  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const t = searchParams.get("token");
    if (!t) return;
    if (typeof window !== "undefined") {
      window.history.replaceState({}, "", "/reset-password");
    }
    const id = setTimeout(() => setToken(t), 0);
    return () => clearTimeout(id);
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!token.trim()) errs.token = "Reset token is missing or invalid.";
    const pwErr = validatePassword(newPassword);
    if (pwErr) errs.new_password = pwErr;
    if (newPassword !== confirmPassword) errs.confirm_password = "Passwords do not match.";
    setFieldErrors(errs);
    setFormError("");
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      await authApi.resetPassword({ token: token.trim(), new_password: newPassword });
      setDone(true);
      toast.success("Password reset", "You can now sign in with your new password.");
    } catch (err) {
      if (err instanceof ApiError) {
        const { fieldErrors: mapped } = extractFieldErrors(err.details, {
          password: "new_password",
        });
        const clean: Record<string, string> = {};
        for (const [k, v] of Object.entries(mapped)) {
          if (v) clean[k] = v;
        }
        if (Object.keys(clean).length > 0) setFieldErrors(clean);
        setFormError(err.message);
      } else {
        setFormError("Unable to reset password. The link may have expired.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-vh-100 d-flex align-items-center justify-content-center p-3 p-md-4"
      style={{ backgroundColor: "var(--bg-body)" }}
    >
      <div className="pos-card p-4 p-md-5 w-100" style={{ maxWidth: 460, borderRadius: 20 }}>
        <div className="d-flex align-items-center gap-2 mb-4">
          <div
            className="rounded-3 d-flex align-items-center justify-content-center text-white"
            style={{ width: 40, height: 40, background: "var(--brand-gradient)" }}
          >
            <FaUtensils size={16} />
          </div>
          <div className="fw-bold" style={{ fontSize: "1.05rem", color: "var(--text-primary)" }}>
            DineFlow
          </div>
        </div>

        {done ? (
          <div className="text-center py-3">
            <div
              className="rounded-circle d-inline-flex align-items-center justify-content-center mb-3"
              style={{
                width: 56,
                height: 56,
                backgroundColor: "rgba(16, 185, 129, 0.14)",
                color: "#059669",
              }}
            >
              <FaCheckCircle size={26} />
            </div>
            <h1 className="h4 fw-bold mb-2">Password Reset Complete</h1>
            <p className="text-secondary small mb-4">
              All previous sessions have been signed out. Sign in with your new password.
            </p>
            <button
              type="button"
              onClick={() => router.push("/login")}
              className="pos-btn-primary w-100 py-2 fw-semibold"
            >
              Go to Sign In
            </button>
          </div>
        ) : (
          <>
            <div className="d-flex align-items-center gap-2 mb-2">
              <FaKey size={14} style={{ color: "var(--accent)" }} />
              <span className="small fw-semibold text-uppercase" style={{ color: "var(--accent)" }}>
                Password Recovery
              </span>
            </div>
            <h1 className="h4 fw-bold mb-1">Set a new password</h1>
            <p className="small mb-4" style={{ color: "var(--text-secondary)" }}>
              Choose a strong password (8–64 characters). Avoid common words or personal details.
            </p>

            {formError && (
              <div className="alert alert-danger py-2 px-3 small mb-3" role="alert">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="d-flex flex-column gap-3" noValidate>
              {!token && (
                <div>
                  <label className="form-label small fw-semibold">
                    Reset Token <span className="text-danger">*</span>
                  </label>
                  <input
                    type="text"
                    className={`form-control ${fieldErrors.token ? "is-invalid" : ""}`}
                    placeholder="Paste reset token"
                    value={token}
                    onChange={(e) => {
                      setToken(e.target.value);
                      setFieldErrors((p) => ({ ...p, token: "" }));
                    }}
                  />
                  {fieldErrors.token && (
                    <div className="invalid-feedback d-block small">{fieldErrors.token}</div>
                  )}
                </div>
              )}

              <div>
                <label className="form-label small fw-semibold">
                  New Password <span className="text-danger">*</span>
                </label>
                <PasswordInput
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setFieldErrors((p) => ({ ...p, new_password: "" }));
                  }}
                  placeholder="8–64 characters"
                  isInvalid={Boolean(fieldErrors.new_password)}
                />
                {fieldErrors.new_password && (
                  <div className="invalid-feedback d-block small mt-1">
                    {fieldErrors.new_password}
                  </div>
                )}
              </div>

              <div>
                <label className="form-label small fw-semibold">
                  Confirm New Password <span className="text-danger">*</span>
                </label>
                <PasswordInput
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setFieldErrors((p) => ({ ...p, confirm_password: "" }));
                  }}
                  placeholder="Re-enter new password"
                  isInvalid={Boolean(fieldErrors.confirm_password)}
                />
                {fieldErrors.confirm_password && (
                  <div className="invalid-feedback d-block small mt-1">
                    {fieldErrors.confirm_password}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="pos-btn-primary w-100 py-2 mt-1 fw-semibold"
              >
                {submitting ? "Resetting password..." : "Reset Password"}
              </button>
            </form>

            <div className="mt-4 text-center">
              <Link
                href="/login"
                className="text-decoration-none small d-inline-flex align-items-center gap-1"
                style={{ color: "var(--accent)" }}
              >
                <FaArrowLeft size={11} />
                Back to Sign In
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-vh-100 d-flex align-items-center justify-content-center">
          <div className="spinner-border text-primary" role="status" />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
