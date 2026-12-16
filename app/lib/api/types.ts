export type UserStatus = "active" | "disabled" | "invited" | "archived";
export type ScopeType = "tenant" | "property" | "outlet";
export type ExportFormat = "csv" | "json" | "ndjson" | "xlsx" | "pdf";
export type OtpChannel = "sms" | "whatsapp";

export interface RoleAssignmentInput {
  role_id: string;
  scope_type: ScopeType;
  scope_id?: string | null;
  starts_at?: string;
  ends_at?: string | null;
  reason?: string;
}

export interface RoleAssignment {
  id: string;
  role_id: string;
  role_key?: string;
  role_name?: string;
  scope_type: ScopeType;
  scope_id?: string | null;
  scope_name?: string | null;
  starts_at?: string;
  ends_at?: string | null;
  status?: "upcoming" | "active" | "ended";
  reason?: string | null;
  created_at?: string;
}

export interface UserRoleSummary {
  user_id?: string;
  role_key?: string;
  role_name?: string;
  scope_type?: ScopeType;
  scope_name?: string | null;
  ends_at?: string | null;
  status?: string;
}

export function formatUserRoles(roles?: (string | UserRoleSummary)[]): string {
  if (!roles || roles.length === 0) return "";
  return roles
    .map((r) => (typeof r === "string" ? r : r.role_name || r.role_key || ""))
    .filter(Boolean)
    .join(", ");
}

export interface IdentityUser {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  realm?: string;
  tenant_id?: string;
  status: UserStatus;
  mfa_enabled?: boolean;
  mfa?: {
    enabled?: boolean;
    required?: boolean;
    setup_required?: boolean;
    verified?: boolean;
  };
  must_change_password?: boolean;
  pin_must_change?: boolean;
  has_pin?: boolean;
  locked?: boolean;
  last_login_at?: string | null;
  created_at?: string;
  updated_at?: string;
  assignments?: RoleAssignment[];
  roles?: (string | UserRoleSummary)[];
  permissions?: string[];
  access?: Record<string, unknown>;
  is_platform_admin?: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  items?: T[];
  total?: number;
  page?: number;
  limit?: number;
  total_pages?: number;
  meta?: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface UserSession {
  id: string;
  device_name?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  location?: string | null;
  created_at?: string;
  last_active_at?: string;
  is_current?: boolean;
}

export interface StaffInvite {
  id: string;
  email: string;
  name?: string | null;
  status: "pending" | "accepted" | "cancelled" | "expired";
  assignment?: RoleAssignmentInput;
  role_name?: string;
  expires_at?: string;
  created_at?: string;
}

export interface AuditHistoryEntry {
  id: string;
  category?: string;
  action: string;
  actor_name?: string;
  target_name?: string;
  ip_address?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface PendingEmailChange {
  new_email: string;
  expires_at?: string;
  created_at?: string;
}

export interface TwoFactorStatus {
  enabled: boolean;
  recovery_codes_remaining?: number;
  verified_at?: string | null;
}

export interface TwoFactorSetupResponse {
  secret: string;
  qr_code_url?: string;
  otpauth_uri?: string;
  otpauth_url?: string;
}

export interface LoginResponse {
  access_token?: string;
  refresh_token?: string;
  token_type?: string;
  expires_in?: number;
  user?: IdentityUser;
  mfa_required?: boolean;
  mfa_token?: string;
}

export interface UsersListQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: UserStatus | "all";
  include_archived?: boolean;
  role_id?: string;
  role_key?: string;
  outlet_id?: string;
  has_email?: boolean;
  mfa?: boolean;
  never_signed_in?: boolean;
  inactive_days?: number;
  created_from?: string;
  created_to?: string;
  sort?: string;
  order?: "asc" | "desc";
}

export interface CreateUserPayload {
  name: string;
  email?: string;
  password?: string;
  pin?: string;
  must_change_password?: boolean;
  phone?: string;
  assignment?: RoleAssignmentInput;
}

export interface UpdateUserPayload {
  name?: string;
  phone?: string;
  email?: string;
  password?: string;
}

export interface BulkUsersPayload {
  action: "disable" | "archive" | "assign_role" | "end_access" | "transfer";
  user_ids: string[];
  params?: Record<string, unknown>;
  dry_run?: boolean;
  password?: string;
}

export interface OffboardingPreview {
  user_id?: string;
  active_sessions?: number;
  active_assignments?: number;
  pending_invites?: number;
  warnings?: string[];
  [key: string]: unknown;
}

export interface Outlet {
  id: string;
  name: string;
  code?: string;
  property_id?: string | null;
  timezone?: string;
  currency?: string;
  status?: string;
  is_active?: boolean;
  created_at?: string;
}

export interface Property {
  id: string;
  name: string;
  code?: string;
  address?: string;
  created_at?: string;
}

export interface Role {
  id: string;
  key?: string;
  name: string;
  description?: string | null;
  permissions?: string[];
  is_system?: boolean;
  created_at?: string;
}

export interface Permission {
  key: string;
  name?: string;
  category?: string;
  description?: string;
}

export interface PosDevice {
  id: string;
  name: string;
  device_type?: string;
  outlet_id?: string | null;
  outlet_name?: string | null;
  status: "active" | "suspended" | "revoked" | "pending";
  last_seen_at?: string | null;
  ip_address?: string | null;
  app_version?: string | null;
  created_at?: string;
}

export interface PairingCode {
  id: string;
  code: string;
  qr_link?: string;
  name?: string;
  kind?: string;
  outlet_id?: string;
  expires_at?: string;
  used?: boolean;
  created_at?: string;
}

export interface TenantInfo {
  id: string;
  name: string;
  slug?: string;
  status?: string;
  created_at?: string;
}
