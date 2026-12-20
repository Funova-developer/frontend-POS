"use client";

import React, { useState } from "react";
import { FaCheckCircle, FaCopy, FaShieldAlt, FaSignOutAlt, FaUtensils } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { authApi } from "../lib/api/authApi";
import { ApiError } from "../lib/apiClient";
import PasswordInput from "./PasswordInput";
import QrCodeSvg from "./ui/QrCodeSvg";
import SecretDialog from "./ui/SecretDialog";

interface ForcedTwoStepSetupGateProps {
  onSuccess?: () => void;
}

export default function ForcedTwoStepSetupGate({
  onSuccess,
}: ForcedTwoStepSetupGateProps) {
  const { user, refreshUser, logout } = useAuth();
  const toast = useToast();

  const [step, setStep] = useState<"password" | "verify">("password");
  const [password, setPassword] = useState("");
  const [secret, setSecret] = useState("");
  const [otpauthUri, setOtpauthUri] = useState("");
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleStartSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError("Enter your current password to begin 2-step setup.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await authApi.setup2fa(password);
      setSecret(res.secret);
      setOtpauthUri(res.otpauth_uri || "");
      setStep("verify");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start 2FA setup.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.replace(/[\s-]/g, "");
    if (!/^\d{6,12}$/.test(cleaned)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await authApi.enable2fa(cleaned);
      toast.success("Two-step verification enabled");
      if (res.recovery_codes && res.recovery_codes.length > 0) {
        setRecoveryCodes(res.recovery_codes);
      } else {
        await refreshUser();
        onSuccess?.();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Invalid verification code.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySecret = async () => {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      toast.success("Secret copied", "Paste it into your authenticator app.");
    } catch {
      toast.error("Copy failed", "Select and copy the key manually.");
    }
  };

  return (
    <div
      className="min-vh-100 d-flex align-items-center justify-content-center p-3 p-md-4"
      style={{ backgroundColor: "var(--bg-body)" }}
    >
      <div
        className="pos-card p-4 p-md-5 w-100"
        style={{ maxWidth: 520, borderRadius: 20 }}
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
                Funova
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
              backgroundColor: "rgba(16, 78, 59, 0.14)",
              color: "#104e3b",
              fontSize: "0.72rem",
            }}
          >
            <FaShieldAlt className="me-1" size={10} />
            Two-Step Verification Required
          </span>
        </div>

        <h1 className="h4 fw-bold mb-1" style={{ color: "var(--text-primary)" }}>
          Protect your account
        </h1>
        <p className="mb-2" style={{ fontSize: "0.88rem", color: "var(--text-secondary)", lineHeight: 1.55 }}>
          {user?.mfa?.reason === "platform"
            ? "Funova requires two-step verification for accounts like yours."
            : "Your business owner requires two-step verification for your role."}{" "}
          Each time you sign in, you will enter a 6-digit code from an authenticator app on your phone, in addition to
          your password. This keeps your account safe even if someone learns your password.
        </p>
        {user?.mfa?.setup_deadline && (
          <p className="mb-2 fw-semibold" style={{ fontSize: "0.84rem", color: "var(--text-primary)" }}>
            Please finish by {new Date(user.mfa.setup_deadline).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.
          </p>
        )}
        <ol className="mb-4 ps-3" style={{ fontSize: "0.84rem", color: "var(--text-secondary)", lineHeight: 1.7 }}>
          <li>Confirm your password.</li>
          <li>Scan the QR code with Google Authenticator, Microsoft Authenticator or a similar app.</li>
          <li>Enter the 6-digit code and save your recovery codes.</li>
        </ol>

        {error && (
          <div className="alert alert-danger py-2 px-3 small mb-3" role="alert">
            {error}
          </div>
        )}

        {step === "password" ? (
          <form onSubmit={handleStartSetup} className="d-flex flex-column gap-3" noValidate>
            <div>
              <label className="form-label small fw-semibold">
                Confirm Your Password <span className="text-danger">*</span>
              </label>
              <PasswordInput
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
                placeholder="Enter your current password"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="pos-btn-primary w-100 py-2 mt-1 fw-semibold"
            >
              {submitting ? "Generating QR code..." : "Generate Authenticator QR"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleEnable} className="d-flex flex-column gap-3" noValidate>
            <div className="d-flex flex-column align-items-center p-3 rounded-3 border bg-light-subtle">
              <QrCodeSvg
                value={otpauthUri || secret}
                size={180}
                label="Authenticator setup QR code"
              />
              <div className="small text-muted mt-2 text-center">
                Scan with Google Authenticator, 1Password, or Authy
              </div>
              <div className="d-flex align-items-center gap-2 mt-2 w-100 justify-content-center">
                <code
                  className="px-2 py-1 rounded border bg-white text-dark small"
                  style={{ letterSpacing: "0.08em", wordBreak: "break-all" }}
                >
                  {secret}
                </code>
                <button
                  type="button"
                  onClick={handleCopySecret}
                  className="pos-btn-icon px-2 py-1"
                  title="Copy secret key"
                >
                  <FaCopy size={12} />
                </button>
              </div>
            </div>

            <div>
              <label className="form-label small fw-semibold">
                6-Digit Authenticator Code <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                className="form-control text-center fw-bold"
                style={{ letterSpacing: "0.25em", fontSize: "1.05rem" }}
                placeholder="123456"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setError("");
                }}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="pos-btn-primary w-100 py-2 fw-semibold d-flex align-items-center justify-content-center gap-2"
            >
              <FaCheckCircle size={14} />
              {submitting ? "Verifying..." : "Verify & Enable 2-Step"}
            </button>
          </form>
        )}
      </div>

      <SecretDialog
        open={Boolean(recoveryCodes && recoveryCodes.length > 0)}
        title="Save Your 10 Recovery Codes"
        subtitle="Each code can be used once if you lose access to your authenticator app. Store them safely."
        codes={recoveryCodes || []}
        onClose={async () => {
          setRecoveryCodes(null);
          await refreshUser();
          onSuccess?.();
        }}
      />
    </div>
  );
}
