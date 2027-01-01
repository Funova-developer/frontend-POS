import { apiDownload, apiRequest } from "../apiClient";
import {
  AuditHistoryEntry,
  BulkUsersPayload,
  CreateUserPayload,
  ExportFormat,
  IdentityUser,
  OffboardingPreview,
  PaginatedResponse,
  PendingEmailChange,
  PersonAccess,
  RoleAssignment,
  RoleAssignmentInput,
  StaffInvite,
  UpdateUserPayload,
  UserSession,
  UsersListQuery,
  UserSummary,
} from "./types";

export const usersApi = {
  listUsers(query?: UsersListQuery) {
    return apiRequest<PaginatedResponse<IdentityUser> | IdentityUser[]>("/users", {
      query,
    });
  },

  /** Counts for the cards above the list: the same people the list shows you. */
  userSummary(outletId?: string) {
    return apiRequest<UserSummary>(`/users/summary${outletId ? `?outlet_id=${encodeURIComponent(outletId)}` : ""}`);
  },

  exportUsers(query?: UsersListQuery & { format?: ExportFormat }) {
    const fmt = query?.format || "csv";
    return apiDownload("/users/export", { ...query, format: fmt }, `users.${fmt}`);
  },

  createUser(payload: CreateUserPayload) {
    return apiRequest<IdentityUser>("/users", {
      method: "POST",
      body: payload,
    });
  },

  /** What this person can do: from their roles, plus anything changed for them only. */
  getAccess(id: string) {
    return apiRequest<PersonAccess>(`/users/${id}/permissions`);
  },
  /** Send the complete list of what the person should be able to do. */
  setAccess(id: string, permissions: { key: string; limit: number | null }[]) {
    return apiRequest<PersonAccess>(`/users/${id}/permissions`, { method: "PUT", body: { permissions } });
  },
  /** Drop every change made for this person: they get exactly what their roles give. */
  resetAccess(id: string) {
    return apiRequest<PersonAccess>(`/users/${id}/permissions`, { method: "DELETE" });
  },

  getUser(id: string) {
    return apiRequest<IdentityUser>(`/users/${id}`);
  },

  updateUser(id: string, payload: UpdateUserPayload) {
    return apiRequest<IdentityUser>(`/users/${id}`, {
      method: "PATCH",
      body: payload,
    });
  },

  bulkUsers(payload: BulkUsersPayload) {
    return apiRequest<{ total?: number; succeeded?: number; failed?: number; results?: unknown[] }>("/users/bulk", {
      method: "POST",
      body: payload,
    });
  },

  disableUser(id: string, reason?: string) {
    return apiRequest<void>(`/users/${id}/disable`, {
      method: "POST",
      body: reason ? { reason } : {},
    });
  },

  enableUser(id: string) {
    return apiRequest<void>(`/users/${id}/enable`, { method: "POST" });
  },

  unlockUser(id: string) {
    return apiRequest<void>(`/users/${id}/unlock`, { method: "POST" });
  },

  getOffboarding(id: string) {
    return apiRequest<OffboardingPreview>(`/users/${id}/offboarding`);
  },

  archiveUser(id: string, payload: { reason?: string; password: string }) {
    return apiRequest<void>(`/users/${id}/archive`, {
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
    return apiRequest<IdentityUser>(`/users/${id}/restore`, {
      method: "POST",
      body: payload,
    });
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
      `/users/${id}/history`,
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
      `/users/${id}/history/export`,
      { ...query, format: fmt },
      `user-${id}-history.${fmt}`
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
      `/users/${id}/assignments`,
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
      `/users/${id}/assignments/export`,
      { ...query, format: fmt },
      `user-${id}-assignments.${fmt}`
    );
  },

  assignRole(id: string, payload: RoleAssignmentInput) {
    return apiRequest<RoleAssignment>(`/users/${id}/assignments`, {
      method: "POST",
      body: payload,
    });
  },

  updateAssignment(
    id: string,
    assignmentId: string,
    payload: { ends_at?: string | null; reason?: string | null }
  ) {
    return apiRequest<RoleAssignment>(
      `/users/${id}/assignments/${assignmentId}`,
      {
        method: "PATCH",
        body: payload,
      }
    );
  },

  deleteAssignment(id: string, assignmentId: string) {
    return apiRequest<void>(`/users/${id}/assignments/${assignmentId}`, {
      method: "DELETE",
    });
  },

  transferUser(
    id: string,
    payload: {
      from_outlet_id: string;
      to_outlet_id: string;
      role_ids?: string[];
    }
  ) {
    return apiRequest<void>(`/users/${id}/transfer`, {
      method: "POST",
      body: payload,
    });
  },

  requestUserEmailChange(
    id: string,
    payload: { new_email: string; password: string }
  ) {
    return apiRequest<PendingEmailChange>(`/users/${id}/email-change`, {
      method: "POST",
      body: payload,
    });
  },

  /** The backend answers { pending: {...} | null }; we hand back just the pending change, or null. */
  async getUserEmailChange(id: string): Promise<PendingEmailChange | null> {
    const res = await apiRequest<{ pending?: PendingEmailChange | null } | PendingEmailChange | null>(`/users/${id}/email-change`);
    if (!res) return null;
    if ("pending" in res) return res.pending ?? null;
    return (res as PendingEmailChange).new_email ? (res as PendingEmailChange) : null;
  },

  cancelUserEmailChange(id: string) {
    return apiRequest<void>(`/users/${id}/email-change`, { method: "DELETE" });
  },

  setTemporaryPassword(id: string, password?: string) {
    return apiRequest<{ temporary_password?: string }>(
      `/users/${id}/password/temporary`,
      {
        method: "POST",
        body: password ? { password } : {},
      }
    );
  },

  sendPasswordResetLink(id: string) {
    return apiRequest<{ message?: string }>(`/users/${id}/password/reset-link`, {
      method: "POST",
      body: {},
    });
  },

  resetUser2fa(id: string, password: string) {
    return apiRequest<void>(`/users/${id}/2fa/reset`, {
      method: "POST",
      body: { password },
    });
  },

  resetUserPin(id: string, pin?: string) {
    return apiRequest<{ pin?: string }>(`/users/${id}/pin/reset`, {
      method: "POST",
      body: pin ? { pin } : {},
    });
  },

  // User Sessions
  getUserSessions(id: string) {
    return apiRequest<{ data: UserSession[] } | UserSession[]>(
      `/users/${id}/sessions`
    );
  },

  revokeUserSession(id: string, sessionId: string) {
    return apiRequest<void>(`/users/${id}/sessions/${sessionId}`, {
      method: "DELETE",
    });
  },

  revokeAllUserSessions(id: string) {
    return apiRequest<void>(`/users/${id}/sessions/revoke-all`, {
      method: "POST",
    });
  },

  // Staff Invites
  listInvites(query?: {
    page?: number;
    limit?: number;
    status?: "pending" | "accepted" | "cancelled" | "expired";
  }) {
    return apiRequest<PaginatedResponse<StaffInvite> | StaffInvite[]>(
      "/invites",
      { query }
    );
  },

  sendInvite(payload: {
    email: string;
    name?: string;
    assignment: RoleAssignmentInput;
  }) {
    return apiRequest<StaffInvite>("/invites", {
      method: "POST",
      body: payload,
    });
  },

  resendInvite(id: string) {
    return apiRequest<void>(`/invites/${id}/resend`, { method: "POST" });
  },

  cancelInvite(id: string) {
    return apiRequest<void>(`/invites/${id}`, { method: "DELETE" });
  },
};
