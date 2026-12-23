import { apiDownload, apiRequest } from "../apiClient";
import {
  AuditActionCatalog,
  AuditEntryDetail,
  AuditFilters,
  AuditPage,
  AuditPolicyView,
  AuditRule,
  AuditSegmentCheck,
  AuditSegmentPage,
  AuditVerifyReport,
  OutletDetail,
  PropertyDetail,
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
  getOutlet(id: string) {
    return apiRequest<OutletDetail>(`/outlets/${id}`);
  },
  /** Only the name and on/off can change: the code and currency are printed on bills. */
  updateOutlet(id: string, payload: { name?: string; is_active?: boolean }) {
    return apiRequest<Outlet>(`/outlets/${id}`, { method: "PATCH", body: payload });
  },
  getProperty(id: string) {
    return apiRequest<PropertyDetail>(`/properties/${id}`);
  },
  updateProperty(id: string, payload: { name?: string; type?: "restaurant" | "hotel" | "camp" | "other"; address?: string | null; gstin?: string | null; is_active?: boolean }) {
    return apiRequest<Property>(`/properties/${id}`, { method: "PATCH", body: payload });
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
  /** "recent" checks only what was written since the newest daily checkpoint (quick); "full" checks everything. */
  verifyAuditChain(scope: "recent" | "full" = "full") {
    return apiRequest<AuditVerifyReport>("/audit/verify", { method: "POST", body: { scope } });
  },
  /** One page of the audit log, with the total, for the filtered table. */
  listAuditPage(query: AuditFilters & { page: number; limit: number }) {
    return apiRequest<AuditPage>("/audit", { query });
  },
  getAuditActions() {
    return apiRequest<AuditActionCatalog>("/audit/actions");
  },
  getAuditEntry(id: number) {
    return apiRequest<AuditEntryDetail>(`/audit/${id}`);
  },
  getAuditPolicy() {
    return apiRequest<AuditPolicyView>("/audit/policy");
  },
  saveAuditPolicy(rule: { mode: AuditRule["mode"] | null; live_days: number | null; archive_days: number | null }, confirmPurge = false) {
    return apiRequest<AuditPolicyView>("/audit/policy", { method: "PUT", body: { rule, confirm_purge: confirmPurge || undefined } });
  },
  listAuditSegments(query: { page: number; limit: number; state?: string }) {
    return apiRequest<AuditSegmentPage>("/audit/segments", { query });
  },
  downloadAuditSegment(id: string) {
    return apiDownload(`/audit/segments/${id}/download`, undefined, "audit-archive.json");
  },
  verifyAuditSegment(id: string) {
    return apiRequest<AuditSegmentCheck>(`/audit/segments/${id}/verify`, { method: "POST" });
  },
  exportAudit(format: ExportFormat = "csv", query?: AuditFilters) {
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
