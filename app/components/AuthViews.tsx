"use client";

import { useEffect, useState } from "react";
import {
  FaArrowLeft,
  FaCheckCircle,
  FaEnvelope,
  FaEye,
  FaEyeSlash,
  FaKey,
  FaLock,
  FaMobileAlt,
  FaShieldAlt,
  FaUserPlus,
  FaUtensils,
} from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { authApi } from "../lib/api/authApi";
import PasswordInput from "./PasswordInput";
import { OtpChannel } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import {
  hasErrors,
  validateEmail,
  validateOtp,
  validatePassword,
  validatePhone,
  validateRequired,
  ValidationErrors,
} from "../lib/validation";

interface AuthViewsProps {
  screen: "login" | "forgot-password" | "accept-invite";
  onSwitchScreen: (screen: "login" | "forgot-password" | "accept-invite") => void;
  onLoginSuccess: () => void;
}

export default function AuthViews({
  screen,
  onSwitchScreen,
  onLoginSuccess,
}: AuthViewsProps) {
  const { login, verify2FA, refreshUser } = useAuth();
  const toast = useToast();
  const [fieldErrors, setFieldErrors] = useState<ValidationErrors>({});

  // Login & 2FA state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [deviceName, setDeviceName] = useState("Counter Terminal #1");
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginRetryLeft, setLoginRetryLeft] = useState(0);
  const [sessionLimitSessions, setSessionLimitSessions] = useState<
    { id: string; device_name?: string; last_active_at?: string }[] | null
  >(null);

  // Forgot password state
  const [resetChannel, setResetChannel] = useState<"email" | "otp">("email");
  const [resetEmail, setResetEmail] = useState("");
  const [resetPhone, setResetPhone] = useState("");
  const [otpChannel, setOtpChannel] = useState<OtpChannel>("sms");
  const [availableChannels, setAvailableChannels] = useState<OtpChannel[]>(["sms", "whatsapp"]);
  const [resetStep, setResetStep] = useState<"request" | "verify" | "done">("request");
  const [otpOrToken, setOtpOrToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [otpExpiresLeft, setOtpExpiresLeft] = useState(0);
  const [otpResendLeft, setOtpResendLeft] = useState(0);

  useEffect(() => {
    if (otpExpiresLeft <= 0 && otpResendLeft <= 0 && loginRetryLeft <= 0) return;
    const timer = setInterval(() => {
      setOtpExpiresLeft((prev) => (prev > 0 ? prev - 1 : 0));
      setOtpResendLeft((prev) => (prev > 0 ? prev - 1 : 0));
      setLoginRetryLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpExpiresLeft, otpResendLeft, loginRetryLeft]);

  const formatCountdown = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  // Accept invite state
  const [inviteToken, setInviteToken] = useState("");
  const [inviteInfo, setInviteInfo] = useState<{
    email: string;
    name?: string;
    role_name?: string;
    tenant_name?: string;
  } | null>(null);
  const [inviteName, setInviteName] = useState("");
  const [invitePassword, setInvitePassword] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);

  // Read reset or invite token from URL and strip from address bar
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const resetTok =
      params.get("reset_token") ||
      (window.location.pathname.includes("reset") ? params.get("token") : null);
    const invTok =
      params.get("invite_token") ||
      params.get("invite") ||
      (window.location.pathname.includes("invite") ? params.get("token") : null);
    const genericTok = params.get("token");

    if (!invTok && !resetTok && !genericTok) return;
    window.history.replaceState({}, "", window.location.pathname);

    const id = setTimeout(() => {
      if (invTok) {
        setInviteToken(invTok);
        onSwitchScreen("accept-invite");
      } else {
        setOtpOrToken(resetTok || genericTok || "");
        setResetChannel("email");
        setResetStep("verify");
        onSwitchScreen("forgot-password");
      }
    }, 0);
    return () => clearTimeout(id);
  }, [onSwitchScreen]);

  const handleLoginSubmit = async (
    e?: React.FormEvent,
    signOutSessionId?: string
  ) => {
    if (e) e.preventDefault();
    const errs: ValidationErrors = {
      email: validateEmail(email, true),
      password: validatePassword(password, { required: true, minLength: 1 }),
    };
    setFieldErrors(errs);
    if (hasErrors(errs)) {
      setLoginError("Please fix the highlighted fields.");
      return;
    }
    setSubmitting(true);
    setLoginError(null);
    setSessionLimitSessions(null);
    try {
      const res = await login({
        email: email.trim(),
        password,
        device_name: deviceName.trim() || undefined,
        sign_out_session_id: signOutSessionId,
      });
      if (res.mfa_required && res.mfa_token) {
        setMfaToken(res.mfa_token);
        toast.success("2FA verification required.");
      } else {
        toast.success("Signed in successfully.");
        onLoginSuccess();
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "SESSION_LIMIT_REACHED") {
        const details = err.details as {
          sessions?: { id: string; device_name?: string; last_active_at?: string }[];
        } | null;
        setSessionLimitSessions(details?.sessions || []);
        const msg = "Device limit reached. Select a session below to sign out and continue.";
        setLoginError(msg);
        toast.error(msg);
      } else if (err instanceof ApiError && err.status === 429) {
        const details = err.details as { retry_after_seconds?: number } | null;
        const retrySec = Number(details?.retry_after_seconds || 60);
        setLoginRetryLeft(retrySec);
        setLoginError(err.message);
        toast.error(err.message);
      } else {
        const msg =
          err instanceof ApiError ? err.message : "Unable to sign in. Check credentials.";
        setLoginError(msg);
        toast.error(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    const codeErr = useRecoveryCode
      ? validateRequired(mfaCode, "Recovery code", 4)
      : validateOtp(mfaCode, "2FA code");
    setFieldErrors({ mfaCode: codeErr });
    if (!mfaToken || codeErr) {
      setLoginError(codeErr || "Enter your 2FA code or recovery code.");
      return;
    }
    setSubmitting(true);
    setLoginError(null);
    try {
      await verify2FA({
        mfa_token: mfaToken,
        ...(useRecoveryCode
          ? { recovery_code: mfaCode.trim() }
          : { code: mfaCode.trim() }),
      });
      setMfaToken(null);
      setMfaCode("");
      toast.success("2FA verified. Signed in.");
      onLoginSuccess();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Invalid 2FA code.";
      setLoginError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoadOtpChannels = async () => {
    setResetChannel("otp");
    try {
      const res = await authApi.getOtpChannels();
      if (res.channels?.length) {
        setAvailableChannels(res.channels);
        setOtpChannel(res.channels[0]);
      }
    } catch {
      // Keep default channels
    }
  };

  const handleRequestReset = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const errs: ValidationErrors =
      resetChannel === "email"
        ? { resetEmail: validateEmail(resetEmail, true) }
        : { resetPhone: validatePhone(resetPhone, true) };
    setFieldErrors(errs);
    if (hasErrors(errs)) {
      setResetError("Please fix the highlighted field.");
      return;
    }
    setSubmitting(true);
    setResetError(null);
    try {
      if (resetChannel === "email") {
        await authApi.forgotPassword(resetEmail.trim());
        toast.success("Password reset link sent to your email.");
      } else {
        const res = await authApi.requestOtp({
          phone: resetPhone.trim(),
          channel: otpChannel,
        });
        setOtpSentTo(res.sent_to || resetPhone.trim());
        setOtpExpiresLeft(res.expires_in ?? 600);
        setOtpResendLeft(res.resend_after_seconds ?? 30);
        toast.success(`OTP sent to ${res.sent_to || resetPhone.trim()}.`);
      }
      setResetStep("verify");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Request failed.";
      setResetError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: ValidationErrors = {
      otpOrToken:
        resetChannel === "otp"
          ? validateOtp(otpOrToken, "OTP")
          : validateRequired(otpOrToken, "Reset token", 4),
      newPassword: validatePassword(newPassword, { minLength: 8, label: "New password" }),
      confirmPassword:
        confirmPassword !== newPassword ? "Passwords do not match." : undefined,
    };
    setFieldErrors(errs);
    if (hasErrors(errs)) {
      setResetError("Please fix the highlighted fields.");
      return;
    }
    setSubmitting(true);
    setResetError(null);
    try {
      if (resetChannel === "email") {
        await authApi.resetPassword({
          token: otpOrToken.trim(),
          new_password: newPassword,
        });
      } else {
        const verified = await authApi.verifyOtp({
          phone: resetPhone.trim(),
          code: otpOrToken.trim(),
        });
        const token = verified.reset_token || verified.token;
        if (token) {
          await authApi.resetPassword({ token, new_password: newPassword });
        }
      }
      setResetStep("done");
      toast.success("Password updated successfully.");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Reset failed.";
      setResetError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookupInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const errToken = validateRequired(inviteToken, "Invite token", 4);
    setFieldErrors({ inviteToken: errToken });
    if (errToken) {
      setInviteError(errToken);
      return;
    }
    setSubmitting(true);
    setInviteError(null);
    try {
      const info = await authApi.lookupInvite(inviteToken.trim());
      setInviteInfo(info);
      if (info.name) setInviteName(info.name);
      toast.success("Invite verified.");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Invalid invite token.";
      setInviteError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: ValidationErrors = {
      inviteName: inviteName.trim() ? validateRequired(inviteName, "Your name", 2) : undefined,
      invitePassword: validatePassword(invitePassword, { minLength: 8 }),
    };
    setFieldErrors(errs);
    if (hasErrors(errs)) {
      setInviteError("Please fix the highlighted fields.");
      return;
    }
    setSubmitting(true);
    setInviteError(null);
    try {
      await authApi.acceptInvite({
        token: inviteToken.trim(),
        password: invitePassword,
        name: inviteName.trim() || undefined,
        device_name: deviceName.trim() || undefined,
      });
      await refreshUser();
      toast.success("Account activated! Welcome to DineFlow.");
      onLoginSuccess();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Could not accept invite.";
      setInviteError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-vh-100 d-flex flex-column justify-content-center px-3 py-4">
      <main className="w-100 mx-auto" style={{ maxWidth: 920 }}>
          <div className="row g-4 align-items-stretch">
            {/* Left Info Panel */}
            <div className="col-lg-6 d-none d-lg-flex">
              <div
                className="pos-surface p-4 p-xl-5 d-flex flex-column justify-content-between w-100"
                style={{
                  background: "var(--bg-sidebar)",
                  color: "var(--text-sidebar)",
                }}
              >
                <div>
                  <div className="d-flex align-items-center gap-2 mb-4">
                    <div
                      className="d-flex align-items-center justify-content-center rounded-3"
                      style={{
                        width: 36,
                        height: 36,
                        background: "#f5a623",
                        color: "#11221b",
                      }}
                    >
                      <FaUtensils size={16} />
                    </div>
                    <span className="fw-bold fs-5">DineFlow</span>
                  </div>
                  <h2 className="h3 fw-bold mb-3" style={{ lineHeight: 1.25 }}>
                    Counter billing, staff access, and outlet control in one place.
                  </h2>
                  <p
                    style={{
                      fontSize: "0.9rem",
                      color: "var(--text-sidebar-muted)",
                      lineHeight: 1.6,
                    }}
                  >
                    Sign in with your DineFlow credentials to manage staff roles, outlets, paired terminals, and security logs.
                  </p>
                </div>

                <div
                  className="p-3 rounded-3"
                  style={{
                    background: "rgba(255,255,255,0.08)",
                    border: "1px solid rgba(255,255,255,0.16)",
                  }}
                >
                  <div className="fw-semibold mb-1" style={{ fontSize: "0.84rem" }}>
                    Protected Terminal Access
                  </div>
                  <div
                    style={{
                      fontSize: "0.78rem",
                      color: "var(--text-sidebar-muted)",
                    }}
                  >
                    Authentication is required to access outlet management, staff directory, and reports.
                  </div>
                </div>
              </div>
            </div>

            {/* Right Auth Form Card */}
            <div className="col-12 col-lg-6 d-flex">
              <div className="pos-surface p-4 p-md-5 w-100">
                {screen === "login" && !mfaToken && (
                  <form onSubmit={handleLoginSubmit} noValidate>
                    <h1 className="h4 fw-bold mb-1">Sign in to DineFlow</h1>
                    <p
                      className="mb-4"
                      style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}
                    >
                      Enter your staff credentials to access the console.
                    </p>

                    {loginError && (
                      <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.82rem" }}>
                        {loginError}
                      </div>
                    )}

                    {sessionLimitSessions && sessionLimitSessions.length > 0 && (
                      <div className="pos-surface-muted p-3 mb-3">
                        <div className="fw-semibold mb-2" style={{ fontSize: "0.8rem" }}>
                          Choose a device to sign out:
                        </div>
                        <div className="d-flex flex-column gap-2">
                          {sessionLimitSessions.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => handleLoginSubmit(undefined, s.id)}
                              className="pos-btn-icon px-3 py-2 text-start d-flex justify-content-between align-items-center"
                              style={{ fontSize: "0.8rem" }}
                            >
                              <span>{s.device_name || s.id.slice(0, 8)}</span>
                              <span style={{ color: "var(--accent)" }}>Sign out &amp; Login</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Work Email</label>
                      <div className="position-relative">
                        <FaEnvelope
                          size={13}
                          className="position-absolute top-50 translate-middle-y"
                          style={{ left: 13, color: "var(--text-secondary)" }}
                        />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                          }}
                          placeholder="owner@demo.local"
                          className={`pos-input w-100 py-2 pe-3 ${fieldErrors.email ? "is-invalid" : ""}`}
                          style={{ paddingLeft: 38, fontSize: "0.88rem" }}
                        />
                      </div>
                      {fieldErrors.email && (
                        <div className="pos-field-error">{fieldErrors.email}</div>
                      )}
                    </div>

                    <div className="mb-3">
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <label className="form-label small fw-semibold mb-0">Password</label>
                        <button
                          type="button"
                          onClick={() => {
                            setResetStep("request");
                            setResetError(null);
                            onSwitchScreen("forgot-password");
                          }}
                          className="btn btn-link p-0 border-0 text-decoration-none"
                          style={{ fontSize: "0.8rem", color: "var(--accent)" }}
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="position-relative">
                        <FaLock
                          size={13}
                          className="position-absolute top-50 translate-middle-y"
                          style={{ left: 13, color: "var(--text-secondary)" }}
                        />
                        <input
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                          }}
                          placeholder="Enter password"
                          className={`pos-input w-100 py-2 ${fieldErrors.password ? "is-invalid" : ""}`}
                          style={{ paddingLeft: 38, paddingRight: 40, fontSize: "0.88rem" }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          className="btn btn-sm border-0 position-absolute top-50 translate-middle-y end-0 me-1"
                          style={{ color: "var(--text-secondary)" }}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                          {showPassword ? <FaEyeSlash size={14} /> : <FaEye size={14} />}
                        </button>
                      </div>
                      {fieldErrors.password && (
                        <div className="pos-field-error">{fieldErrors.password}</div>
                      )}
                    </div>

                    <div className="mb-4">
                      <label className="form-label small fw-semibold">Device Name</label>
                      <input
                        type="text"
                        value={deviceName}
                        onChange={(e) => setDeviceName(e.target.value)}
                        className="pos-input w-100 px-3 py-2"
                        style={{ fontSize: "0.84rem" }}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || loginRetryLeft > 0}
                      className="pos-btn-primary w-100 py-2 mb-3 tabular-nums"
                      style={{ height: 44, fontSize: "0.92rem" }}
                    >
                      {loginRetryLeft > 0
                        ? `Try again in ${formatCountdown(loginRetryLeft)}`
                        : submitting
                        ? "Signing in..."
                        : "Sign in to Counter"}
                    </button>

                    <div className="d-flex justify-content-start align-items-center pt-2 border-top" style={{ borderColor: "var(--border-color)" }}>
                      <button
                        type="button"
                        onClick={() => onSwitchScreen("accept-invite")}
                        className="btn btn-link p-0 border-0 text-decoration-none d-inline-flex align-items-center gap-1"
                        style={{ fontSize: "0.8rem", color: "var(--accent)" }}
                      >
                        <FaUserPlus size={12} />
                        <span>Have an invite token?</span>
                      </button>
                    </div>
                  </form>
                )}

                {screen === "login" && mfaToken && (
                  <form onSubmit={handleVerify2fa}>
                    <button
                      type="button"
                      onClick={() => {
                        setMfaToken(null);
                        setMfaCode("");
                      }}
                      className="btn btn-sm border-0 p-0 d-inline-flex align-items-center gap-2 mb-3"
                      style={{ color: "var(--text-secondary)", fontSize: "0.82rem" }}
                    >
                      <FaArrowLeft size={11} />
                      <span>Back</span>
                    </button>
                    <div className="d-flex align-items-center gap-2 mb-2">
                      <FaShieldAlt size={18} style={{ color: "var(--accent)" }} />
                      <h1 className="h4 fw-bold mb-0">Two-Factor Verification</h1>
                    </div>
                    <p style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                      {useRecoveryCode
                        ? "Enter one of your backup recovery codes."
                        : "Enter the 6-digit code from your authenticator app."}
                    </p>

                    {loginError && (
                      <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.82rem" }}>
                        {loginError}
                      </div>
                    )}

                    {sessionLimitSessions && sessionLimitSessions.length > 0 && (
                      <div className="pos-surface-muted p-3 mb-3">
                        <div className="fw-semibold mb-2" style={{ fontSize: "0.8rem" }}>
                          Choose a device to sign out:
                        </div>
                        <div className="d-flex flex-column gap-2">
                          {sessionLimitSessions.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => handleLoginSubmit(undefined, s.id)}
                              className="pos-btn-icon px-3 py-2 text-start d-flex justify-content-between align-items-center"
                              style={{ fontSize: "0.8rem" }}
                            >
                              <span>{s.device_name || s.id.slice(0, 8)}</span>
                              <span style={{ color: "var(--accent)" }}>Sign out &amp; Login</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mb-3">
                      <input
                        type="text"
                        value={mfaCode}
                        onChange={(e) => setMfaCode(e.target.value)}
                        placeholder={useRecoveryCode ? "Recovery code" : "6-digit code"}
                        className="pos-input w-100 px-3 py-2 tabular-nums"
                        style={{ fontSize: "0.95rem" }}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="pos-btn-primary w-100 py-2 mb-3"
                      style={{ height: 44 }}
                    >
                      {submitting ? "Verifying..." : "Verify & Sign In"}
                    </button>

                    <button
                      type="button"
                      onClick={() => setUseRecoveryCode((v) => !v)}
                      className="btn btn-link p-0 border-0 text-decoration-none"
                      style={{ fontSize: "0.8rem", color: "var(--accent)" }}
                    >
                      {useRecoveryCode ? "Use authenticator code instead" : "Use a recovery code"}
                    </button>
                  </form>
                )}

                {screen === "forgot-password" && (
                  <div>
                    <button
                      type="button"
                      onClick={() => onSwitchScreen("login")}
                      className="btn btn-sm border-0 p-0 d-inline-flex align-items-center gap-2 mb-3"
                      style={{ color: "var(--text-secondary)", fontSize: "0.82rem" }}
                    >
                      <FaArrowLeft size={11} />
                      <span>Back to Sign In</span>
                    </button>

                    {resetStep === "request" && (
                      <form onSubmit={handleRequestReset}>
                        <h1 className="h4 fw-bold mb-1">Reset your password</h1>
                        <p className="mb-3" style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                          Choose email reset link or SMS/WhatsApp OTP.
                        </p>

                        <div className="pos-surface-muted p-1 d-grid mb-3" style={{ gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                          <button
                            type="button"
                            onClick={() => setResetChannel("email")}
                            className="btn btn-sm border-0 py-1 fw-medium"
                            style={{
                              borderRadius: 6,
                              background: resetChannel === "email" ? "var(--bg-surface)" : "transparent",
                              color: resetChannel === "email" ? "var(--text-primary)" : "var(--text-secondary)",
                            }}
                          >
                            Email Link
                          </button>
                          <button
                            type="button"
                            onClick={handleLoadOtpChannels}
                            className="btn btn-sm border-0 py-1 fw-medium"
                            style={{
                              borderRadius: 6,
                              background: resetChannel === "otp" ? "var(--bg-surface)" : "transparent",
                              color: resetChannel === "otp" ? "var(--text-primary)" : "var(--text-secondary)",
                            }}
                          >
                            Phone OTP
                          </button>
                        </div>

                        {resetError && (
                          <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.82rem" }}>
                            {resetError}
                          </div>
                        )}

                        {resetChannel === "email" ? (
                          <div className="mb-4">
                            <label className="form-label small fw-semibold">Work Email</label>
                            <div className="position-relative">
                              <FaEnvelope
                                size={13}
                                className="position-absolute top-50 translate-middle-y"
                                style={{ left: 13, color: "var(--text-secondary)" }}
                              />
                              <input
                                type="email"
                                value={resetEmail}
                                onChange={(e) => {
                                  setResetEmail(e.target.value);
                                  if (fieldErrors.resetEmail) setFieldErrors((p) => ({ ...p, resetEmail: undefined }));
                                }}
                                placeholder="owner@demo.local"
                                className={`pos-input w-100 py-2 pe-3 ${fieldErrors.resetEmail ? "is-invalid" : ""}`}
                                style={{ paddingLeft: 38, fontSize: "0.88rem" }}
                              />
                            </div>
                            {fieldErrors.resetEmail && (
                              <div className="pos-field-error">{fieldErrors.resetEmail}</div>
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="mb-3">
                              <label className="form-label small fw-semibold">Phone Number</label>
                              <div className="position-relative">
                                <FaMobileAlt
                                  size={13}
                                  className="position-absolute top-50 translate-middle-y"
                                  style={{ left: 13, color: "var(--text-secondary)" }}
                                />
                                <input
                                  type="tel"
                                  value={resetPhone}
                                  onChange={(e) => {
                                    setResetPhone(e.target.value);
                                    if (fieldErrors.resetPhone) setFieldErrors((p) => ({ ...p, resetPhone: undefined }));
                                  }}
                                  placeholder="+91 98450 23190"
                                  className={`pos-input w-100 py-2 pe-3 tabular-nums ${fieldErrors.resetPhone ? "is-invalid" : ""}`}
                                  style={{ paddingLeft: 38, fontSize: "0.88rem" }}
                                />
                              </div>
                              {fieldErrors.resetPhone && (
                                <div className="pos-field-error">{fieldErrors.resetPhone}</div>
                              )}
                            </div>
                            <div className="mb-4">
                              <label className="form-label small fw-semibold">Channel</label>
                              <div className="d-flex gap-2">
                                {availableChannels.map((ch) => (
                                  <button
                                    key={ch}
                                    type="button"
                                    onClick={() => setOtpChannel(ch)}
                                    className={`pos-pill text-uppercase ${otpChannel === ch ? "active" : ""}`}
                                  >
                                    {ch}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </>
                        )}

                        <button
                          type="submit"
                          disabled={submitting}
                          className="pos-btn-primary w-100 py-2"
                          style={{ height: 44 }}
                        >
                          {submitting ? "Sending..." : resetChannel === "email" ? "Send Reset Link" : "Send OTP"}
                        </button>
                      </form>
                    )}

                    {resetStep === "verify" && (
                      <form onSubmit={handleVerifyReset}>
                        <h1 className="h4 fw-bold mb-1">Set New Password</h1>
                        <p className="mb-3" style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                          Enter the {resetChannel === "email" ? "reset token from your email" : "6-digit OTP"} and choose a new password.
                        </p>

                        {resetChannel === "otp" && (
                          <div className="pos-surface-muted p-2 px-3 mb-3 d-flex justify-content-between align-items-center tabular-nums" style={{ fontSize: "0.78rem" }}>
                            <span>
                              Sent to <strong>{otpSentTo || resetPhone}</strong> ·{" "}
                              {otpExpiresLeft > 0
                                ? `Expires in ${formatCountdown(otpExpiresLeft)}`
                                : "Expired"}
                            </span>
                            <button
                              type="button"
                              disabled={otpResendLeft > 0 || submitting}
                              onClick={() => void handleRequestReset()}
                              className="btn btn-link p-0 border-0 text-decoration-none fw-semibold tabular-nums"
                              style={{ fontSize: "0.78rem", color: "var(--accent)" }}
                            >
                              {otpResendLeft > 0 ? `Resend in ${otpResendLeft}s` : "Resend OTP"}
                            </button>
                          </div>
                        )}

                        {resetError && (
                          <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.82rem" }}>
                            {resetError}
                          </div>
                        )}

                        <div className="mb-3">
                          <label className="form-label small fw-semibold">
                            {resetChannel === "email" ? "Reset Token" : "6-Digit OTP"}
                          </label>
                          <div className="position-relative">
                            <FaKey
                              size={13}
                              className="position-absolute top-50 translate-middle-y"
                              style={{ left: 13, color: "var(--text-secondary)" }}
                            />
                            <input
                              type="text"
                              value={otpOrToken}
                              onChange={(e) => {
                                setOtpOrToken(e.target.value);
                                if (fieldErrors.otpOrToken) setFieldErrors((p) => ({ ...p, otpOrToken: undefined }));
                              }}
                              className={`pos-input w-100 py-2 pe-3 tabular-nums ${fieldErrors.otpOrToken ? "is-invalid" : ""}`}
                              style={{ paddingLeft: 38, fontSize: "0.88rem" }}
                            />
                          </div>
                          {fieldErrors.otpOrToken && (
                            <div className="pos-field-error">{fieldErrors.otpOrToken}</div>
                          )}
                        </div>

                        <div className="mb-3">
                          <label className="form-label small fw-semibold">New Password</label>
                          <PasswordInput
                            value={newPassword}
                            onChange={(e) => {
                              setNewPassword(e.target.value);
                              if (fieldErrors.newPassword) setFieldErrors((p) => ({ ...p, newPassword: undefined }));
                            }}
                            placeholder="Minimum 8 characters"
                            isInvalid={Boolean(fieldErrors.newPassword)}
                            style={{ fontSize: "0.88rem" }}
                          />
                          {fieldErrors.newPassword && (
                            <div className="pos-field-error">{fieldErrors.newPassword}</div>
                          )}
                        </div>

                        <div className="mb-4">
                          <label className="form-label small fw-semibold">Confirm Password</label>
                          <PasswordInput
                            value={confirmPassword}
                            onChange={(e) => {
                              setConfirmPassword(e.target.value);
                              if (fieldErrors.confirmPassword) setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
                            }}
                            placeholder="Re-enter new password"
                            isInvalid={Boolean(fieldErrors.confirmPassword)}
                            style={{ fontSize: "0.88rem" }}
                          />
                          {fieldErrors.confirmPassword && (
                            <div className="pos-field-error">{fieldErrors.confirmPassword}</div>
                          )}
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="pos-btn-primary w-100 py-2"
                          style={{ height: 44 }}
                        >
                          {submitting ? "Updating..." : "Reset Password"}
                        </button>
                      </form>
                    )}

                    {resetStep === "done" && (
                      <div className="text-center py-3">
                        <FaCheckCircle size={40} style={{ color: "#22c55e" }} className="mb-3" />
                        <h2 className="h5 fw-bold mb-2">Password Updated</h2>
                        <p className="mb-4" style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                          Your password has been reset. You can now sign in.
                        </p>
                        <button
                          type="button"
                          onClick={() => onSwitchScreen("login")}
                          className="pos-btn-primary w-100 py-2"
                          style={{ height: 44 }}
                        >
                          Return to Sign In
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {screen === "accept-invite" && (
                  <div>
                    <button
                      type="button"
                      onClick={() => onSwitchScreen("login")}
                      className="btn btn-sm border-0 p-0 d-inline-flex align-items-center gap-2 mb-3"
                      style={{ color: "var(--text-secondary)", fontSize: "0.82rem" }}
                    >
                      <FaArrowLeft size={11} />
                      <span>Back to Sign In</span>
                    </button>

                    <h1 className="h4 fw-bold mb-1">Accept Staff Invite</h1>
                    <p className="mb-3" style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                      Activate your account with an invitation token.
                    </p>

                    {inviteError && (
                      <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.82rem" }}>
                        {inviteError}
                      </div>
                    )}

                    {!inviteInfo ? (
                      <form onSubmit={handleLookupInvite}>
                        <div className="mb-3">
                          <label className="form-label small fw-semibold">Invite Token</label>
                          <input
                            type="text"
                            value={inviteToken}
                            onChange={(e) => setInviteToken(e.target.value)}
                            placeholder="Paste invite token"
                            className="pos-input w-100 px-3 py-2"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={submitting}
                          className="pos-btn-primary w-100 py-2"
                          style={{ height: 44 }}
                        >
                          {submitting ? "Checking..." : "Lookup Invite"}
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleAcceptInvite}>
                        <div className="pos-surface-muted p-3 mb-3" style={{ fontSize: "0.82rem" }}>
                          <div><strong>Email:</strong> {inviteInfo.email}</div>
                          {inviteInfo.role_name && <div><strong>Role:</strong> {inviteInfo.role_name}</div>}
                        </div>
                        <div className="mb-3">
                          <label className="form-label small fw-semibold">Your Name</label>
                          <input
                            type="text"
                            value={inviteName}
                            onChange={(e) => setInviteName(e.target.value)}
                            className="pos-input w-100 px-3 py-2"
                          />
                        </div>
                        <div className="mb-4">
                          <label className="form-label small fw-semibold">Create Password</label>
                          <PasswordInput
                            value={invitePassword}
                            onChange={(e) => setInvitePassword(e.target.value)}
                            placeholder="Minimum 8 characters"
                            isInvalid={Boolean(fieldErrors.invitePassword)}
                          />
                          {fieldErrors.invitePassword && (
                            <div className="pos-field-error">{fieldErrors.invitePassword}</div>
                          )}
                        </div>
                        <button
                          type="submit"
                          disabled={submitting}
                          className="pos-btn-primary w-100 py-2"
                          style={{ height: 44 }}
                        >
                          {submitting ? "Activating..." : "Accept & Sign In"}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
      </main>
    </div>
  );
}
