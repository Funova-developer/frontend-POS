"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FaDownload,
  FaHistory,
  FaKey,
  FaLockOpen,
  FaPlus,
  FaShieldAlt,
  FaTrash,
  FaUserCheck,
  FaUserSlash,
  FaUsers,
} from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import PageHeader from "./PageHeader";
import PasswordInput from "./PasswordInput";
import SecretDialog from "./ui/SecretDialog";
import { orgApi } from "../lib/api/orgApi";
import {
  AuditHistoryEntry,
  ExportFormat,
  formatUserRoles,
  IdentityUser,
  OffboardingPreview,
  Outlet,
  PendingEmailChange,
  Role,
  RoleAssignment,
  ScopeType,
  UserSession,
  UserStatus,
} from "../lib/api/types";
import { usersApi } from "../lib/api/usersApi";
import { ApiError } from "../lib/apiClient";
import {
  hasErrors,
  validateEmail,
  validatePassword,
  validatePhone,
  validatePin,
  validateRequired,
  ValidationErrors,
} from "../lib/validation";

export default function UsersView({ searchQuery }: { searchQuery: string }) {
  const { isAuthenticated, hasPerm } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState<IdentityUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<UserStatus | "all">("all");
  const [roleFilter, setRoleFilter] = useState("");
  const [outletFilter, setOutletFilter] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "created_at" | "last_login_at" | "status" | "email">("created_at");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [generatedPinInfo, setGeneratedPinInfo] = useState<{ name: string; pin: string } | null>(null);

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPin, setNewPin] = useState("");
  const [newRoleId, setNewRoleId] = useState("");
  const [createErrors, setCreateErrors] = useState<ValidationErrors>({});

  // Detail modal
  const [activeUser, setActiveUser] = useState<IdentityUser | null>(null);
  const [detailTab, setDetailTab] = useState<
    "overview" | "credentials" | "assignments" | "sessions" | "history"
  >("overview");
  const [assignments, setAssignments] = useState<RoleAssignment[]>([]);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [history, setHistory] = useState<AuditHistoryEntry[]>([]);
  const [offboarding, setOffboarding] = useState<OffboardingPreview | null>(null);
  const [pendingEmail, setPendingEmail] = useState<PendingEmailChange | null>(null);

  // Sub-forms inside detail modal
  const [adminPassword, setAdminPassword] = useState("");
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [assignRoleId, setAssignRoleId] = useState("");
  const [assignScopeType, setAssignScopeType] = useState<ScopeType>("outlet");
  const [assignScopeId, setAssignScopeId] = useState("");
  const [transferFrom, setTransferFrom] = useState("");
  const [transferTo, setTransferTo] = useState("");
  const [targetNewEmail, setTargetNewEmail] = useState("");
  const [bulkAction, setBulkAction] = useState<
    "disable" | "enable" | "unlock" | "archive" | "assign_role" | "end_access" | "transfer"
  >("disable");

  const notify = useCallback(
    (type: "ok" | "err", text: string) => {
      if (type === "ok") toast.success(text);
      else toast.error(text);
    },
    [toast]
  );

  const loadUsers = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [res, rolesRes, outletsRes] = await Promise.allSettled([
        usersApi.listUsers({
          page,
          limit: 15,
          search: searchQuery.trim() || undefined,
          status: statusFilter,
          role_id: roleFilter || undefined,
          outlet_id: outletFilter || undefined,
          sort: sortBy,
          order: sortOrder,
        }),
        orgApi.listRoles(),
        orgApi.listOutlets(),
      ]);
      if (res.status === "fulfilled") {
        const val = res.value;
        const list = Array.isArray(val)
          ? val
          : val.data || val.items || [];
        setUsers(list);
        if (!Array.isArray(val)) {
          setTotalUsers(val.meta?.total ?? val.total ?? list.length);
          setTotalPages(val.meta?.pages ?? val.total_pages ?? 1);
        } else {
          setTotalUsers(list.length);
          setTotalPages(1);
        }
      } else {
        throw res.reason;
      }
      if (rolesRes.status === "fulfilled") setRoles(rolesRes.value);
      if (outletsRes.status === "fulfilled") setOutlets(outletsRes.value);
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, page, searchQuery, statusFilter, roleFilter, outletFilter, sortBy, sortOrder, notify]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadUsers();
    }, 0);
    return () => clearTimeout(id);
  }, [loadUsers]);

  const openUserDetail = async (user: IdentityUser) => {
    setActiveUser(user);
    setEditName(user.name);
    setEditPhone(user.phone || "");
    setDetailTab("overview");
    setOffboarding(null);
    try {
      const [full, assignRes, sessRes, histRes, emailRes] = await Promise.allSettled([
        usersApi.getUser(user.id),
        usersApi.getUserAssignments(user.id),
        usersApi.getUserSessions(user.id),
        usersApi.getUserHistory(user.id, { limit: 20 }),
        usersApi.getUserEmailChange(user.id),
      ]);
      if (full.status === "fulfilled") {
        setActiveUser(full.value);
        setEditName(full.value.name);
        setEditPhone(full.value.phone || "");
      }
      if (assignRes.status === "fulfilled") {
        setAssignments(
          Array.isArray(assignRes.value)
            ? assignRes.value
            : assignRes.value.data || assignRes.value.items || []
        );
      }
      if (sessRes.status === "fulfilled") {
        setSessions(
          Array.isArray(sessRes.value)
            ? sessRes.value
            : sessRes.value.sessions || []
        );
      }
      if (histRes.status === "fulfilled") {
        setHistory(
          Array.isArray(histRes.value)
            ? histRes.value
            : histRes.value.data || histRes.value.items || []
        );
      }
      if (emailRes.status === "fulfilled") {
        setPendingEmail(emailRes.value);
      }
    } catch {
      // Partial failures handled
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const hasEmail = Boolean(newEmail.trim());
    const errs: ValidationErrors = {
      newName: validateRequired(newName, "Full name", 2),
      newEmail: validateEmail(newEmail, false),
      newPhone: validatePhone(newPhone, false),
      newPassword: hasEmail
        ? validatePassword(newPassword, { required: true, minLength: 8 })
        : newPassword
        ? "Password is only allowed when an email is provided."
        : undefined,
      newPin: validatePin(newPin, false),
    };
    setCreateErrors(errs);
    if (hasErrors(errs)) {
      notify("err", "Please fix the highlighted user fields.");
      return;
    }
    try {
      const created = await usersApi.createUser({
        name: newName.trim(),
        email: newEmail.trim() || undefined,
        phone: newPhone.trim() || undefined,
        password: hasEmail ? newPassword : undefined,
        pin: newPin.trim() || undefined,
        must_change_password: hasEmail ? true : undefined,
        assignment: newRoleId.trim()
          ? { role_id: newRoleId.trim(), scope_type: "tenant" }
          : undefined,
      });
      if (created.temporary_pin) {
        setGeneratedPinInfo({ name: created.name, pin: created.temporary_pin });
      }
      setShowCreate(false);
      setNewName("");
      setNewEmail("");
      setNewPhone("");
      setNewPassword("");
      setNewPin("");
      setNewRoleId("");
      setCreateErrors({});
      notify("ok", "Staff user created.");
      await loadUsers();
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Could not create user.");
    }
  };

  const handleExport = async (format: ExportFormat) => {
    try {
      const res = await usersApi.exportUsers({
        search: searchQuery.trim() || undefined,
        status: statusFilter,
        role_id: roleFilter || undefined,
        outlet_id: outletFilter || undefined,
        sort: sortBy,
        order: sortOrder,
        format,
      });
      if (res.truncated) {
        toast.success(
          "Export downloaded (truncated)",
          `Exported ${res.rows ?? "maximum"} rows. Narrow your filters to export all records.`
        );
      } else {
        toast.success("Export downloaded", res.filename);
      }
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Export failed.");
    }
  };

  const handleBulkAction = async (dryRun = false) => {
    if (selectedIds.length === 0) return;
    try {
      const res = await usersApi.bulkUsers({
        action: bulkAction,
        user_ids: selectedIds,
        dry_run: dryRun,
        password: bulkAction === "archive" && !dryRun ? adminPassword || undefined : undefined,
      });
      if (dryRun) {
        toast.success(
          "Dry-run preview complete",
          `${res.processed ?? selectedIds.length} user(s) would be affected by "${bulkAction}".`
        );
        return;
      }
      setSelectedIds([]);
      notify("ok", `Bulk action "${bulkAction}" executed (${res.processed ?? selectedIds.length} processed).`);
      await loadUsers();
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Bulk action failed.");
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  if (!isAuthenticated) {
    return (
      <div className="pos-surface p-5 text-center">
        <FaUsers size={32} style={{ color: "var(--accent)" }} className="mb-3" />
        <h2 className="h5 fw-bold mb-2">Staff &amp; User Directory</h2>
        <p className="mb-0" style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
          Sign in to your FoodPilot backend at <code>http://localhost:4000</code> to manage tenant users, roles, sessions, and audit logs.
        </p>
      </div>
    );
  }

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        badge="Team Directory"
        title="Staff & User Management"
        subtitle="Create staff accounts, assign outlet roles, manage PINs, and inspect user audit history."
        icon={<FaUsers size={11} />}
      />

      <SecretDialog
        open={Boolean(generatedPinInfo)}
        title={`Till PIN for ${generatedPinInfo?.name || "Staff"}`}
        subtitle="Share this one-time PIN with the staff member. They will be asked to set their own PIN on first sign-in."
        secretLabel="One-Time Till PIN"
        secretValue={generatedPinInfo?.pin || ""}
        onClose={() => setGeneratedPinInfo(null)}
      />

      {/* Top Toolbar */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="df-seg-group overflow-auto">
          {(["all", "active", "disabled", "locked", "archived"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setStatusFilter(s);
                setPage(1);
              }}
              className={`df-seg-btn text-capitalize ${statusFilter === s ? "active" : ""}`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="pos-input px-2 py-1"
            style={{ fontSize: "0.8rem", height: 36 }}
            aria-label="Filter by role"
          >
            <option value="">All Roles</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>

          <select
            value={outletFilter}
            onChange={(e) => {
              setOutletFilter(e.target.value);
              setPage(1);
            }}
            className="pos-input px-2 py-1"
            style={{ fontSize: "0.8rem", height: 36 }}
            aria-label="Filter by outlet"
          >
            <option value="">All Outlets</option>
            {outlets.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>

          <select
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [s, o] = e.target.value.split(":") as [typeof sortBy, typeof sortOrder];
              setSortBy(s);
              setSortOrder(o);
            }}
            className="pos-input px-2 py-1"
            style={{ fontSize: "0.8rem", height: 36 }}
            aria-label="Sort users"
          >
            <option value="created_at:desc">Newest First</option>
            <option value="name:asc">Name (A–Z)</option>
            <option value="last_login_at:desc">Last Sign-In</option>
            <option value="status:asc">Status</option>
          </select>

          {hasPerm("user.export") && (
            <div className="dropdown">
              <button
                type="button"
                className="pos-btn-icon px-3 py-2 dropdown-toggle d-flex align-items-center gap-2"
                data-bs-toggle="dropdown"
                style={{ fontSize: "0.82rem" }}
              >
                <FaDownload size={12} />
                <span>Export</span>
              </button>
              <ul className="dropdown-menu dropdown-menu-end">
                {(["csv", "json", "ndjson", "xlsx", "pdf"] as ExportFormat[]).map((fmt) => (
                  <li key={fmt}>
                    <button
                      type="button"
                      className="dropdown-item text-uppercase"
                      style={{ fontSize: "0.8rem" }}
                      onClick={() => handleExport(fmt)}
                    >
                      {fmt}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {hasPerm("user.manage") && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="pos-btn-primary px-3 py-2 d-flex align-items-center gap-2"
              style={{ fontSize: "0.82rem" }}
            >
              <FaPlus size={12} />
              <span>New User</span>
            </button>
          )}
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="pos-surface p-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
          <span className="fw-semibold tabular-nums" style={{ fontSize: "0.84rem" }}>
            {selectedIds.length} user(s) selected
          </span>
          <div className="d-flex align-items-center gap-2">
            <select
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value as typeof bulkAction)}
              className="pos-input px-2 py-1"
              style={{ fontSize: "0.82rem" }}
            >
              <option value="disable">Disable</option>
              <option value="enable">Enable</option>
              <option value="unlock">Unlock</option>
              <option value="archive">Archive</option>
              <option value="assign_role">Assign Role</option>
              <option value="end_access">End Access</option>
              <option value="transfer">Transfer</option>
            </select>
            {bulkAction === "archive" && (
              <div style={{ width: 180 }}>
                <PasswordInput
                  placeholder="Password *"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="py-1"
                  style={{ fontSize: "0.8rem" }}
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => void handleBulkAction(true)}
              className="pos-btn-icon px-3 py-1"
              style={{ fontSize: "0.8rem" }}
            >
              Preview
            </button>
            <button
              type="button"
              onClick={() => void handleBulkAction(false)}
              className="pos-btn-primary px-3 py-1"
              style={{ fontSize: "0.8rem" }}
            >
              Run Bulk Action
            </button>
          </div>
        </div>
      )}

      {/* Users Table */}
      <div className="pos-surface p-3 p-md-4">
        <div className="table-responsive">
          <table className="table pos-table align-middle mb-0" style={{ color: "var(--text-primary)" }}>
            <thead>
              <tr style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                <th style={{ width: 36 }}></th>
                <th>Staff Member</th>
                <th>Contact</th>
                <th>Status</th>
                <th>2FA / PIN</th>
                <th className="text-end">Manage</th>
              </tr>
            </thead>
            <tbody style={{ fontSize: "0.86rem" }}>
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-4" style={{ color: "var(--text-secondary)" }}>
                    Loading staff directory...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4" style={{ color: "var(--text-secondary)" }}>
                    No users found for this filter.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(u.id)}
                        onChange={() => toggleSelect(u.id)}
                        className="form-check-input"
                      />
                    </td>
                    <td>
                      <div className="fw-semibold">{u.name}</div>
                      <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>
                        {formatUserRoles(u.roles) || u.id.slice(0, 8)}
                      </div>
                    </td>
                    <td>
                      <div>{u.email || "—"}</div>
                      <div className="tabular-nums" style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                        {u.phone || "No phone"}
                      </div>
                    </td>
                    <td>
                      <span
                        className="badge rounded-pill text-capitalize"
                        style={{
                          background: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                      {u.mfa_enabled ? "2FA On" : "No 2FA"} · {u.has_pin ? "PIN Set" : "No PIN"}
                    </td>
                    <td className="text-end">
                      <button
                        type="button"
                        onClick={() => openUserDetail(u)}
                        className="pos-btn-icon px-3 py-1"
                        style={{ fontSize: "0.78rem" }}
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="d-flex justify-content-between align-items-center mt-3">
          <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }} className="tabular-nums">
            Total: {totalUsers} staff
          </span>
          <div className="d-flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="pos-btn-icon px-3 py-1"
              style={{ fontSize: "0.8rem" }}
            >
              Prev
            </button>
            <span className="align-self-center tabular-nums" style={{ fontSize: "0.8rem" }}>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="pos-btn-icon px-3 py-1"
              style={{ fontSize: "0.8rem" }}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Create User Modal */}
      {showCreate && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(0,0,0,0.55)", zIndex: 1070 }}
        >
          <form onSubmit={handleCreateUser} noValidate className="pos-surface p-4 w-100" style={{ maxWidth: 460 }}>
            <h3 className="h5 fw-bold mb-3">Create Staff User</h3>
            <div className="d-flex flex-column gap-3">
              <div>
                <input
                  type="text"
                  placeholder="Full name *"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (createErrors.newName) setCreateErrors((p) => ({ ...p, newName: undefined }));
                  }}
                  className={`pos-input w-100 px-3 py-2 ${createErrors.newName ? "is-invalid" : ""}`}
                />
                {createErrors.newName && <div className="pos-field-error">{createErrors.newName}</div>}
              </div>
              <div>
                <input
                  type="email"
                  placeholder="Email (optional)"
                  value={newEmail}
                  onChange={(e) => {
                    setNewEmail(e.target.value);
                    if (createErrors.newEmail) setCreateErrors((p) => ({ ...p, newEmail: undefined }));
                  }}
                  className={`pos-input w-100 px-3 py-2 ${createErrors.newEmail ? "is-invalid" : ""}`}
                />
                {createErrors.newEmail && <div className="pos-field-error">{createErrors.newEmail}</div>}
              </div>
              <div>
                <input
                  type="tel"
                  placeholder="Phone (optional)"
                  value={newPhone}
                  onChange={(e) => {
                    setNewPhone(e.target.value);
                    if (createErrors.newPhone) setCreateErrors((p) => ({ ...p, newPhone: undefined }));
                  }}
                  className={`pos-input w-100 px-3 py-2 ${createErrors.newPhone ? "is-invalid" : ""}`}
                />
                {createErrors.newPhone && <div className="pos-field-error">{createErrors.newPhone}</div>}
              </div>
              <div className="row g-2">
                <div className="col-6">
                  <PasswordInput
                    placeholder="Password (min 8 chars)"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (createErrors.newPassword) setCreateErrors((p) => ({ ...p, newPassword: undefined }));
                    }}
                    isInvalid={Boolean(createErrors.newPassword)}
                  />
                  {createErrors.newPassword && <div className="pos-field-error">{createErrors.newPassword}</div>}
                </div>
                <div className="col-6">
                  <input
                    type="text"
                    placeholder="Till PIN (4-8 digits)"
                    value={newPin}
                    onChange={(e) => {
                      setNewPin(e.target.value);
                      if (createErrors.newPin) setCreateErrors((p) => ({ ...p, newPin: undefined }));
                    }}
                    className={`pos-input w-100 px-3 py-2 tabular-nums ${createErrors.newPin ? "is-invalid" : ""}`}
                  />
                  {createErrors.newPin && <div className="pos-field-error">{createErrors.newPin}</div>}
                </div>
              </div>
              <select
                value={newRoleId}
                onChange={(e) => setNewRoleId(e.target.value)}
                className="pos-input px-3 py-2"
              >
                <option value="">Select Role (optional)</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="d-flex gap-2 mt-4">
              <button type="button" onClick={() => setShowCreate(false)} className="pos-btn-icon flex-grow-1 py-2">
                Cancel
              </button>
              <button type="submit" className="pos-btn-primary flex-grow-1 py-2">
                Create User
              </button>
            </div>
          </form>
        </div>
      )}

      {/* User Detail Modal */}
      {activeUser && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: "rgba(0,0,0,0.55)", zIndex: 1070 }}
        >
          <div
            className="pos-surface p-4 w-100 overflow-auto"
            style={{ maxWidth: 760, maxHeight: "90vh" }}
          >
            <div className="d-flex justify-content-between align-items-start mb-3">
              <div>
                <h3 className="h5 fw-bold mb-1">{activeUser.name}</h3>
                <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                  {activeUser.email || "No email"} · Status: <strong>{activeUser.status}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveUser(null)}
                className="pos-btn-icon px-3 py-1"
                style={{ fontSize: "0.8rem" }}
              >
                Close
              </button>
            </div>

            <div className="d-flex flex-wrap gap-2 mb-3 pb-2 border-bottom" style={{ borderColor: "var(--border-color)" }}>
              {(["overview", "credentials", "assignments", "sessions", "history"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDetailTab(t)}
                  className={`pos-pill text-capitalize ${detailTab === t ? "active" : ""}`}
                >
                  {t}
                </button>
              ))}
            </div>

            {detailTab === "overview" && (
              <div className="d-flex flex-column gap-3">
                <div className="row g-2">
                  <div className="col-sm-5">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Name"
                      className="pos-input w-100 px-3 py-2"
                    />
                  </div>
                  <div className="col-sm-4">
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="Phone"
                      className="pos-input w-100 px-3 py-2"
                    />
                  </div>
                  <div className="col-sm-3">
                    <button
                      type="button"
                      onClick={async () => {
                        await usersApi.updateUser(activeUser.id, {
                          name: editName,
                          phone: editPhone || undefined,
                        });
                        notify("ok", "User updated.");
                        await loadUsers();
                      }}
                      className="pos-btn-primary w-100 py-2"
                      style={{ fontSize: "0.82rem" }}
                    >
                      Save
                    </button>
                  </div>
                </div>

                <div className="d-flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await usersApi.enableUser(activeUser.id);
                      notify("ok", "User enabled.");
                      await loadUsers();
                    }}
                    className="pos-btn-icon px-3 py-1 d-flex align-items-center gap-1"
                    style={{ fontSize: "0.8rem" }}
                  >
                    <FaUserCheck size={12} /> Enable
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await usersApi.disableUser(activeUser.id, "Disabled by manager");
                      notify("ok", "User disabled.");
                      await loadUsers();
                    }}
                    className="pos-btn-icon px-3 py-1 d-flex align-items-center gap-1"
                    style={{ fontSize: "0.8rem" }}
                  >
                    <FaUserSlash size={12} /> Disable
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await usersApi.unlockUser(activeUser.id);
                      notify("ok", "User unlocked.");
                    }}
                    className="pos-btn-icon px-3 py-1 d-flex align-items-center gap-1"
                    style={{ fontSize: "0.8rem" }}
                  >
                    <FaLockOpen size={12} /> Unlock
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const prev = await usersApi.getOffboarding(activeUser.id);
                      setOffboarding(prev);
                    }}
                    className="pos-btn-icon px-3 py-1"
                    style={{ fontSize: "0.8rem" }}
                  >
                    Preview Offboarding
                  </button>
                </div>

                {offboarding && (
                  <pre className="pos-surface-muted p-2 mb-0" style={{ fontSize: "0.75rem" }}>
                    {JSON.stringify(offboarding, null, 2)}
                  </pre>
                )}

                <div className="pos-surface-muted p-3">
                  <div className="fw-semibold mb-2" style={{ fontSize: "0.82rem" }}>
                    Archive / Restore (Requires Current Password)
                  </div>
                  <div className="d-flex flex-wrap gap-2">
                    <div className="flex-grow-1">
                      <PasswordInput
                        placeholder="Your current password"
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        className="py-1"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await usersApi.archiveUser(activeUser.id, { password: adminPassword });
                        notify("ok", "User archived.");
                        await loadUsers();
                      }}
                      className="pos-btn-icon px-3 py-1 text-danger"
                      style={{ fontSize: "0.8rem" }}
                    >
                      Archive
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await usersApi.restoreUser(activeUser.id, {
                          password: adminPassword,
                          give_pin: true,
                        });
                        notify("ok", "User restored.");
                        await loadUsers();
                      }}
                      className="pos-btn-primary px-3 py-1"
                      style={{ fontSize: "0.8rem" }}
                    >
                      Restore
                    </button>
                  </div>
                </div>

                <div className="pos-surface-muted p-3">
                  <div className="fw-semibold mb-2" style={{ fontSize: "0.82rem" }}>
                    Transfer Between Outlets
                  </div>
                  <div className="row g-2">
                    <div className="col-sm-4">
                      <select
                        value={transferFrom}
                        onChange={(e) => setTransferFrom(e.target.value)}
                        className="pos-input w-100 px-2 py-1"
                      >
                        <option value="">From Outlet</option>
                        {outlets.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-sm-4">
                      <select
                        value={transferTo}
                        onChange={(e) => setTransferTo(e.target.value)}
                        className="pos-input w-100 px-2 py-1"
                      >
                        <option value="">To Outlet</option>
                        {outlets.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-sm-4">
                      <button
                        type="button"
                        onClick={async () => {
                          await usersApi.transferUser(activeUser.id, {
                            from_outlet_id: transferFrom,
                            to_outlet_id: transferTo,
                          });
                          notify("ok", "User transferred.");
                        }}
                        className="pos-btn-primary w-100 py-1"
                        style={{ fontSize: "0.8rem" }}
                      >
                        Transfer
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {detailTab === "credentials" && (
              <div className="d-flex flex-column gap-3">
                <div className="d-flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await usersApi.setTemporaryPassword(activeUser.id);
                      notify("ok", `Temp password set${res.temporary_password ? `: ${res.temporary_password}` : "."}`);
                    }}
                    className="pos-btn-icon px-3 py-2 d-flex align-items-center gap-2"
                    style={{ fontSize: "0.8rem" }}
                  >
                    <FaKey size={12} /> Set Temporary Password
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await usersApi.sendPasswordResetLink(activeUser.id);
                      notify("ok", "Password reset link sent.");
                    }}
                    className="pos-btn-icon px-3 py-2"
                    style={{ fontSize: "0.8rem" }}
                  >
                    Send Reset Link
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await usersApi.resetUserPin(activeUser.id);
                      notify("ok", `Till PIN reset${res.pin ? `: ${res.pin}` : "."}`);
                    }}
                    className="pos-btn-icon px-3 py-2"
                    style={{ fontSize: "0.8rem" }}
                  >
                    Reset Till PIN
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await usersApi.resetUser2fa(activeUser.id, adminPassword);
                      notify("ok", "User 2FA reset.");
                    }}
                    className="pos-btn-icon px-3 py-2 text-danger d-flex align-items-center gap-2"
                    style={{ fontSize: "0.8rem" }}
                  >
                    <FaShieldAlt size={12} /> Reset 2FA
                  </button>
                </div>

                <div className="pos-surface-muted p-3">
                  <div className="fw-semibold mb-2" style={{ fontSize: "0.82rem" }}>
                    Email Change (Requires 2FA Password)
                  </div>
                  {pendingEmail && (
                    <div className="d-flex justify-content-between mb-2" style={{ fontSize: "0.8rem" }}>
                      <span>Pending: {pendingEmail.new_email}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await usersApi.cancelUserEmailChange(activeUser.id);
                          setPendingEmail(null);
                        }}
                        className="btn btn-sm text-danger p-0 border-0"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                  <div className="row g-2">
                    <div className="col-sm-5">
                      <input
                        type="email"
                        placeholder="New email"
                        value={targetNewEmail}
                        onChange={(e) => setTargetNewEmail(e.target.value)}
                        className="pos-input w-100 px-2 py-1"
                      />
                    </div>
                    <div className="col-sm-4">
                      <PasswordInput
                        placeholder="Your password"
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        className="py-1"
                      />
                    </div>
                    <div className="col-sm-3">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await usersApi.requestUserEmailChange(activeUser.id, {
                            new_email: targetNewEmail,
                            password: adminPassword,
                          });
                          setPendingEmail(res);
                          notify("ok", "Email change requested.");
                        }}
                        className="pos-btn-primary w-100 py-1"
                        style={{ fontSize: "0.8rem" }}
                      >
                        Request
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {detailTab === "assignments" && (
              <div className="d-flex flex-column gap-3">
                <div className="d-flex justify-content-end">
                  <button
                    type="button"
                    onClick={() => usersApi.exportUserAssignments(activeUser.id, { format: "csv" })}
                    className="pos-btn-icon px-3 py-1 d-flex align-items-center gap-1"
                    style={{ fontSize: "0.78rem" }}
                  >
                    <FaDownload size={11} /> Export CSV
                  </button>
                </div>
                <div className="row g-2">
                  <div className="col-sm-4">
                    <select
                      value={assignRoleId}
                      onChange={(e) => setAssignRoleId(e.target.value)}
                      className="pos-input w-100 px-2 py-1"
                    >
                      <option value="">Select Role</option>
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-sm-3">
                    <select
                      value={assignScopeType}
                      onChange={(e) => setAssignScopeType(e.target.value as ScopeType)}
                      className="pos-input w-100 px-2 py-1"
                    >
                      <option value="tenant">Tenant</option>
                      <option value="property">Property</option>
                      <option value="outlet">Outlet</option>
                    </select>
                  </div>
                  <div className="col-sm-3">
                    <select
                      value={assignScopeId}
                      onChange={(e) => setAssignScopeId(e.target.value)}
                      className="pos-input w-100 px-2 py-1"
                      disabled={assignScopeType === "tenant"}
                    >
                      <option value="">All / Tenant-wide</option>
                      {outlets.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-sm-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const created = await usersApi.assignRole(activeUser.id, {
                          role_id: assignRoleId,
                          scope_type: assignScopeType,
                          scope_id: assignScopeId || null,
                        });
                        setAssignments((prev) => [created, ...prev]);
                        notify("ok", "Role assigned.");
                      }}
                      className="pos-btn-primary w-100 py-1"
                      style={{ fontSize: "0.8rem" }}
                    >
                      Assign
                    </button>
                  </div>
                </div>

                {assignments.map((a) => (
                  <div
                    key={a.id}
                    className="pos-surface-muted p-2 px-3 d-flex justify-content-between align-items-center"
                    style={{ fontSize: "0.82rem" }}
                  >
                    <div>
                      <strong>{a.role_name || a.role_key || a.role_id}</strong> · {a.scope_type}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await usersApi.deleteAssignment(activeUser.id, a.id);
                        setAssignments((prev) => prev.filter((x) => x.id !== a.id));
                      }}
                      className="btn btn-sm text-danger border-0"
                    >
                      <FaTrash size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {detailTab === "sessions" && (
              <div className="d-flex flex-column gap-2">
                <div className="d-flex justify-content-end mb-1">
                  <button
                    type="button"
                    onClick={async () => {
                      await usersApi.revokeAllUserSessions(activeUser.id);
                      setSessions([]);
                      notify("ok", "All sessions revoked.");
                    }}
                    className="pos-btn-icon px-3 py-1 text-danger"
                    style={{ fontSize: "0.78rem" }}
                  >
                    Revoke All Sessions
                  </button>
                </div>
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="pos-surface-muted p-2 px-3 d-flex justify-content-between align-items-center"
                    style={{ fontSize: "0.82rem" }}
                  >
                    <div>{s.device_name || s.user_agent || s.id}</div>
                    <button
                      type="button"
                      onClick={async () => {
                        await usersApi.revokeUserSession(activeUser.id, s.id);
                        setSessions((prev) => prev.filter((x) => x.id !== s.id));
                      }}
                      className="btn btn-sm text-danger border-0"
                    >
                      Revoke
                    </button>
                  </div>
                ))}
              </div>
            )}

            {detailTab === "history" && (
              <div className="d-flex flex-column gap-2">
                <div className="d-flex justify-content-end">
                  <button
                    type="button"
                    onClick={() => usersApi.exportUserHistory(activeUser.id, { format: "csv" })}
                    className="pos-btn-icon px-3 py-1 d-flex align-items-center gap-1"
                    style={{ fontSize: "0.78rem" }}
                  >
                    <FaHistory size={11} /> Export CSV
                  </button>
                </div>
                {history.map((h) => (
                  <div key={h.id} className="pos-surface-muted p-2 px-3" style={{ fontSize: "0.8rem" }}>
                    <div className="fw-semibold">{h.action}</div>
                    <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
                      {h.category || "audit"} · {h.created_at}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
