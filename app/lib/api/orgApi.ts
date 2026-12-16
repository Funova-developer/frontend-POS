import { apiDownload, apiRequest } from "../apiClient";
import {
  AuditHistoryEntry,
  ExportFormat,
  Outlet,
  PaginatedResponse,
  PairingCode,
  Permission,
  PosDevice,
  Property,
  Role,
  TenantInfo,
  UserSession,
} from "./types";

function unwrapList<T>(res: PaginatedResponse<T> | T[] | { items?: T[]; data?: T[] }): T[] {
  if (Array.isArray(res)) return res;
  return res.data || res.items || [];
}

export const orgApi = {
  // Outlets & Properties
  async listOutlets() {
    const res = await apiRequest<PaginatedResponse<Outlet> | Outlet[]>("/outlets");
    return unwrapList(res);
  },
  createOutlet(payload: { name: string; property_id: string; code?: string }) {
    return apiRequest<Outlet>("/outlets", { method: "POST", body: payload });
  },
  async listProperties() {
    const res = await apiRequest<PaginatedResponse<Property> | Property[]>("/properties");
    return unwrapList(res);
  },
  createProperty(payload: { name: string; code?: string }) {
    return apiRequest<Property>("/properties", { method: "POST", body: payload });
  },

  // Roles & Permissions
  async listRoles() {
    const res = await apiRequest<PaginatedResponse<Role> | Role[]>("/roles");
    return unwrapList(res);
  },
  createRole(payload: { name: string; key?: string; description?: string; permissions?: string[] }) {
    return apiRequest<Role>("/roles", { method: "POST", body: payload });
  },
  updateRole(id: string, payload: { name?: string; description?: string; permissions?: string[] }) {
    return apiRequest<Role>(`/roles/${id}`, { method: "PATCH", body: payload });
  },
  async listPermissions() {
    const res = await apiRequest<PaginatedResponse<Permission> | Permission[]>("/permissions");
    return unwrapList(res);
  },

  // Devices & Pairing
  async listDevices() {
    const res = await apiRequest<PaginatedResponse<PosDevice> | PosDevice[]>("/devices");
    return unwrapList(res);
  },
  updateDevice(id: string, payload: { name?: string; outlet_id?: string }) {
    return apiRequest<PosDevice>(`/devices/${id}`, { method: "PATCH", body: payload });
  },
  suspendDevice(id: string) {
    return apiRequest<void>(`/devices/${id}/suspend`, { method: "POST" });
  },
  resumeDevice(id: string) {
    return apiRequest<void>(`/devices/${id}/resume`, { method: "POST" });
  },
  revokeDevice(id: string) {
    return apiRequest<void>(`/devices/${id}/revoke`, { method: "POST" });
  },
  async listPairingCodes() {
    const res = await apiRequest<PaginatedResponse<PairingCode> | PairingCode[]>(
      "/devices/pairing-codes"
    );
    return unwrapList(res);
  },
  createPairingCode(payload: {
    name: string;
    kind: "pos" | "waiter" | "kds" | "kiosk" | "manager" | "hub";
    outlet_id: string;
    password: string;
  }) {
    return apiRequest<PairingCode>("/devices/pairing-codes", {
      method: "POST",
      body: payload,
    });
  },
  deletePairingCode(id: string) {
    return apiRequest<void>(`/devices/pairing-codes/${id}`, { method: "DELETE" });
  },
  getDevicePolicy() {
    return apiRequest<Record<string, unknown>>("/devices/policy");
  },
  updateDevicePolicy(payload: Record<string, unknown>) {
    return apiRequest<Record<string, unknown>>("/devices/policy", {
      method: "PUT",
      body: payload,
    });
  },

  // Tenant Sessions & Policies
  async listTenantSessions() {
    const res = await apiRequest<PaginatedResponse<UserSession> | UserSession[]>(
      "/sessions"
    );
    return unwrapList(res);
  },
  getSessionPolicy() {
    return apiRequest<Record<string, unknown>>("/session-policy");
  },
  updateSessionPolicy(payload: Record<string, unknown>) {
    return apiRequest<Record<string, unknown>>("/session-policy", {
      method: "PUT",
      body: payload,
    });
  },
  getMfaPolicy() {
    return apiRequest<Record<string, unknown>>("/mfa/policy");
  },
  updateMfaPolicy(payload: Record<string, unknown>) {
    return apiRequest<Record<string, unknown>>("/mfa/policy", {
      method: "PUT",
      body: payload,
    });
  },

  // Audit
  async listAudit(query?: { page?: number; limit?: number; action?: string; category?: string }) {
    const res = await apiRequest<PaginatedResponse<AuditHistoryEntry> | AuditHistoryEntry[]>(
      "/audit",
      { query }
    );
    return unwrapList(res);
  },
  getAuditStatus() {
    return apiRequest<Record<string, unknown>>("/audit/status");
  },
  verifyAuditChain() {
    return apiRequest<Record<string, unknown>>("/audit/verify", { method: "POST" });
  },
  exportAudit(format: ExportFormat = "csv") {
    return apiDownload("/audit/export", { format }, `audit-logs.${format}`);
  },

  // Platform Tenants
  async listPlatformTenants() {
    const res = await apiRequest<PaginatedResponse<TenantInfo> | TenantInfo[]>(
      "/platform/tenants"
    );
    return unwrapList(res);
  },
  createPlatformTenant(payload: { name: string; slug?: string }) {
    return apiRequest<TenantInfo>("/platform/tenants", {
      method: "POST",
      body: payload,
    });
  },
  updateTenantStatus(id: string, status: string) {
    return apiRequest<TenantInfo>(`/platform/tenants/${id}/status`, {
      method: "PATCH",
      body: { status },
    });
  },
};
