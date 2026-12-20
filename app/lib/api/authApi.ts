import { apiRequest, tokenStorage } from "../apiClient";
import {
  IdentityUser,
  LoginResponse,
  OtpChannel,
  PendingEmailChange,
  TwoFactorSetupResponse,
  TwoFactorStatus,
  SessionPolicySummary,
  UserSession,
} from "./types";

export const authApi = {
  async login(payload: {
    email: string;
    password: string;
    device_name?: string;
    sign_out_session_id?: string;
  }) {
    const res = await apiRequest<LoginResponse>("/auth/login", {
      method: "POST",
      body: payload,
      skipAuth: true,
    });
    if (res.access_token) {
      tokenStorage.setTokens(res.access_token, res.refresh_token);
    }
    return res;
  },

  async verify2FA(payload: {
    mfa_token: string;
    code?: string;
    recovery_code?: string;
    sign_out_session_id?: string;
  }) {
    const res = await apiRequest<LoginResponse>("/auth/2fa/verify", {
      method: "POST",
      body: payload,
      skipAuth: true,
    });
    if (res.access_token) {
      tokenStorage.setTokens(res.access_token, res.refresh_token);
    }
    return res;
  },

  refresh(refresh_token: string) {
    return apiRequest<LoginResponse>("/auth/refresh", {
      method: "POST",
      body: { refresh_token },
      skipAuth: true,
    });
  },

  async logout() {
    try {
      await apiRequest<void>("/auth/logout", { method: "POST" });
    } finally {
      tokenStorage.clear();
    }
  },

  async logoutAll() {
    try {
      await apiRequest<void>("/auth/logout-all", { method: "POST" });
    } finally {
      tokenStorage.clear();
    }
  },

  getMe() {
    return apiRequest<IdentityUser>("/auth/me");
  },

  updateMe(payload: { name?: string; phone?: string | null }) {
    return apiRequest<IdentityUser>("/auth/me", {
      method: "PATCH",
      body: payload,
    });
  },

  changePin(payload: {
    new_pin: string;
    password?: string;
    current_pin?: string;
  }) {
    return apiRequest<{ message?: string }>("/auth/pin", {
      method: "POST",
      body: payload,
    });
  },

  changePassword(payload: { current_password: string; new_password: string }) {
    return apiRequest<{ message?: string }>("/auth/change-password", {
      method: "POST",
      body: payload,
    });
  },

  forgotPassword(email: string) {
    return apiRequest<{ message?: string }>("/auth/forgot-password", {
      method: "POST",
      body: { email },
      skipAuth: true,
    });
  },

  resetPassword(payload: { token: string; new_password: string }) {
    return apiRequest<{ message?: string }>("/auth/reset-password", {
      method: "POST",
      body: payload,
      skipAuth: true,
    });
  },

  getOtpChannels() {
    return apiRequest<{ channels: OtpChannel[] }>("/auth/otp/channels", {
      skipAuth: true,
    });
  },

  requestOtp(payload: { phone: string; channel: OtpChannel }) {
    return apiRequest<{
      message?: string;
      sent_to?: string;
      expires_in?: number;
      resend_after_seconds?: number;
      /** Only on a test server (OTP_DEV_ECHO): the code itself, so it can be tried before SMS/WhatsApp is connected. */
      dev_code?: string;
    }>("/auth/otp/request", {
      method: "POST",
      body: payload,
      skipAuth: true,
    });
  },

  verifyOtp(payload: { phone: string; code: string }) {
    return apiRequest<{ reset_token?: string; token?: string; verified?: boolean }>(
      "/auth/otp/verify",
      {
        method: "POST",
        body: payload,
        skipAuth: true,
      }
    );
  },

  startPhoneVerification(payload: { phone: string; channel: OtpChannel; password: string }) {
    return apiRequest<{
      message?: string;
      sent_to?: string;
      expires_in?: number;
      resend_after_seconds?: number;
    }>("/auth/phone/start", {
      method: "POST",
      body: payload,
    });
  },

  confirmPhoneVerification(code: string) {
    return apiRequest<{ message?: string }>("/auth/phone/confirm", {
      method: "POST",
      body: { code },
    });
  },

  removePhone(password: string) {
    return apiRequest<void>("/auth/phone", { method: "DELETE", body: { password } });
  },

  requestEmailChange(payload: { new_email: string; password: string }) {
    return apiRequest<{ new_email: string; expires_in_hours?: number }>("/auth/email-change", {
      method: "POST",
      body: payload,
    });
  },

  /** The server answers `{ pending: {...} | null }`. */
  async getPendingEmailChange(): Promise<PendingEmailChange | null> {
    const res = await apiRequest<{ pending?: PendingEmailChange | null } | PendingEmailChange | null>(
      "/auth/email-change"
    );
    if (!res) return null;
    if ("pending" in res) return res.pending ?? null;
    return "new_email" in res && res.new_email ? res : null;
  },

  cancelEmailChange() {
    return apiRequest<void>("/auth/email-change", { method: "DELETE" });
  },

  confirmEmailChange(token: string) {
    return apiRequest<{ message?: string; email?: string }>("/auth/email-change/confirm", {
      method: "POST",
      body: { token },
      skipAuth: true,
    });
  },

  get2faStatus() {
    return apiRequest<TwoFactorStatus>("/auth/2fa");
  },

  setup2fa(password: string) {
    return apiRequest<TwoFactorSetupResponse>("/auth/2fa/setup", {
      method: "POST",
      body: { password },
    });
  },

  enable2fa(code: string) {
    return apiRequest<{ recovery_codes?: string[] }>("/auth/2fa/enable", {
      method: "POST",
      body: { code },
    });
  },

  disable2fa(payload: {
    password: string;
    code?: string;
    recovery_code?: string;
  }) {
    return apiRequest<void>("/auth/2fa/disable", {
      method: "POST",
      body: payload,
    });
  },

  regenerateRecoveryCodes(payload: {
    password: string;
    code?: string;
    recovery_code?: string;
  }) {
    return apiRequest<{ recovery_codes: string[] }>("/auth/2fa/recovery-codes", {
      method: "POST",
      body: payload,
    });
  },

  stepUp2fa(payload: { code?: string; recovery_code?: string }) {
    return apiRequest<{ verified?: boolean }>("/auth/2fa/step-up", {
      method: "POST",
      body: payload,
    });
  },

  listSessions() {
    return apiRequest<{ data: UserSession[]; policy?: SessionPolicySummary }>("/auth/sessions");
  },

  revokeOtherSessions() {
    return apiRequest<void>("/auth/sessions/revoke-others", {
      method: "POST",
    });
  },

  revokeSession(id: string) {
    return apiRequest<void>(`/auth/sessions/${id}`, {
      method: "DELETE",
    });
  },

  lookupInvite(token: string) {
    return apiRequest<{
      email: string;
      name?: string;
      role_name?: string;
      tenant_name?: string;
      inviter_name?: string | null;
    }>("/auth/invites/lookup", {
      method: "POST",
      body: { token },
      skipAuth: true,
    });
  },

  async acceptInvite(payload: {
    token: string;
    password: string;
    name?: string;
    device_name?: string;
  }) {
    const res = await apiRequest<LoginResponse>("/auth/invites/accept", {
      method: "POST",
      body: payload,
      skipAuth: true,
    });
    if (res.access_token) {
      tokenStorage.setTokens(res.access_token, res.refresh_token);
    }
    return res;
  },
};
