import { apiDownload, apiRequest } from "../apiClient";
import {
  AuditHistoryEntry,
  ExportFormat,
  IdentityUser,
  OffboardingPreview,
  PaginatedResponse,
  PendingEmailChange,
  RoleAssignment,
  RoleAssignmentInput,
  UsersListQuery,
} from "./types";

export const platformUsersApi = {
  listUsers(query?: UsersListQuery) {
    return apiRequest<PaginatedResponse<IdentityUser> | IdentityUser[]>(
      "/platform/users",
      { query }
    );
  },

  exportUsers(query?: UsersListQuery & { format?: ExportFormat }) {
    const fmt = query?.format || "csv";
    return apiDownload(
      "/platform/users/export",
      { ...query, format: fmt },
      `platform-users.${fmt}`
    );
  },

  createUser(payload: { name: string; email: string; phone?: string }) {
    return apiRequest<IdentityUser>("/platform/users", {
      method: "POST",
      body: payload,
    });
  },

  getUser(id: string) {
    return apiRequest<IdentityUser>(`/platform/users/${id}`);
  },

  getUserHistory(
    id: string,
    query?: {
      page?: number;
      limit?: number;
      relation?: "about" | "by" | "both";
      category?: string;
      action?: string;
      from?: string;
      to?: string;
    }
  ) {
    return apiRequest<PaginatedResponse<AuditHistoryEntry> | AuditHistoryEntry[]>(
      `/platform/users/${id}/history`,
      { query }
    );
  },

  exportUserHistory(
    id: string,
    query?: {
      relation?: "about" | "by" | "both";
      category?: string;
      action?: string;
      from?: string;
      to?: string;
      format?: ExportFormat;
    }
  ) {
    const fmt = query?.format || "csv";
    return apiDownload(
      `/platform/users/${id}/history/export`,
      { ...query, format: fmt },
      `platform-user-${id}-history.${fmt}`
    );
  },

  getUserAssignments(
    id: string,
    query?: {
      page?: number;
      limit?: number;
      status?: "upcoming" | "active" | "ended";
      from?: string;
      to?: string;
    }
  ) {
    return apiRequest<PaginatedResponse<RoleAssignment> | RoleAssignment[]>(
      `/platform/users/${id}/assignments`,
      { query }
    );
  },

  exportUserAssignments(
    id: string,
    query?: {
      status?: "upcoming" | "active" | "ended";
      from?: string;
      to?: string;
      format?: ExportFormat;
    }
  ) {
    const fmt = query?.format || "csv";
    return apiDownload(
      `/platform/users/${id}/assignments/export`,
      { ...query, format: fmt },
      `platform-user-${id}-assignments.${fmt}`
    );
  },

  unlockUser(id: string) {
    return apiRequest<void>(`/platform/users/${id}/unlock`, { method: "POST" });
  },

  enableUser(id: string) {
    return apiRequest<void>(`/platform/users/${id}/enable`, { method: "POST" });
  },

  disableUser(id: string, reason?: string) {
    return apiRequest<void>(`/platform/users/${id}/disable`, {
      method: "POST",
      body: reason ? { reason } : {},
    });
  },

  getOffboarding(id: string) {
    return apiRequest<OffboardingPreview>(`/platform/users/${id}/offboarding`);
  },

  archiveUser(id: string, payload: { reason?: string; password: string }) {
    return apiRequest<void>(`/platform/users/${id}/archive`, {
      method: "POST",
      body: payload,
    });
  },

  restoreUser(
    id: string,
    payload: {
      email?: string;
      assignment?: RoleAssignmentInput;
      give_pin?: boolean;
      password: string;
    }
  ) {
    return apiRequest<IdentityUser>(`/platform/users/${id}/restore`, {
      method: "POST",
      body: payload,
    });
  },

  requestEmailChange(
    id: string,
    payload: { new_email: string; password: string }
  ) {
    return apiRequest<PendingEmailChange>(
      `/platform/users/${id}/email-change`,
      {
        method: "POST",
        body: payload,
      }
    );
  },

  setTemporaryPassword(id: string, password?: string) {
    return apiRequest<{ temporary_password?: string }>(
      `/platform/users/${id}/password/temporary`,
      {
        method: "POST",
        body: password ? { password } : {},
      }
    );
  },

  sendPasswordResetLink(id: string) {
    return apiRequest<{ message?: string }>(
      `/platform/users/${id}/password/reset-link`,
      {
        method: "POST",
        body: {},
      }
    );
  },

  resetUser2fa(id: string, password: string) {
    return apiRequest<void>(`/platform/users/${id}/2fa/reset`, {
      method: "POST",
      body: { password },
    });
  },

  // Platform Businesses (/platform/tenants)
  listTenants(query?: { page?: number; limit?: number; search?: string; status?: string }) {
    return apiRequest<
      PaginatedResponse<Record<string, unknown>> | Array<Record<string, unknown>>
    >("/platform/tenants", { query });
  },

  createTenant(payload: {
    name: string;
    slug: string;
    /** Without a password the owner is invited by email and chooses one. */
    owner: { name: string; email: string; password?: string };
  }) {
    return apiRequest<Record<string, unknown>>("/platform/tenants", {
      method: "POST",
      body: payload,
    });
  },

  // Suspend / reactivate one business: PATCH /platform/tenants/{id}/status
  suspendTenant(id: string, reason?: string) {
    return apiRequest<Record<string, unknown>>(`/platform/tenants/${id}/status`, {
      method: "PATCH",
      body: reason ? { status: "suspended", reason } : { status: "suspended" },
    });
  },

  resumeTenant(id: string) {
    return apiRequest<Record<string, unknown>>(`/platform/tenants/${id}/status`, {
      method: "PATCH",
      body: { status: "active" },
    });
  },

  inviteTenantOwner(id: string, payload: { email: string; name?: string }) {
    return apiRequest<Record<string, unknown>>(`/platform/tenants/${id}/invites`, {
      method: "POST",
      body: payload,
    });
  },

  // Platform Audit & Policies
  getPlatformAuditStatus() {
    return apiRequest<Record<string, unknown>>("/platform/audit/status");
  },

  listPlatformAudit(query?: { page?: number; limit?: number; action?: string; category?: string }) {
    return apiRequest<PaginatedResponse<AuditHistoryEntry> | AuditHistoryEntry[]>(
      "/platform/audit",
      { query }
    );
  },

  verifyPlatformAudit() {
    return apiRequest<Record<string, unknown>>("/platform/audit/verify", {
      method: "POST",
    });
  },

  // Legal hold is per log ("chain"): our own team's log is "platform", a business's log is its tenant id.
  setLegalHold(payload: { enabled: boolean; reason?: string; tenant_id?: string }) {
    const chain = encodeURIComponent(payload.tenant_id || "platform");
    return apiRequest<Record<string, unknown>>(`/platform/audit/chains/${chain}/hold`, {
      method: "PUT",
      body: payload.enabled
        ? { hold: true, reason: payload.reason || "Compliance review" }
        : { hold: false },
    });
  },

  exportPlatformAudit(format: ExportFormat = "csv") {
    return apiDownload("/platform/audit/export", { format }, `platform-audit.${format}`);
  },
};
