"use client";

import React, { useState } from "react";
import { FaKey, FaSignOutAlt, FaUtensils } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { authApi } from "../lib/api/authApi";
import { ApiError, extractFieldErrors } from "../lib/apiClient";
import { validatePassword } from "../lib/validation";
import PasswordInput from "./PasswordInput";

interface ForcedPasswordChangeGateProps {
  onSuccess?: () => void;
}

export default function ForcedPasswordChangeGate({
  onSuccess,
}: ForcedPasswordChangeGateProps) {
  const { user, refreshUser, logout } = useAuth();
  const toast = useToast();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!currentPassword) errs.current_password = "Enter your current or temporary password.";
    const pwErr = validatePassword(newPassword);
    if (pwErr) errs.new_password = pwErr;
    if (newPassword !== confirmPassword) {
      errs.confirm_password = "Passwords do not match.";
    }
    setFieldErrors(errs);
    setFormError("");
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      await authApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      toast.success("Password updated", "Your account is now unlocked.");
      await refreshUser();
      onSuccess?.();
    } catch (err) {
      if (err instanceof ApiError) {
        const { fieldErrors: mapped } = extractFieldErrors(err.details, {
          password: "new_password",
        });
        const clean: Record<string, string> = {};
        for (const [k, v] of Object.entries(mapped)) {
          if (v) clean[k] = v;
        }
        if (Object.keys(clean).length > 0) {
          setFieldErrors(clean);
        }
        setFormError(err.message);
      } else {
        setFormError("Unable to update password. Please try again.");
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
      <div
        className="pos-card p-4 p-md-5 w-100"
        style={{ maxWidth: 480, borderRadius: 20 }}
      >
        <div className="d-flex align-items-center justify-content-between mb-4">
          <div className="d-flex align-items-center gap-2">
            <div
              className="rounded-3 d-flex align-items-center justify-content-center text-white"
              style={{
                width: 40,
                height: 40,
                background: "var(--brand-gradient)",
              }}
            >
              <FaUtensils size={16} />
            </div>
            <div>
              <div className="fw-bold" style={{ fontSize: "1rem", color: "var(--text-primary)" }}>
                DineFlow
              </div>
              <div className="small" style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>
                {user?.email || user?.name}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="pos-btn-icon d-inline-flex align-items-center gap-1 px-3 py-1"
            style={{ fontSize: "0.78rem" }}
          >
            <FaSignOutAlt size={12} />
            Sign out
          </button>
        </div>

        <div className="d-flex align-items-center gap-2 mb-2">
          <span
            className="badge rounded-pill px-2 py-1"
            style={{
              backgroundColor: "rgba(245, 158, 11, 0.14)",
              color: "#b45309",
              fontSize: "0.72rem",
            }}
          >
            <FaKey className="me-1" size={10} />
            Action Required
          </span>
        </div>

        <h1 className="h4 fw-bold mb-1" style={{ color: "var(--text-primary)" }}>
          Choose your new password
        </h1>
        <p className="mb-4" style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
          An administrator set a temporary or initial password for your account. Set a new private password (8–64 characters) to continue.
        </p>

        {formError && (
          <div className="alert alert-danger py-2 px-3 small mb-3" role="alert">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="d-flex flex-column gap-3" noValidate>
          <div>
            <label className="form-label small fw-semibold">
              Current / Temporary Password <span className="text-danger">*</span>
            </label>
            <PasswordInput
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                setFieldErrors((p) => ({ ...p, current_password: "" }));
              }}
              placeholder="Enter current password"
              isInvalid={Boolean(fieldErrors.current_password)}
            />
            {fieldErrors.current_password && (
              <div className="invalid-feedback d-block small mt-1">
                {fieldErrors.current_password}
              </div>
            )}
          </div>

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
              placeholder="8–64 characters, avoid common words"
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
            className="pos-btn-primary w-100 py-2 mt-2 fw-semibold"
          >
            {submitting ? "Updating password..." : "Save Password & Continue"}
          </button>
        </form>
      </div>
    </div>
  );
}
