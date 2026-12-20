import { apiRequest, tokenStorage } from "../apiClient";
import { TerminalPolicy } from "../terminalCrypto";
import { LoginResponse } from "./types";

export type DeviceKind = "pos" | "waiter" | "kds" | "kiosk" | "manager" | "hub";

export interface PairClaimResponse {
  device_id: string;
  outlet?: { id?: string; name?: string; [key: string]: unknown };
  outlet_id?: string;
  tenant?: { id?: string; name?: string; [key: string]: unknown };
  tenant_id?: string;
  series_no?: string;
  policy?: TerminalPolicy;
  [key: string]: unknown;
}

export interface PairRequestResponse {
  request_id?: string;
  id?: string;
  code: string;
  expires_at?: string;
  status?: string;
  [key: string]: unknown;
}

export interface PairStatusResponse {
  status: "pending" | "approved" | "expired" | "rejected" | "cancelled";
  device_id?: string;
  outlet?: { id?: string; name?: string; [key: string]: unknown };
  outlet_id?: string;
  tenant?: { id?: string; name?: string; [key: string]: unknown };
  tenant_id?: string;
  series_no?: string;
  policy?: TerminalPolicy;
  [key: string]: unknown;
}

export interface DeviceChallengeResponse {
  challenge_id: string;
  nonce: string;
  message_prefix: string;
  expires_at?: string;
}

export interface DeviceTokenResponse {
  terminal_token: string;
  expires_in?: number;
  min_app_version?: string | null;
  wipe_required?: boolean;
}

export interface DeviceStaffItem {
  id: string;
  name: string;
  role_name?: string;
  requires_name?: boolean;
  pin_must_change?: boolean;
}

export interface DeviceStaffResponse {
  staff?: DeviceStaffItem[];
  data?: DeviceStaffItem[];
  pin_length?: number;
  pin_mode?: "pin_only" | "name_pin";
}

export const deviceAuthApi = {
  claimPairing(payload: {
    code: string;
    public_key: string;
    platform?: string;
    app_version?: string;
  }) {
    return apiRequest<PairClaimResponse>("/device/pair/claim", {
      method: "POST",
      skipAuth: true,
      body: payload,
    });
  },

  requestPairing(payload: {
    name?: string;
    kind: DeviceKind;
    public_key: string;
    platform?: string;
    app_version?: string;
  }) {
    return apiRequest<PairRequestResponse>("/device/pair/request", {
      method: "POST",
      skipAuth: true,
      body: payload,
    });
  },

  pollPairingStatus(payload: { request_id?: string; code?: string }) {
    return apiRequest<PairStatusResponse>("/device/pair/status", {
      method: "POST",
      skipAuth: true,
      body: payload,
    });
  },

  getChallenge(device_id: string) {
    return apiRequest<DeviceChallengeResponse>("/device/auth/challenge", {
      method: "POST",
      skipAuth: true,
      body: { device_id },
    });
  },

  exchangeTerminalToken(payload: {
    device_id: string;
    challenge_id: string;
    signature: string;
    app_version?: string;
    os_version?: string;
  }) {
    return apiRequest<DeviceTokenResponse>("/device/auth/token", {
      method: "POST",
      skipAuth: true,
      body: payload,
    });
  },

  sendHeartbeat(terminalToken: string, app_version: string) {
    return apiRequest<Record<string, unknown>>("/device/heartbeat", {
      method: "POST",
      skipAuth: true,
      headers: { Authorization: `Bearer ${terminalToken}` },
      body: { app_version },
    });
  },

  confirmWipe(terminalToken: string) {
    return apiRequest<Record<string, unknown>>("/device/wipe-confirmed", {
      method: "POST",
      skipAuth: true,
      headers: { Authorization: `Bearer ${terminalToken}` },
      body: {},
    });
  },

  getDeviceStaff(terminalToken: string) {
    return apiRequest<DeviceStaffResponse>("/device/staff", {
      method: "GET",
      skipAuth: true,
      headers: { Authorization: `Bearer ${terminalToken}` },
    });
  },

  async pinLogin(
    terminalToken: string,
    payload: { pin: string; user_id?: string }
  ) {
    const res = await apiRequest<LoginResponse & { pin_must_change?: boolean }>(
      "/device/auth/pin",
      {
        method: "POST",
        skipAuth: true,
        headers: { Authorization: `Bearer ${terminalToken}` },
        body: payload,
      }
    );
    if (res.access_token) {
      tokenStorage.setTokens(res.access_token, res.refresh_token);
    }
    return res;
  },
};
