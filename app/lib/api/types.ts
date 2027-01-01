export type UserStatus = "active" | "disabled" | "locked" | "archived";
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

/** The distinct role names, in the order given (the same role held in two places is listed once). */
export function distinctRoleNames(roles?: (string | UserRoleSummary)[]): string[] {
  if (!roles) return [];
  const names = roles.map((r) => (typeof r === "string" ? r : r.role_name || r.role_key || "")).filter(Boolean);
  return Array.from(new Set(names));
}

export function formatUserRoles(roles?: (string | UserRoleSummary)[]): string {
  return distinctRoleNames(roles).join(", ");
}

/** For tight places (the header): the first role and how many more, e.g. "General Manager +2". */
export function shortRoleLabel(roles?: (string | UserRoleSummary)[]): string {
  const names = distinctRoleNames(roles);
  if (names.length === 0) return "";
  return names.length === 1 ? names[0] : `${names[0]} +${names.length - 1}`;
}

export function getUserRoleLabel(user?: IdentityUser | null): string {
  if (!user) return "";
  const fromRoles = shortRoleLabel(user.roles);
  if (fromRoles) return fromRoles;
  if (user.assignments && user.assignments.length > 0) {
    const names = user.assignments
      .map((a) => a.role_name || a.role_key || "")
      .filter(Boolean);
    if (names.length > 0) return Array.from(new Set(names)).join(", ");
  }
  if (user.role_name) return user.role_name;
  if (user.role) return user.role;
  if (user.is_platform_admin || user.realm === "platform") return "Platform Admin";
  return user.auth_method === "pin" ? "Counter staff" : "Team member";
}

export interface IdentityUser {
  id: string;
  two_step?: PersonTwoStep | null;
  name: string;
  email?: string | null;
  phone?: string | null;
  realm?: string;
  role?: string;
  role_name?: string;
  auth_method?: "password" | "pin";
  tenant_id?: string;
  status: UserStatus;
  mfa_enabled?: boolean;
  /** From the server: false when this person holds more access than you, so every change would be refused. */
  can_manage?: boolean;
  mfa?: {
    enabled?: boolean;
    required?: boolean;
    setup_required?: boolean;
    reason?: "platform" | "policy" | "person" | "role" | null;
    setup_deadline?: string | null;
    verified?: boolean;
  };
  must_change_password?: boolean;
  pin_must_change?: boolean;
  has_pin?: boolean;
  phone_verified?: boolean;
  email_verified?: boolean;
  locked?: boolean;
  signed_in_now?: boolean;
  last_activity?: string | null;
  last_login_at?: string | null;
  created_at?: string;
  updated_at?: string;
  assignments?: RoleAssignment[];
  roles?: (string | UserRoleSummary)[];
  permissions?: string[];
  access?: {
    perms?: string[];
    outlets?: Record<string, string[]>;
    limits?: Record<string, unknown>;
    [key: string]: unknown;
  };
  temporary_pin?: string;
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
  device_kind?: string | null;
  auth_method?: string | null;
  ip?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  location?: string | null;
  created_at?: string;
  last_active_at?: string;
  expires_at?: string | null;
  idle_expires_at?: string | null;
  is_current?: boolean;
}

export interface SessionPolicySummary {
  max_devices?: number;
  idle_timeout_minutes?: number;
  absolute_hours?: number;
  [key: string]: unknown;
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
  target_type?: string | null;
  target_id?: string | null;
  ip?: string | null;
  ip_address?: string;
  metadata?: Record<string, unknown>;
  data?: Record<string, unknown> | null;
  created_at: string;
}

export interface PendingEmailChange {
  new_email: string;
  expires_at?: string;
  created_at?: string;
}

export interface TwoFactorStatus {
  enabled: boolean;
  can_disable?: boolean;
  setup_required?: boolean;
  setup_deadline?: string | null;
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

/** The numbers above the staff list (GET /users/summary). */
export interface UserSummary {
  total: number;
  active: number;
  disabled: number;
  locked: number;
  archived: number;
  attention: number;
  without_two_step: number;
  without_pin: number;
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
  /** Only people who need a look: locked, or active and not protected yet (no two-step, or no PIN). */
  attention?: boolean;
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
  action:
    | "disable"
    | "enable"
    | "unlock"
    | "archive"
    | "assign_role"
    | "end_access"
    | "transfer";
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
  property_name?: string;
  /** Active people who can work here (a role for the whole business, its property or this outlet). */
  people_count?: number;
  /** Counters (terminals) here that are not removed. */
  counter_count?: number;
  timezone?: string;
  currency?: string;
  status?: string;
  is_active?: boolean;
  created_at?: string;
}

export interface Property {
  id: string;
  name: string;
  type?: "restaurant" | "hotel" | "camp" | "other";
  code?: string;
  address?: string | null;
  gstin?: string | null;
  is_active?: boolean;
  created_at?: string;
  outlet_count?: number;
  active_outlet_count?: number;
}

export interface OutletCounter {
  id: string;
  name: string;
  kind: string;
  status: "active" | "suspended";
  last_seen_at: string | null;
}
export interface OutletDetail extends Outlet {
  property_is_active?: boolean;
  counters: OutletCounter[];
}
export interface PropertyDetail extends Property {
  outlets: Outlet[];
}

export interface RolePermissionEntry {
  key: string;
  limit?: number | null;
}

export interface Role {
  id: string;
  key?: string;
  name: string;
  description?: string | null;
  permissions?: Array<string | RolePermissionEntry>;
  is_system?: boolean;
  /** true = this business's own changed version of a built-in role (it can be edited). */
  customized?: boolean;
  based_on_role_id?: string | null;
  created_at?: string;
  /** Where YOU may give this role (from the server). Missing on an older server: then nothing is hidden. */
  assignable?: { tenant: boolean; property_ids: string[]; outlet_ids: string[] };
  can_assign?: boolean;
  /** true = back-office role (email sign-in); false = till role (counter PIN is enough). */
  needs_email?: boolean;
  /** How many people of this business have the role right now. Missing on an older server. */
  people_count?: number;
  /** When the business last changed the role; null for built-in roles nobody changed. */
  updated_at?: string | null;
}

export interface Permission {
  key: string;
  name?: string;
  category?: string;
  group?: string;
  description?: string;
  supports_limit?: boolean;
  limit_label?: string;
}

export type DeviceKindKey = "pos" | "waiter" | "kds" | "kiosk" | "manager" | "hub";
export type DeviceStatusKey = "active" | "suspended" | "revoked";

export interface PosDevice {
  id: string;
  name: string;
  kind?: DeviceKindKey | string;
  station?: string | null;
  device_type?: string;
  outlet_id?: string | null;
  outlet_name?: string | null;
  status: DeviceStatusKey | "pending";
  online?: boolean;
  /** Counted by the server clock: show "x seconds ago" from this, not from the clock of this computer. */
  seconds_since_seen?: number | null;
  platform?: string | null;
  os_version?: string | null;
  series_no?: number | null;
  paired_at?: string | null;
  paired_by_name?: string | null;
  last_seen_at?: string | null;
  last_ip?: string | null;
  ip_address?: string | null;
  app_version?: string | null;
  wipe_requested?: boolean;
  wipe_confirmed_at?: string | null;
  revoked_at?: string | null;
  revoked_reason?: string | null;
  created_at?: string;
}

export interface DeviceSessionRow {
  id: string;
  user_id: string;
  user_name: string;
  auth_method: string | null;
  signed_in_at: string;
  last_used_at: string | null;
}

export interface DevicePage {
  data: PosDevice[];
  meta: { page: number; limit: number; total: number; pages: number };
}

export interface DeviceRule {
  offline_hours: number;
  pin_length: number;
  pin_mode: "pin_only" | "name_pin";
  idle_lock_minutes: number;
  max_devices_per_outlet: number;
}
export type PartialDeviceRule = { [K in keyof DeviceRule]: DeviceRule[K] | null };
export interface DevicePolicyView {
  ceiling: DeviceRule;
  effective: DeviceRule;
  by_kind: Record<string, { ceiling: DeviceRule; effective: DeviceRule }>;
  chosen: { kind: string | null; rule: PartialDeviceRule }[];
}

export interface SessionRuleValues {
  max_devices: number;
  on_limit: "block" | "kick_oldest";
  idle_timeout_minutes: number;
  absolute_timeout_days: number;
}
export type PartialSessionRule = { [K in keyof SessionRuleValues]: SessionRuleValues[K] | null };
export interface SessionPolicyEntry {
  role_id: string | null;
  role_key: string | null;
  role_name: string;
  granted: PartialSessionRule | null;
  chosen: PartialSessionRule | null;
  ceiling: SessionRuleValues;
  effective: SessionRuleValues;
}
export interface SessionPolicyFull {
  unrestricted: boolean;
  owner_can_edit: boolean;
  rules: SessionPolicyEntry[];
}

export interface PairingLookup {
  request_id: string;
  platform: string | null;
  app_version: string | null;
  install_id_hint: string | null;
  requested_at: string;
  expires_at: string;
  seconds_left: number;
}

export interface MfaPolicyCoverageItem {
  id: string;
  name: string;
  email?: string | null;
  category?: string;
  covered: boolean;
  mfa_enabled: boolean;
  setup_deadline?: string | null;
}

/** Why and by when one person must use two-step verification (GET /users/:id -> two_step). */
export interface PersonTwoStep {
  enabled: boolean;
  required: boolean;
  by_group: boolean;
  by_person: { grace_days: number } | null;
  by_roles: { role_id: string; role_name: string; grace_days: number }[];
  grace_days: number | null;
  setup_deadline: string | null;
  overdue: boolean;
}

export interface MfaRequirements {
  roles: { role_id: string; key: string; name: string; is_system: boolean; grace_days: number | null; people: number; without_two_step: number }[];
  people: { user_id: string; name: string; email: string | null; grace_days: number; mfa_enabled: boolean }[];
}

export interface MfaPolicyRule {
  required_for?: string;
  grace_days?: number;
}

export interface MfaPolicyResponse {
  effective?: MfaPolicyRule | string;
  floor?: MfaPolicyRule | string;
  chosen?: MfaPolicyRule | string;
  levels?: ({ level: string; meaning: string } | string)[];
  coverage?: MfaPolicyCoverageItem[];
  owner_can_edit?: boolean;
  [key: string]: unknown;
}

export interface AuditStatusResponse {
  chain?: string;
  entries_in_live_log?: number;
  oldest_live_entry_at?: string | null;
  head_seq?: number | null;
  last_checkpoint?: {
    seq?: number;
    taken_at?: string;
    created_at?: string;
    [key: string]: unknown;
  } | string | null;
  last_check?: {
    ok?: boolean;
    at?: string;
    problems?: number;
    checked_at?: string;
    error?: string | null;
    [key: string]: unknown;
  } | null;
  legal_hold?: {
    on?: boolean;
    reason?: string | null;
    since?: string | null;
  } | null;
  rule?: { mode?: "keep" | "archive" | "purge"; live_days?: number; archive_days?: number } | null;
  segments?: { archives_available?: number; archives_expired?: number; receipts?: number; entries_sealed?: number } | null;
  [key: string]: unknown;
}

export interface PairingCode {
  id: string;
  /** Only present in the answer to "create": the server keeps just a hash. */
  code?: string;
  qr_link?: string;
  name?: string;
  kind?: string;
  station?: string | null;
  outlet_id?: string;
  outlet_name?: string;
  created_by_name?: string | null;
  expires_at?: string;
  created_at?: string;
}

export interface TenantInfo {
  id: string;
  name: string;
  slug?: string;
  status?: string;
  created_at?: string;
}

/** One person's access: what their roles give, what is changed for them only, and what they can do right now. */
export interface PersonAccess {
  person: { id: string; name: string };
  roles: { id: string; name: string }[];
  base: { key: string; limit: number | null; from: string[] }[];
  exceptions: { key: string; effect: "allow" | "deny"; limit: number | null }[];
  effective: { key: string; limit: number | null }[];
  summary: { added: number; removed: number; limits_changed: number };
  has_exceptions: boolean;
  can_change: boolean;
}


/* ------------------------------ audit log ------------------------------ */
export interface AuditFilters {
  q?: string;
  from?: string;
  to?: string;
  category?: string;
  action?: string;
  actor_user_id?: string;
  target_id?: string;
  target_type?: string;
  sort?: "newest" | "oldest";
}
export interface AuditEntryRow {
  id: number;
  seq: number;
  category: string;
  action: string;
  actor_user_id: string | null;
  actor_name: string | null;
  actor_email: string | null;
  target_type: string | null;
  target_id: string | null;
  target_name: string | null;
  data: Record<string, unknown> | null;
  ip: string | null;
  created_at: string;
}
export interface AuditEntryDetail extends AuditEntryRow {
  integrity: { prev_hash: string; row_hash: string; key_id: string; legacy: boolean; hash_ok: boolean | null; links_to_previous: boolean | null };
}
export interface AuditPage {
  data: AuditEntryRow[];
  meta: { page: number; limit: number; total: number; pages: number };
}
export interface AuditActionCatalog {
  categories: { key: string; meaning: string }[];
  actions: { action: string; category: string; count: number }[];
}
export interface AuditVerifyReport {
  ok: boolean;
  scope: "full" | "recent";
  entries_checked: number;
  checkpoints_checked: number;
  segments_checked: number;
  problems: { kind: string; seq: number | null; message: string }[];
  more_problems: number;
  verified_at: string;
}
export interface AuditRule {
  mode: "keep" | "archive" | "purge";
  live_days: number;
  archive_days: number;
}
export interface AuditPolicyView {
  effective: AuditRule;
  floor: AuditRule;
  chosen: { mode: AuditRule["mode"] | null; live_days: number | null; archive_days: number | null };
  modes: { mode: AuditRule["mode"]; meaning: string }[];
  ranges: { live_days: { min: number; max: number }; archive_days: { min: number; max: number; forever: 0 } };
  preview: { live_entries: number; would_seal_entries: number; would_expire_files: number; blocked: "keep" | "hold" | "integrity" | null; cutoff: string };
  legal_hold: boolean;
  owner_can_edit: boolean;
}
export interface AuditSegment {
  id: string;
  from_seq: number;
  to_seq: number;
  entries: number;
  from: string;
  to: string;
  mode: "archive" | "purge";
  state: string;
  state_meaning: string;
  bytes: number | null;
  sealed_at: string;
  expired_at: string | null;
  keeps_until: string | null;
}
export interface AuditSegmentPage {
  data: AuditSegment[];
  meta: { page: number; limit: number; total: number; pages: number };
}
export interface AuditSegmentCheck {
  ok: boolean;
  entries_checked: number;
  problems: { kind: string; seq: number | null; message: string }[];
  note?: string;
}

export interface DevicePresence {
  server_time: string;
  online_seconds: number;
  data: Array<{ id: string; status: DeviceStatusKey | "pending"; wipe_requested: boolean; last_seen_at: string | null; app_version: string | null; online: boolean; seconds_since_seen: number | null }>;
}
