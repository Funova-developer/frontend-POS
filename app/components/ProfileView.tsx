"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FaCheckCircle,
  FaDesktop,
  FaEnvelope,
  FaKey,
  FaMobileAlt,
  FaShieldAlt,
  FaSignOutAlt,
  FaTrash,
} from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { authApi } from "../lib/api/authApi";
import {
  formatUserRoles,
  OtpChannel,
  PendingEmailChange,
  TwoFactorSetupResponse,
  TwoFactorStatus,
  UserSession,
} from "../lib/api/types";
import { ApiError } from "../lib/apiClient";

interface ProfileViewProps {
  onSignOut: () => void;
}

export default function ProfileView({
  onSignOut,
}: ProfileViewProps) {
  const { user, isAuthenticated, logoutAll, refreshUser } = useAuth();

  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Password & PIN
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [newPin, setNewPin] = useState("");
  const [pinPwd, setPinPwd] = useState("");

  // Email change
  const [pendingEmail, setPendingEmail] = useState<PendingEmailChange | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [emailPwd, setEmailPwd] = useState("");
  const [emailToken, setEmailToken] = useState("");

  // Phone verification
  const [verifyPhoneInput, setVerifyPhoneInput] = useState(phone || "");
  const [phoneChannel, setPhoneChannel] = useState<OtpChannel>("sms");
  const [phoneOtp, setPhoneOtp] = useState("");
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);

  // 2FA
  const [twoFa, setTwoFa] = useState<TwoFactorStatus>({ enabled: Boolean(user?.mfa_enabled) });
  const [twoFaSetup, setTwoFaSetup] = useState<TwoFactorSetupResponse | null>(null);
  const [twoFaPwd, setTwoFaPwd] = useState("");
  const [twoFaCode, setTwoFaCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  // Sessions
  const [sessions, setSessions] = useState<UserSession[]>([]);

  const showFeedback = (type: "ok" | "err", text: string) => {
    setStatusMsg({ type, text });
    setTimeout(() => setStatusMsg(null), 3500);
  };

  const loadSelfServiceData = useCallback(async () => {
    if (!isAuthenticated) return;

    try {
      const [sessRes, mfaRes, emailRes] = await Promise.allSettled([
        authApi.listSessions(),
        authApi.get2faStatus(),
        authApi.getPendingEmailChange(),
      ]);
      if (sessRes.status === "fulfilled") {
        const list = Array.isArray(sessRes.value)
          ? sessRes.value
          : sessRes.value.sessions || [];
        setSessions(list);
      }
      if (mfaRes.status === "fulfilled") {
        setTwoFa(mfaRes.value);
      }
      if (emailRes.status === "fulfilled") {
        setPendingEmail(emailRes.value);
      }
    } catch {
      // Handled per-call
    }
  }, [isAuthenticated]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadSelfServiceData();
    }, 0);
    return () => clearTimeout(id);
  }, [loadSelfServiceData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await authApi.updateMe({ name: name.trim(), phone: phone.trim() || null });
      await refreshUser();
      showFeedback("ok", "Profile updated via PATCH /auth/me.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "Update failed.");
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPwd || newPwd.length < 6 || newPwd !== confirmPwd) {
      showFeedback("err", "Check current password and matching new password.");
      return;
    }
    try {
      await authApi.changePassword({
        current_password: currentPwd,
        new_password: newPwd,
      });
      setCurrentPwd("");
      setNewPwd("");
      setConfirmPwd("");
      showFeedback("ok", "Password changed via POST /auth/change-password.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "Failed to change password.");
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,8}$/.test(newPin)) {
      showFeedback("err", "Till PIN must be 4–8 digits.");
      return;
    }
    try {
      await authApi.changePin({
        new_pin: newPin,
        password: pinPwd || undefined,
      });
      setNewPin("");
      setPinPwd("");
      showFeedback("ok", "Till PIN updated via POST /auth/pin.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "PIN update failed.");
    }
  };

  const handleRequestEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authApi.requestEmailChange({
        new_email: newEmail.trim(),
        password: emailPwd,
      });
      setPendingEmail(res);
      setNewEmail("");
      setEmailPwd("");
      showFeedback("ok", "Email change requested.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "Email change failed.");
    }
  };

  const handleCancelEmailChange = async () => {
    try {
      await authApi.cancelEmailChange();
      setPendingEmail(null);
      showFeedback("ok", "Pending email change cancelled.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "Could not cancel.");
    }
  };

  const handleConfirmEmailToken = async () => {
    if (!emailToken.trim()) return;
    try {
      await authApi.confirmEmailChange(emailToken.trim());
      setEmailToken("");
      setPendingEmail(null);
      await refreshUser();
      showFeedback("ok", "Email change confirmed.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "Invalid token.");
    }
  };

  const handleStartPhoneVerify = async () => {
    try {
      await authApi.startPhoneVerification({
        phone: verifyPhoneInput.trim(),
        channel: phoneChannel,
      });
      setPhoneOtpSent(true);
      showFeedback("ok", `OTP sent via ${phoneChannel.toUpperCase()}.`);
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "Could not send OTP.");
    }
  };

  const handleConfirmPhoneOtp = async () => {
    try {
      await authApi.confirmPhoneVerification(phoneOtp.trim());
      setPhoneOtp("");
      setPhoneOtpSent(false);
      await refreshUser();
      showFeedback("ok", "Phone verified.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "Invalid OTP.");
    }
  };

  const handleRemovePhone = async () => {
    try {
      await authApi.removePhone();
      setPhone("");
      await refreshUser();
      showFeedback("ok", "Phone removed.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "Could not remove phone.");
    }
  };

  const handleSetup2fa = async () => {
    try {
      const res = await authApi.setup2fa(twoFaPwd);
      setTwoFaSetup(res);
      showFeedback("ok", "Scan or enter secret, then verify 6-digit code.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "2FA setup failed.");
    }
  };

  const handleEnable2fa = async () => {
    try {
      const res = await authApi.enable2fa(twoFaCode.trim());
      setTwoFa({ enabled: true });
      setTwoFaSetup(null);
      setTwoFaCode("");
      if (res.recovery_codes) setRecoveryCodes(res.recovery_codes);
      showFeedback("ok", "Two-factor authentication enabled.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "Invalid 2FA code.");
    }
  };

  const handleDisable2fa = async () => {
    try {
      await authApi.disable2fa({ password: twoFaPwd, code: twoFaCode.trim() || undefined });
      setTwoFa({ enabled: false });
      setTwoFaCode("");
      setRecoveryCodes(null);
      showFeedback("ok", "Two-factor authentication disabled.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "Could not disable 2FA.");
    }
  };

  const handleRegenRecovery = async () => {
    try {
      const res = await authApi.regenerateRecoveryCodes({
        password: twoFaPwd,
        code: twoFaCode.trim() || undefined,
      });
      setRecoveryCodes(res.recovery_codes);
      showFeedback("ok", "Recovery codes regenerated.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "Failed to regenerate codes.");
    }
  };

  const handleStepUp2fa = async () => {
    try {
      await authApi.stepUp2fa({ code: twoFaCode.trim() });
      showFeedback("ok", "Step-up 2FA verified for sensitive actions.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "Step-up verification failed.");
    }
  };

  const handleRevokeSession = async (id: string) => {
    try {
      await authApi.revokeSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      showFeedback("ok", "Session signed out.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "Could not revoke session.");
    }
  };

  const handleRevokeOthers = async () => {
    try {
      await authApi.revokeOtherSessions();
      await loadSelfServiceData();
      showFeedback("ok", "Signed out all other devices.");
    } catch (err) {
      showFeedback("err", err instanceof ApiError ? err.message : "Failed.");
    }
  };

  const displayName = user?.name || name || "User";
  const initials = displayName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="d-flex flex-column gap-4">
      {!isAuthenticated && (
        <div className="pos-surface-muted px-3 py-2 d-flex flex-wrap align-items-center justify-content-between gap-2" style={{ fontSize: "0.82rem" }}>
          <span>
            You are in <strong>Offline Preview Mode</strong>. Sign in to connect live self-service APIs.
          </span>
          <button
            type="button"
            onClick={onSignOut}
            className="pos-btn-primary px-3 py-1"
            style={{ fontSize: "0.78rem" }}
          >
            Sign In to Backend
          </button>
        </div>
      )}

      {statusMsg && (
        <div
          className={`alert ${statusMsg.type === "ok" ? "alert-success" : "alert-danger"} py-2 px-3 mb-0 d-flex align-items-center gap-2`}
          style={{ fontSize: "0.84rem" }}
        >
          <FaCheckCircle size={14} />
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Header Card */}
      <div className="pos-surface p-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div className="d-flex align-items-center gap-3">
            <div
              className="rounded-circle d-flex align-items-center justify-content-center fw-bold fs-4 flex-shrink-0"
              style={{
                width: 56,
                height: 56,
                background: "var(--accent)",
                color: "var(--accent-contrast)",
              }}
            >
              {initials}
            </div>
            <div>
              <h2 className="h5 fw-bold mb-1">{displayName}</h2>
              <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                {user?.email || "—"} · {formatUserRoles(user?.roles) || "Member"}
              </div>
            </div>
          </div>

          <div className="d-flex gap-2">
            {isAuthenticated && (
              <button
                type="button"
                onClick={async () => {
                  await logoutAll();
                  onSignOut();
                }}
                className="pos-btn-icon px-3 py-2"
                style={{ fontSize: "0.82rem" }}
              >
                Sign Out All Devices
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="pos-btn-icon px-3 py-2 d-flex align-items-center gap-2"
              style={{ fontSize: "0.82rem" }}
            >
              <FaSignOutAlt size={12} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      {/* Personal Info + Password + PIN */}
      <div className="row g-4">
        <div className="col-12 col-lg-4">
          <form onSubmit={handleSaveProfile} className="pos-surface p-4 h-100 d-flex flex-column">
            <h3 className="h6 fw-bold mb-3">Personal Details</h3>
            <div className="mb-3">
              <label className="form-label small fw-semibold">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="pos-input w-100 px-3 py-2"
              />
            </div>
            <div className="mb-4">
              <label className="form-label small fw-semibold">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="pos-input w-100 px-3 py-2 tabular-nums"
              />
            </div>
            <button type="submit" className="pos-btn-primary py-2 mt-auto">
              Save Profile
            </button>
          </form>
        </div>

        <div className="col-12 col-lg-4">
          <form onSubmit={handleChangePassword} className="pos-surface p-4 h-100 d-flex flex-column">
            <h3 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
              <FaKey size={13} style={{ color: "var(--accent)" }} />
              <span>Change Password</span>
            </h3>
            <div className="mb-2">
              <input
                type="password"
                placeholder="Current password"
                value={currentPwd}
                onChange={(e) => setCurrentPwd(e.target.value)}
                className="pos-input w-100 px-3 py-2"
              />
            </div>
            <div className="mb-2">
              <input
                type="password"
                placeholder="New password"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                className="pos-input w-100 px-3 py-2"
              />
            </div>
            <div className="mb-4">
              <input
                type="password"
                placeholder="Confirm new password"
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                className="pos-input w-100 px-3 py-2"
              />
            </div>
            <button type="submit" className="pos-btn-primary py-2 mt-auto">
              Update Password
            </button>
          </form>
        </div>

        <div className="col-12 col-lg-4">
          <form onSubmit={handleChangePin} className="pos-surface p-4 h-100 d-flex flex-column">
            <h3 className="h6 fw-bold mb-3">Change Till PIN</h3>
            <div className="mb-3">
              <label className="form-label small fw-semibold">New PIN (4–8 digits)</label>
              <input
                type="password"
                maxLength={8}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="••••"
                className="pos-input w-100 px-3 py-2 tabular-nums"
              />
            </div>
            <div className="mb-4">
              <label className="form-label small fw-semibold">Account Password</label>
              <input
                type="password"
                value={pinPwd}
                onChange={(e) => setPinPwd(e.target.value)}
                placeholder="Required for password login"
                className="pos-input w-100 px-3 py-2"
              />
            </div>
            <button type="submit" className="pos-btn-primary py-2 mt-auto">
              Update Till PIN
            </button>
          </form>
        </div>
      </div>

      {/* 2FA + Email Change + Phone Verification */}
      <div className="row g-4">
        <div className="col-12 col-lg-6">
          <div className="pos-surface p-4 h-100">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h3 className="h6 fw-bold mb-0 d-flex align-items-center gap-2">
                <FaShieldAlt size={14} style={{ color: "var(--accent)" }} />
                <span>Two-Factor Authentication (2FA)</span>
              </h3>
              <span
                className="badge rounded-pill"
                style={{
                  background: twoFa.enabled ? "rgba(34,197,94,0.15)" : "var(--bg-surface-muted)",
                  color: twoFa.enabled ? "#22c55e" : "var(--text-secondary)",
                }}
              >
                {twoFa.enabled ? "Enabled" : "Disabled"}
              </span>
            </div>

            <div className="row g-2 mb-3">
              <div className="col-6">
                <input
                  type="password"
                  placeholder="Current password"
                  value={twoFaPwd}
                  onChange={(e) => setTwoFaPwd(e.target.value)}
                  className="pos-input w-100 px-3 py-2"
                />
              </div>
              <div className="col-6">
                <input
                  type="text"
                  placeholder="6-digit code"
                  value={twoFaCode}
                  onChange={(e) => setTwoFaCode(e.target.value)}
                  className="pos-input w-100 px-3 py-2 tabular-nums"
                />
              </div>
            </div>

            {twoFaSetup && (
              <div className="pos-surface-muted p-3 mb-3" style={{ fontSize: "0.78rem" }}>
                <div className="fw-semibold mb-1">Authenticator Secret</div>
                <code className="d-block text-break mb-1">{twoFaSetup.secret}</code>
                {(twoFaSetup.otpauth_uri || twoFaSetup.otpauth_url) && (
                  <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
                    URI: <code className="text-break">{twoFaSetup.otpauth_uri || twoFaSetup.otpauth_url}</code>
                  </div>
                )}
              </div>
            )}

            {recoveryCodes && (
              <div className="pos-surface-muted p-3 mb-3" style={{ fontSize: "0.78rem" }}>
                <div className="fw-semibold mb-1">Recovery Codes</div>
                <div className="d-flex flex-wrap gap-2">
                  {recoveryCodes.map((c) => (
                    <code key={c}>{c}</code>
                  ))}
                </div>
              </div>
            )}

            <div className="d-flex flex-wrap gap-2">
              {!twoFa.enabled ? (
                <>
                  <button type="button" onClick={handleSetup2fa} className="pos-btn-icon px-3 py-2" style={{ fontSize: "0.8rem" }}>
                    Setup 2FA
                  </button>
                  <button type="button" onClick={handleEnable2fa} className="pos-btn-primary px-3 py-2" style={{ fontSize: "0.8rem" }}>
                    Enable with Code
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={handleStepUp2fa} className="pos-btn-primary px-3 py-2" style={{ fontSize: "0.8rem" }}>
                    Step-Up Verify
                  </button>
                  <button type="button" onClick={handleRegenRecovery} className="pos-btn-icon px-3 py-2" style={{ fontSize: "0.8rem" }}>
                    Regenerate Codes
                  </button>
                  <button type="button" onClick={handleDisable2fa} className="pos-btn-icon px-3 py-2 text-danger" style={{ fontSize: "0.8rem" }}>
                    Disable 2FA
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="col-12 col-lg-6">
          <div className="pos-surface p-4 h-100 d-flex flex-column gap-4">
            {/* Email Change */}
            <div>
              <h3 className="h6 fw-bold mb-2 d-flex align-items-center gap-2">
                <FaEnvelope size={13} style={{ color: "var(--accent)" }} />
                <span>Email Change</span>
              </h3>
              {pendingEmail ? (
                <div className="pos-surface-muted p-3 d-flex flex-column gap-2" style={{ fontSize: "0.8rem" }}>
                  <div className="d-flex justify-content-between align-items-center">
                    <span>Pending: <strong>{pendingEmail.new_email}</strong></span>
                    <button type="button" onClick={handleCancelEmailChange} className="btn btn-sm text-danger p-0 border-0">
                      Cancel
                    </button>
                  </div>
                  <div className="d-flex gap-2">
                    <input
                      type="text"
                      placeholder="Confirmation token"
                      value={emailToken}
                      onChange={(e) => setEmailToken(e.target.value)}
                      className="pos-input flex-grow-1 px-2 py-1"
                    />
                    <button type="button" onClick={handleConfirmEmailToken} className="pos-btn-primary px-3 py-1">
                      Confirm
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleRequestEmailChange} className="row g-2">
                  <div className="col-sm-5">
                    <input
                      type="email"
                      placeholder="New email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      className="pos-input w-100 px-3 py-2"
                    />
                  </div>
                  <div className="col-sm-4">
                    <input
                      type="password"
                      placeholder="Password"
                      value={emailPwd}
                      onChange={(e) => setEmailPwd(e.target.value)}
                      className="pos-input w-100 px-3 py-2"
                    />
                  </div>
                  <div className="col-sm-3">
                    <button type="submit" className="pos-btn-primary w-100 py-2" style={{ fontSize: "0.8rem" }}>
                      Request
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Phone Verification */}
            <div>
              <h3 className="h6 fw-bold mb-2 d-flex align-items-center gap-2">
                <FaMobileAlt size={13} style={{ color: "var(--accent)" }} />
                <span>Phone Verification</span>
              </h3>
              <div className="row g-2">
                <div className="col-sm-5">
                  <input
                    type="tel"
                    placeholder="+91..."
                    value={verifyPhoneInput}
                    onChange={(e) => setVerifyPhoneInput(e.target.value)}
                    className="pos-input w-100 px-3 py-2 tabular-nums"
                  />
                </div>
                <div className="col-sm-3">
                  <select
                    value={phoneChannel}
                    onChange={(e) => setPhoneChannel(e.target.value as OtpChannel)}
                    className="pos-input w-100 px-2 py-2"
                  >
                    <option value="sms">SMS</option>
                    <option value="whatsapp">WhatsApp</option>
                  </select>
                </div>
                <div className="col-sm-4 d-flex gap-1">
                  <button type="button" onClick={handleStartPhoneVerify} className="pos-btn-primary flex-grow-1 py-2" style={{ fontSize: "0.8rem" }}>
                    Send OTP
                  </button>
                  <button type="button" onClick={handleRemovePhone} className="pos-btn-icon px-2" title="Remove phone">
                    <FaTrash size={11} />
                  </button>
                </div>
              </div>
              {phoneOtpSent && (
                <div className="d-flex gap-2 mt-2">
                  <input
                    type="text"
                    placeholder="6-digit OTP"
                    value={phoneOtp}
                    onChange={(e) => setPhoneOtp(e.target.value)}
                    className="pos-input flex-grow-1 px-3 py-1 tabular-nums"
                  />
                  <button type="button" onClick={handleConfirmPhoneOtp} className="pos-btn-primary px-3 py-1" style={{ fontSize: "0.8rem" }}>
                    Verify OTP
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Active Sessions */}
      <div className="pos-surface p-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <h3 className="h6 fw-bold mb-0">Signed-in Devices &amp; Sessions</h3>
          {isAuthenticated && sessions.length > 1 && (
            <button
              type="button"
              onClick={handleRevokeOthers}
              className="pos-btn-icon px-3 py-1"
              style={{ fontSize: "0.78rem" }}
            >
              Sign Out Other Devices
            </button>
          )}
        </div>
        <div className="d-flex flex-column gap-2">
          {sessions.map((sess) => (
            <div
              key={sess.id}
              className="p-3 rounded-3 d-flex flex-wrap align-items-center justify-content-between gap-2"
              style={{
                background: "var(--bg-surface-muted)",
                border: "1px solid var(--border-color)",
              }}
            >
              <div className="d-flex align-items-center gap-3">
                <FaDesktop size={16} style={{ color: "var(--text-secondary)" }} />
                <div>
                  <div className="fw-semibold" style={{ fontSize: "0.86rem" }}>
                    {sess.device_name || sess.user_agent || "POS Device"}
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                    {sess.location || sess.ip_address || "Unknown location"} ·{" "}
                    {sess.last_active_at || "Active"}
                  </div>
                </div>
              </div>
              <div className="d-flex align-items-center gap-2">
                {sess.is_current ? (
                  <span
                    className="badge rounded-pill"
                    style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                  >
                    This Device
                  </span>
                ) : (
                  isAuthenticated && (
                    <button
                      type="button"
                      onClick={() => handleRevokeSession(sess.id)}
                      className="pos-btn-icon px-2 py-1 text-danger"
                      style={{ fontSize: "0.75rem" }}
                    >
                      Revoke
                    </button>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
