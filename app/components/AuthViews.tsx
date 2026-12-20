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
} from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { authApi } from "../lib/api/authApi";
import AuthShell from "./AuthShell";
import Modal from "./ui/Modal";
import Button from "./ui/Button";
import PasswordInput from "./PasswordInput";
import TerminalPinView from "./TerminalPinView";
import { OtpChannel } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import { BRAND_NAME } from "../lib/brand";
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
  screen: "login" | "forgot-password" | "accept-invite" | "terminal-pin";
  onSwitchScreen: (screen: "login" | "forgot-password" | "accept-invite" | "terminal-pin") => void;
  onLoginSuccess: () => void;
}

interface SessionLimitItem {
  id: string;
  device_name?: string | null;
  device_kind?: string | null;
  last_active_at?: string | null;
  ip?: string | null;
  ip_address?: string | null;
}

function getDefaultDeviceName(): string {
  if (typeof navigator === "undefined") return "Web Console";
  const ua = navigator.userAgent;
  const browser = ua.includes("Edg/")
    ? "Edge"
    : ua.includes("Chrome/")
    ? "Chrome"
    : ua.includes("Firefox/")
    ? "Firefox"
    : ua.includes("Safari/")
    ? "Safari"
    : "Browser";
  const os = ua.includes("Windows")
    ? "Windows"
    : ua.includes("Mac OS")
    ? "Mac"
    : ua.includes("Linux")
    ? "Linux"
    : ua.includes("Android")
    ? "Android"
    : ua.includes("iPhone") || ua.includes("iPad")
    ? "iOS"
    : "Desktop";
  return `${browser} on ${os}`.slice(0, 80);
}

function mapDetailsToFieldErrors(
  details: unknown,
  pathAliases: Record<string, string> = {}
): { fieldErrors: ValidationErrors; unmapped: string[] } {
  const fieldErrors: ValidationErrors = {};
  const unmapped: string[] = [];
  if (!Array.isArray(details)) return { fieldErrors, unmapped };
  for (const item of details) {
    if (!item || typeof item !== "object") continue;
    const rawPath = String((item as { path?: string }).path || "");
    const message = String((item as { message?: string }).message || "");
    if (!message) continue;
    const cleanKey = rawPath.replace(/^body\./, "");
    const targetKey = pathAliases[cleanKey] || cleanKey;
    if (targetKey && !fieldErrors[targetKey]) {
      fieldErrors[targetKey] = message;
    } else if (!targetKey) {
      unmapped.push(message);
    }
  }
  return { fieldErrors, unmapped };
}

export default function AuthViews({
  screen,
  onSwitchScreen,
  onLoginSuccess,
}: AuthViewsProps) {
  const { login, verify2FA, refreshUser, sessionRevokedMessage, clearSessionRevokedMessage } = useAuth();
  const toast = useToast();
  const [fieldErrors, setFieldErrors] = useState<ValidationErrors>({});

  // Login & 2FA state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [deviceName, setDeviceName] = useState(() => getDefaultDeviceName());
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginRetryLeft, setLoginRetryLeft] = useState(0);
  const [sessionLimitSessions, setSessionLimitSessions] = useState<
    SessionLimitItem[] | null
  >(null);
  const [selectedSignOutSessionId, setSelectedSignOutSessionId] = useState<string>("");

  // Forgot password state
  const [resetChannel, setResetChannel] = useState<"email" | "otp">("email");
  const [resetEmail, setResetEmail] = useState("");
  const [resetPhone, setResetPhone] = useState("");
  const [otpChannel, setOtpChannel] = useState<OtpChannel>("sms");
  const [availableChannels, setAvailableChannels] = useState<OtpChannel[]>(["sms", "whatsapp"]);
  const [resetStep, setResetStep] = useState<"request" | "code" | "password" | "done">("request");
  const [resetToken, setResetToken] = useState("");
  const [mailSentOpen, setMailSentOpen] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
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
        setResetToken(resetTok || genericTok || "");
        setResetChannel("email");
        setResetStep("password");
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
      device_name:
        deviceName.trim().length > 80
          ? "Device name must be 80 characters or fewer."
          : undefined,
    };
    setFieldErrors(errs);
    if (hasErrors(errs)) {
      setLoginError("Please fix the highlighted fields.");
      return;
    }
    setSubmitting(true);
    setLoginError(null);
    setSessionLimitSessions(null);
    setSelectedSignOutSessionId("");
    try {
      const res = await login({
        email: email.trim(),
        password,
        device_name: deviceName.trim() || undefined,
        sign_out_session_id: signOutSessionId,
      });
      if (res.mfa_required && res.mfa_token) {
        setMfaToken(res.mfa_token);
        setMfaCode("");
        setUseRecoveryCode(false);
        setFieldErrors({});
        toast.success("2FA verification required.");
      } else {
        toast.success("Signed in successfully.");
        onLoginSuccess();
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "SESSION_LIMIT_REACHED") {
        const details = err.details as {
          sessions?: SessionLimitItem[];
        } | null;
        const sessions = details?.sessions || [];
        setSessionLimitSessions(sessions);
        setSelectedSignOutSessionId(sessions[0]?.id || "");
        setLoginError(err.message);
        toast.error(err.message);
      } else if (err instanceof ApiError && err.status === 429) {
        const details = err.details as { retry_after_seconds?: number } | null;
        const retrySec = Number(details?.retry_after_seconds || 60);
        setLoginRetryLeft(retrySec);
        setLoginError(err.message);
        toast.error(err.message);
      } else if (err instanceof ApiError && err.status === 400) {
        const mapped = mapDetailsToFieldErrors(err.details);
        if (Object.keys(mapped.fieldErrors).length > 0) {
          setFieldErrors(mapped.fieldErrors);
        }
        setLoginError(
          mapped.unmapped.length > 0 ? mapped.unmapped.join(" ") : err.message
        );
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

  const handleVerify2fa = async (
    e?: React.FormEvent,
    signOutSessionId?: string
  ) => {
    if (e) e.preventDefault();
    const trimmedCode = mfaCode.trim();
    const digitsOnly = trimmedCode.replace(/[\s-]/g, "");
    const codeErr = signOutSessionId
      ? undefined
      : useRecoveryCode
      ? trimmedCode.length < 10 || trimmedCode.length > 14
        ? "Recovery code must be 10 to 14 characters."
        : undefined
      : !/^\d{6}$/.test(digitsOnly)
      ? "Enter a valid 6-digit code."
      : undefined;

    setFieldErrors({ mfaCode: codeErr });
    if (!mfaToken || codeErr) {
      setLoginError(codeErr || "Enter your 2FA code or recovery code.");
      return;
    }
    setSubmitting(true);
    setLoginError(null);
    setSessionLimitSessions(null);
    setSelectedSignOutSessionId("");
    try {
      await verify2FA({
        mfa_token: mfaToken,
        ...(useRecoveryCode
          ? { recovery_code: trimmedCode }
          : { code: trimmedCode }),
        sign_out_session_id: signOutSessionId,
      });
      setMfaToken(null);
      setMfaCode("");
      toast.success("2FA verified. Signed in.");
      onLoginSuccess();
    } catch (err) {
      if (err instanceof ApiError && err.code === "MFA_TOKEN_INVALID") {
        setMfaToken(null);
        setMfaCode("");
        setLoginError(err.message);
        toast.error(err.message);
      } else if (err instanceof ApiError && err.code === "SESSION_LIMIT_REACHED") {
        const details = err.details as { sessions?: SessionLimitItem[] } | null;
        const sessions = details?.sessions || [];
        setSessionLimitSessions(sessions);
        setSelectedSignOutSessionId(sessions[0]?.id || "");
        setLoginError(err.message);
        toast.error(err.message);
      } else if (err instanceof ApiError && err.status === 429) {
        const details = err.details as { retry_after_seconds?: number } | null;
        const retrySec = Number(details?.retry_after_seconds || 60);
        setLoginRetryLeft(retrySec);
        setLoginError(err.message);
        toast.error(err.message);
      } else if (err instanceof ApiError && err.code === "MFA_CODE_INVALID") {
        setFieldErrors({
          mfaCode: `${err.message} Check the phone time, try the next code.`,
        });
        toast.error(err.message);
      } else if (err instanceof ApiError && err.status === 400) {
        const mapped = mapDetailsToFieldErrors(err.details, {
          code: "mfaCode",
          recovery_code: "mfaCode",
        });
        if (Object.keys(mapped.fieldErrors).length > 0) {
          setFieldErrors(mapped.fieldErrors);
        } else {
          setLoginError(err.message);
        }
        toast.error(err.message);
      } else {
        const msg = err instanceof ApiError ? err.message : "Invalid 2FA code.";
        setLoginError(msg);
        toast.error(msg);
      }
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
        setMailSentOpen(true);
        return;
      } else {
        const res = await authApi.requestOtp({
          phone: resetPhone.trim(),
          channel: otpChannel,
        });
        setOtpSentTo(res.sent_to || resetPhone.trim());
        setOtpExpiresLeft(res.expires_in ?? 600);
        setOtpResendLeft(res.resend_after_seconds ?? 30);
        setDevCode(res.dev_code ?? null);
        setOtpOrToken("");
        toast.success(`Code sent to ${res.sent_to || resetPhone.trim()}.`);
      }
      setResetStep("code");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Request failed.";
      setResetError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  /** Step 1 of the phone way: check the 6-digit code. */
  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateOtp(otpOrToken, "Code");
    setFieldErrors({ otpOrToken: err });
    if (err) {
      setResetError(err);
      return;
    }
    setSubmitting(true);
    setResetError(null);
    try {
      const verified = await authApi.verifyOtp({ phone: resetPhone.trim(), code: otpOrToken.trim() });
      const token = verified.reset_token || verified.token;
      if (!token) throw new Error("This code could not be checked. Please ask for a new one.");
      setResetToken(token);
      setResetStep("password");
    } catch (err2) {
      const msg = err2 instanceof Error ? err2.message : "That code is not right.";
      setResetError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  /** Last step (both ways): choose the new password. */
  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: ValidationErrors = {
      newPassword: validatePassword(newPassword, { minLength: 8, label: "New password" }),
      confirmPassword: confirmPassword !== newPassword ? "Passwords do not match." : undefined,
    };
    setFieldErrors(errs);
    if (hasErrors(errs)) {
      setResetError("Please fix the highlighted fields.");
      return;
    }
    setSubmitting(true);
    setResetError(null);
    try {
      await authApi.resetPassword({ token: resetToken, new_password: newPassword });
      setResetStep("done");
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
      toast.success("Account activated! Welcome to Funova.");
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
    <AuthShell width={screen === "accept-invite" || screen === "forgot-password" ? 460 : 420}>
                {screen === "login" && !mfaToken && (
                  <form onSubmit={handleLoginSubmit} noValidate>
                    <h1 className="fw-bold mb-1" style={{ fontSize: "1.75rem", letterSpacing: "-0.01em" }}>Welcome back</h1>
                    <p
                      className="mb-4"
                      style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}
                    >
                      Sign in to {BRAND_NAME} with your work email and password.
                    </p>

                    {sessionRevokedMessage && (
                      <div
                        className="alert alert-warning d-flex align-items-start justify-content-between gap-2 py-2 px-3 mb-3"
                        style={{ fontSize: "0.82rem" }}
                        role="alert"
                      >
                        <span>{sessionRevokedMessage}</span>
                        <button
                          type="button"
                          className="btn-close btn-close-sm"
                          aria-label="Dismiss"
                          onClick={clearSessionRevokedMessage}
                        />
                      </div>
                    )}

                    {loginError && (
                      <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.82rem" }}>
                        {loginError}
                      </div>
                    )}

                    {sessionLimitSessions && sessionLimitSessions.length > 0 && (
                      <div className="pos-surface-muted p-3 mb-3">
                        <div className="fw-semibold mb-2" style={{ fontSize: "0.82rem" }}>
                          Signed-in devices — select one to sign out:
                        </div>
                        <div className="d-flex flex-column gap-2 mb-3">
                          {sessionLimitSessions.map((s) => (
                            <label
                              key={s.id}
                              className="d-flex align-items-start gap-2 p-2 rounded-2 border bg-white"
                              style={{
                                fontSize: "0.8rem",
                                cursor: "pointer",
                                borderColor:
                                  selectedSignOutSessionId === s.id
                                    ? "var(--accent)"
                                    : "var(--border-color)",
                              }}
                            >
                              <input
                                type="radio"
                                name="sign_out_session_login"
                                value={s.id}
                                checked={selectedSignOutSessionId === s.id}
                                onChange={() => setSelectedSignOutSessionId(s.id)}
                                className="mt-1"
                              />
                              <div className="flex-grow-1">
                                <div className="fw-semibold">
                                  {s.device_name || "Unnamed device"}
                                  {s.device_kind ? ` (${s.device_kind})` : ""}
                                </div>
                                <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                                  {s.last_active_at
                                    ? `Last active: ${new Date(s.last_active_at).toLocaleString()}`
                                    : "Active session"}
                                  {(s.ip || s.ip_address) ? ` · IP: ${s.ip || s.ip_address}` : ""}
                                </div>
                              </div>
                            </label>
                          ))}
                        </div>
                        <button
                          type="button"
                          disabled={submitting || !selectedSignOutSessionId}
                          onClick={() => handleLoginSubmit(undefined, selectedSignOutSessionId)}
                          className="pos-btn-forest w-100 py-2"
                          style={{ fontSize: "0.82rem" }}
                        >
                          {submitting ? "Signing out device..." : "Sign that device out and continue"}
                        </button>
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

                    <details className="mb-4 fv-device-details">
                      <summary style={{ fontSize: "0.8rem", color: "var(--text-secondary)", cursor: "pointer" }}>
                        Signing in as <strong suppressHydrationWarning>{deviceName.trim() || "this device"}</strong> — change
                      </summary>
                      <div className="mt-2">
                      <label className="form-label small fw-semibold">Device Name</label>
                      <input
                        type="text"
                        maxLength={80}
                        value={deviceName}
                        onChange={(e) => {
                          setDeviceName(e.target.value);
                          if (fieldErrors.device_name) {
                            setFieldErrors((p) => ({ ...p, device_name: undefined }));
                          }
                        }}
                        placeholder="e.g. Chrome on Windows"
                        className={`pos-input w-100 px-3 py-2 ${fieldErrors.device_name ? "is-invalid" : ""}`}
                        style={{ fontSize: "0.84rem" }}
                      />
                      {fieldErrors.device_name && (
                        <div className="pos-field-error">{fieldErrors.device_name}</div>
                      )}
                    </div>
                    </details>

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
                        : "Sign in"}
                    </button>

                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-2 border-top" style={{ borderColor: "var(--border-color)" }}>
                      <button
                        type="button"
                        onClick={() => onSwitchScreen("accept-invite")}
                        className="btn btn-link p-0 border-0 text-decoration-none d-inline-flex align-items-center gap-1"
                        style={{ fontSize: "0.8rem", color: "var(--accent)" }}
                      >
                        <FaUserPlus size={12} />
                        <span>Have an invite token?</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSwitchScreen("terminal-pin")}
                        className="btn btn-link p-0 border-0 text-decoration-none d-inline-flex align-items-center gap-1 fw-semibold"
                        style={{ fontSize: "0.8rem", color: "var(--accent)" }}
                      >
                        <FaKey size={11} />
                        <span>Terminal / PIN Sign-In</span>
                      </button>
                    </div>
                  </form>
                )}

                {screen === "terminal-pin" && (
                  <TerminalPinView
                    onBackToEmailLogin={() => onSwitchScreen("login")}
                    onPinLoginSuccess={onLoginSuccess}
                  />
                )}

                {screen === "login" && mfaToken && (
                  <form onSubmit={(e) => handleVerify2fa(e)} noValidate>
                    <button
                      type="button"
                      onClick={() => {
                        setMfaToken(null);
                        setMfaCode("");
                        setUseRecoveryCode(false);
                        setLoginError(null);
                        setFieldErrors({});
                        setSessionLimitSessions(null);
                      }}
                      className="btn btn-sm border-0 p-0 d-inline-flex align-items-center gap-2 mb-3"
                      style={{ color: "var(--text-secondary)", fontSize: "0.82rem" }}
                    >
                      <FaArrowLeft size={11} />
                      <span>Start again</span>
                    </button>
                    <div className="d-flex align-items-center gap-2 mb-2">
                      <FaShieldAlt size={18} style={{ color: "var(--accent)" }} />
                      <h1 className="h4 fw-bold mb-0">Two-Factor Verification</h1>
                    </div>
                    <p style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                      {useRecoveryCode
                        ? "Enter one of your one-time recovery codes (10 to 14 characters)."
                        : "Enter the 6-digit code from your authenticator app."}
                    </p>

                    {sessionRevokedMessage && (
                      <div
                        className="alert alert-warning d-flex align-items-start justify-content-between gap-2 py-2 px-3 mb-3"
                        style={{ fontSize: "0.82rem" }}
                        role="alert"
                      >
                        <span>{sessionRevokedMessage}</span>
                        <button
                          type="button"
                          className="btn-close btn-close-sm"
                          aria-label="Dismiss"
                          onClick={clearSessionRevokedMessage}
                        />
                      </div>
                    )}

                    {loginError && (
                      <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.82rem" }}>
                        {loginError}
                      </div>
                    )}

                    {sessionLimitSessions && sessionLimitSessions.length > 0 && (
                      <div className="pos-surface-muted p-3 mb-3">
                        <div className="fw-semibold mb-2" style={{ fontSize: "0.82rem" }}>
                          Signed-in devices — select one to sign out:
                        </div>
                        <div className="d-flex flex-column gap-2 mb-3">
                          {sessionLimitSessions.map((s) => (
                            <label
                              key={s.id}
                              className="d-flex align-items-start gap-2 p-2 rounded-2 border bg-white"
                              style={{
                                fontSize: "0.8rem",
                                cursor: "pointer",
                                borderColor:
                                  selectedSignOutSessionId === s.id
                                    ? "var(--accent)"
                                    : "var(--border-color)",
                              }}
                            >
                              <input
                                type="radio"
                                name="sign_out_session_2fa"
                                value={s.id}
                                checked={selectedSignOutSessionId === s.id}
                                onChange={() => setSelectedSignOutSessionId(s.id)}
                                className="mt-1"
                              />
                              <div className="flex-grow-1">
                                <div className="fw-semibold">
                                  {s.device_name || "Unnamed device"}
                                  {s.device_kind ? ` (${s.device_kind})` : ""}
                                </div>
                                <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                                  {s.last_active_at
                                    ? `Last active: ${new Date(s.last_active_at).toLocaleString()}`
                                    : "Active session"}
                                  {(s.ip || s.ip_address) ? ` · IP: ${s.ip || s.ip_address}` : ""}
                                </div>
                              </div>
                            </label>
                          ))}
                        </div>
                        <button
                          type="button"
                          disabled={submitting || !selectedSignOutSessionId}
                          onClick={() => handleVerify2fa(undefined, selectedSignOutSessionId)}
                          className="pos-btn-forest w-100 py-2"
                          style={{ fontSize: "0.82rem" }}
                        >
                          {submitting ? "Signing out device..." : "Sign that device out and continue"}
                        </button>
                      </div>
                    )}

                    <div className="mb-3">
                      <label className="form-label small fw-semibold">
                        {useRecoveryCode ? "Recovery Code" : "6-Digit Code"}
                      </label>
                      <input
                        type="text"
                        autoFocus
                        inputMode={useRecoveryCode ? "text" : "numeric"}
                        value={mfaCode}
                        onChange={(e) => {
                          setMfaCode(e.target.value);
                          if (fieldErrors.mfaCode) {
                            setFieldErrors((p) => ({ ...p, mfaCode: undefined }));
                          }
                        }}
                        placeholder={useRecoveryCode ? "e.g. K7QM2-4TXD9" : "123 456"}
                        className={`pos-input w-100 px-3 py-2 tabular-nums ${fieldErrors.mfaCode ? "is-invalid" : ""}`}
                        style={{ fontSize: "0.95rem", letterSpacing: "0.06em" }}
                      />
                      {fieldErrors.mfaCode && (
                        <div className="pos-field-error">{fieldErrors.mfaCode}</div>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || loginRetryLeft > 0}
                      className="pos-btn-primary w-100 py-2 mb-3 tabular-nums"
                      style={{ height: 44 }}
                    >
                      {loginRetryLeft > 0
                        ? `Try again in ${formatCountdown(loginRetryLeft)}`
                        : submitting
                        ? "Verifying..."
                        : "Verify & Sign In"}
                    </button>

                    <div className="d-flex justify-content-between align-items-center">
                      <button
                        type="button"
                        onClick={() => {
                          setUseRecoveryCode((v) => !v);
                          setMfaCode("");
                          setFieldErrors({});
                          setLoginError(null);
                        }}
                        className="btn btn-link p-0 border-0 text-decoration-none"
                        style={{ fontSize: "0.8rem", color: "var(--accent)" }}
                      >
                        {useRecoveryCode ? "Use authenticator code instead" : "Use a recovery code instead"}
                      </button>
                    </div>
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

                    {resetStep === "code" && (
                      <form onSubmit={handleVerifyCode} className="fv-reset-step">
                        <div className="fv-step-dots" aria-hidden>
                          <span className="on" /><span className="on" /><span />
                        </div>
                        <h1 className="h4 fw-bold mb-1">Enter the code</h1>
                        <p className="mb-3" style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                          We sent a 6-digit code to <strong>{otpSentTo || resetPhone}</strong>
                          {otpChannel === "whatsapp" ? " on WhatsApp" : " by SMS"}.
                        </p>

                        {devCode && (
                          <div className="fv-devcode" role="note">
                            <span className="fv-devcode-tag">Test mode</span>
                            <span>Your code is</span>
                            <strong className="tabular-nums">{devCode}</strong>
                            <button type="button" className="fv-devcode-fill" onClick={() => setOtpOrToken(devCode)}>
                              Fill it in
                            </button>
                          </div>
                        )}

                        {resetError && (
                          <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.82rem" }}>
                            {resetError}
                          </div>
                        )}

                        <label className="form-label small fw-semibold" htmlFor="reset-otp">6-digit code</label>
                        <input
                          id="reset-otp"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          value={otpOrToken}
                          onChange={(e) => {
                            setOtpOrToken(e.target.value.replace(/\D/g, "").slice(0, 6));
                            if (fieldErrors.otpOrToken) setFieldErrors((p) => ({ ...p, otpOrToken: undefined }));
                          }}
                          placeholder="••••••"
                          className={`pos-input w-100 fv-otp-input tabular-nums ${fieldErrors.otpOrToken ? "is-invalid" : ""}`}
                        />
                        {fieldErrors.otpOrToken && <div className="pos-field-error">{fieldErrors.otpOrToken}</div>}

                        <div className="d-flex justify-content-between align-items-center mt-2 mb-3 tabular-nums" style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                          <span>{otpExpiresLeft > 0 ? `Code valid for ${formatCountdown(otpExpiresLeft)}` : "This code has expired"}</span>
                          <button
                            type="button"
                            disabled={otpResendLeft > 0 || submitting}
                            onClick={() => void handleRequestReset()}
                            className="btn btn-link p-0 border-0 text-decoration-none fw-semibold"
                            style={{ fontSize: "0.78rem", color: "var(--accent)" }}
                          >
                            {otpResendLeft > 0 ? `Send again in ${otpResendLeft}s` : "Send a new code"}
                          </button>
                        </div>

                        <button type="submit" disabled={submitting || otpOrToken.length !== 6} className="pos-btn-primary w-100 py-2" style={{ height: 44 }}>
                          {submitting ? "Checking..." : "Verify code"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-link w-100 mt-2 text-decoration-none"
                          style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}
                          onClick={() => { setResetStep("request"); setResetError(null); setDevCode(null); }}
                        >
                          Use a different number
                        </button>
                      </form>
                    )}

                    {resetStep === "password" && (
                      <form onSubmit={handleSetPassword} className="fv-reset-step">
                        <div className="fv-step-dots" aria-hidden>
                          <span className="on" /><span className="on" /><span className="on" />
                        </div>
                        <h1 className="h4 fw-bold mb-1">Choose a new password</h1>
                        <p className="mb-3" style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                          {resetChannel === "otp" ? "Code verified. " : ""}Pick a password you have not used before. You will be signed out on all other devices.
                        </p>
                        {resetError && (
                          <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "0.82rem" }}>
                            {resetError}
                          </div>
                        )}
                        <div className="mb-3">
                          <label className="form-label small fw-semibold">New password</label>
                          <PasswordInput
                            value={newPassword}
                            onChange={(e) => {
                              setNewPassword(e.target.value);
                              if (fieldErrors.newPassword) setFieldErrors((p) => ({ ...p, newPassword: undefined }));
                            }}
                            placeholder="At least 8 characters"
                            isInvalid={Boolean(fieldErrors.newPassword)}
                            style={{ fontSize: "0.88rem" }}
                          />
                          {fieldErrors.newPassword && <div className="pos-field-error">{fieldErrors.newPassword}</div>}
                        </div>
                        <div className="mb-4">
                          <label className="form-label small fw-semibold">Type it again</label>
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
                          {fieldErrors.confirmPassword && <div className="pos-field-error">{fieldErrors.confirmPassword}</div>}
                        </div>
                        <button type="submit" disabled={submitting} className="pos-btn-primary w-100 py-2" style={{ height: 44 }}>
                          {submitting ? "Saving..." : "Save new password"}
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
      <Modal
        open={mailSentOpen}
        onClose={() => setMailSentOpen(false)}
        title="Check your email"
        size="sm"
        icon={<FaEnvelope />}
        footer={
          <Button
            onClick={() => {
              setMailSentOpen(false);
              setResetStep("request");
              onSwitchScreen("login");
            }}
          >
            Back to sign in
          </Button>
        }
      >
        <div className="fv-mailsent">
          <div className="fv-mailsent-art" aria-hidden>
            <FaEnvelope size={26} />
          </div>
          <p className="mb-2">
            If <strong>{resetEmail.trim()}</strong> belongs to an account, we have sent a link to choose a new password.
          </p>
          <p className="mb-0" style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
            Open the email, tap the button, set your password, then come back here and sign in. The link works for a short time only. Nothing in your inbox? Look in spam.
          </p>
        </div>
      </Modal>
    </AuthShell>
  );
}
