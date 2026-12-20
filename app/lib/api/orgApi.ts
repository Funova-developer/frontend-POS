import { apiDownload, apiRequest } from "../apiClient";
import {
  AuditHistoryEntry,
  AuditStatusResponse,
  ExportFormat,
  MfaPolicyResponse,
  MfaRequirements,
  PersonTwoStep,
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
  createOutlet(payload: {
    name: string;
    property_id: string;
    code?: string;
    currency?: string;
  }) {
    return apiRequest<Outlet>("/outlets", { method: "POST", body: payload });
  },
  async listProperties() {
    const res = await apiRequest<PaginatedResponse<Property> | Property[]>("/properties");
    return unwrapList(res);
  },
  createProperty(payload: {
    name: string;
    type?: "restaurant" | "hotel" | "camp" | "other";
    address?: string;
    gstin?: string;
  }) {
    return apiRequest<Property>("/properties", { method: "POST", body: payload });
  },

  // Roles & Permissions
  async listRoles() {
    const res = await apiRequest<PaginatedResponse<Role> | Role[]>("/roles");
    return unwrapList(res);
  },
  createRole(payload: {
    name: string;
    key?: string;
    description?: string;
    /** Start with everything this role can do (the new role is your own copy). */
    copy_from_role_id?: string;
    permissions?: Array<string | { key: string; limit?: number | null }>;
  }) {
    return apiRequest<Role>("/roles", { method: "POST", body: payload });
  },
  updateRole(
    id: string,
    payload: {
      name?: string;
      description?: string;
      permissions?: Array<string | { key: string; limit?: number | null }>;
    }
  ) {
    return apiRequest<Role>(`/roles/${id}`, { method: "PATCH", body: payload });
  },
  /** "Edit" on a built-in role: this business gets its own version and its people move onto it. */
  customizeRole(id: string) {
    return apiRequest<Role & { people_moved: number }>(`/roles/${id}/customize`, { method: "POST" });
  },
  /** Give up the business's own version and go back to the standard role. */
  resetRoleToStandard(id: string) {
    return apiRequest<Role & { people_moved: number }>(`/roles/${id}/reset-to-standard`, { method: "POST" });
  },
  async listPermissions() {
    const res = await apiRequest<PaginatedResponse<Permission> | Permission[]>("/permissions");
    return unwrapList(res);
  },

  // Devices & Pairing
  async listDevices(query?: { status?: "active" | "suspended" | "revoked"; limit?: number }) {
    const res = await apiRequest<PaginatedResponse<PosDevice> | PosDevice[]>("/devices", {
      query,
    });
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
  approvePairingRequest(payload: {
    code: string;
    name: string;
    kind: "pos" | "waiter" | "kds" | "kiosk" | "manager" | "hub";
    outlet_id: string;
    password: string;
  }) {
    return apiRequest<PosDevice>("/devices/pairing-requests/approve", {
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
    return apiRequest<MfaPolicyResponse>("/mfa/policy");
  },
  /** `rule` replaces the owner's earlier choice (a field that is null is "not set"). */
  updateMfaPolicy(rule: { required_for?: string | null; grace_days?: number | null }) {
    return apiRequest<MfaPolicyResponse>("/mfa/policy", {
      method: "PUT",
      body: { rule },
    });
  },
  getMfaRequirements() {
    return apiRequest<MfaRequirements>("/mfa/requirements");
  },
  /** graceDays 0..30 requires it (0 = at once); null takes the requirement away. */
  setUserMfaRequirement(userId: string, graceDays: number | null) {
    return apiRequest<PersonTwoStep>(`/mfa/requirements/users/${userId}`, { method: "PUT", body: { grace_days: graceDays } });
  },
  setRoleMfaRequirement(roleId: string, graceDays: number | null) {
    return apiRequest<MfaRequirements>(`/mfa/requirements/roles/${roleId}`, { method: "PUT", body: { grace_days: graceDays } });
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
    return apiRequest<AuditStatusResponse>("/audit/status");
  },
  verifyAuditChain() {
    return apiRequest<Record<string, unknown>>("/audit/verify", { method: "POST" });
  },
  getAuditRetentionPreview() {
    return apiRequest<Record<string, unknown>>("/audit/retention/preview");
  },
  purgeAuditRetention(payload: { confirm_purge: boolean; older_than_days?: number }) {
    return apiRequest<Record<string, unknown>>("/audit/retention/purge", {
      method: "POST",
      body: payload,
    });
  },
  exportAudit(format: ExportFormat = "csv", query?: { action?: string; category?: string }) {
    return apiDownload("/audit/export", { ...query, format }, `audit-logs.${format}`);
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
