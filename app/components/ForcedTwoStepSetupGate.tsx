"use client";

import React, { useState } from "react";
import { FaCheck, FaCopy, FaShieldAlt, FaSignOutAlt } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { authApi } from "../lib/api/authApi";
import { ApiError } from "../lib/apiClient";
import AuthShell from "./AuthShell";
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

  const whyText =
    user?.mfa?.reason === "platform"
      ? "Funova requires two-step verification for accounts like yours."
      : user?.mfa?.reason === "person"
        ? "The owner of your business requires two-step verification for your account."
        : user?.mfa?.reason === "role"
          ? "The owner of your business requires two-step verification for everybody with your role."
          : "Your business requires two-step verification for accounts like yours.";
  const [now] = useState(() => Date.now());
  const overdue = !user?.mfa?.setup_deadline || new Date(user.mfa.setup_deadline).getTime() <= now;
  const steps = ["Confirm password", "Scan QR code", "Enter the code"];
  const current = step === "password" ? 0 : 1;

  return (
    <AuthShell width={step === "verify" ? 560 : 460}>
      <div className="d-flex align-items-center justify-content-between mb-4">
        <span className="fv-chip fv-chip-brand"><FaShieldAlt size={11} /> Two-step verification required</span>
        <button type="button" onClick={() => void logout()} className="btn btn-link btn-sm text-secondary text-decoration-none p-0 d-inline-flex align-items-center gap-1">
          <FaSignOutAlt size={12} /> Sign out
        </button>
      </div>

      <h1 className="fw-bold mb-2" style={{ fontSize: "1.7rem", letterSpacing: "-0.01em" }}>Protect your account</h1>
      <p className="mb-3" style={{ fontSize: "0.9rem", color: "var(--text-secondary)", lineHeight: 1.6 }}>
        {whyText} After this, every sign-in needs a 6-digit code from an app on your phone, so a stolen password alone is not enough.
      </p>
      {user?.mfa?.setup_deadline && (
        <div className={`fv-notice ${overdue ? "fv-notice-warn" : ""} mb-3`}>
          {overdue
            ? "The time to set this up is over. You can use Funova again as soon as it is done."
            : `Please finish by ${new Date(user.mfa.setup_deadline).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.`}
        </div>
      )}

      <ol className="fv-stepper mb-4" aria-label="Progress">
        {steps.map((label, i) => (
          <li key={label} className={i < current ? "is-done" : i === current ? "is-current" : ""} aria-current={i === current ? "step" : undefined}>
            <span className="fv-stepper-dot">{i < current ? <FaCheck size={10} /> : i + 1}</span>
            <span className="fv-stepper-label">{label}</span>
          </li>
        ))}
      </ol>

      {error && (
        <div className="alert alert-danger py-2 px-3 small mb-3" role="alert">{error}</div>
      )}

      {step === "password" ? (
        <form onSubmit={handleStartSetup} className="d-flex flex-column gap-3" noValidate>
          <div>
            <label className="form-label small fw-semibold">Your password <span className="text-danger">*</span></label>
            <PasswordInput
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(""); }}
              placeholder="Enter your password"
              autoFocus
            />
            <div className="fv-hint mt-1">We ask once more, so nobody else can set this up on your account.</div>
          </div>
          <button type="submit" disabled={submitting} className="pos-btn-primary w-100 py-2 fw-semibold">
            {submitting ? "Preparing..." : "Continue"}
          </button>
          <div className="fv-hint">
            You need an authenticator app, for example Google Authenticator, Microsoft Authenticator or Authy.
          </div>
        </form>
      ) : (
        <form onSubmit={handleEnable} noValidate>
          <div className="fv-setup-grid">
            <div className="fv-qr-panel">
              <QrCodeSvg value={otpauthUri || secret} size={176} label="Authenticator setup QR code" />
              <div className="small text-secondary mt-2 text-center">Scan with your authenticator app</div>
            </div>
            <div className="d-flex flex-column gap-3">
              <div>
                <div className="small fw-semibold mb-1">Cannot scan? Type this key</div>
                <div className="d-flex align-items-center gap-2">
                  <code className="fv-secret">{secret}</code>
                  <button type="button" onClick={handleCopySecret} className="pos-btn-icon px-2 py-1" title="Copy key" aria-label="Copy key">
                    <FaCopy size={12} />
                  </button>
                </div>
              </div>
              <div>
                <label className="form-label small fw-semibold" htmlFor="forced-2fa-code">6-digit code from the app <span className="text-danger">*</span></label>
                <input
                  id="forced-2fa-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={7}
                  className="form-control text-center fw-bold fv-code-input"
                  placeholder="123456"
                  value={code}
                  onChange={(e) => { setCode(e.target.value); setError(""); }}
                />
              </div>
              <button type="submit" disabled={submitting} className="pos-btn-primary w-100 py-2 fw-semibold">
                {submitting ? "Checking..." : "Turn on two-step verification"}
              </button>
            </div>
          </div>
        </form>
      )}

      <SecretDialog
        open={Boolean(recoveryCodes && recoveryCodes.length > 0)}
        title="Save your recovery codes"
        subtitle="Each code works once if you lose your phone. Keep them somewhere safe, not on the same phone."
        codes={recoveryCodes || []}
        onClose={async () => {
          setRecoveryCodes(null);
          await refreshUser();
          onSuccess?.();
        }}
      />
    </AuthShell>
  );
}
