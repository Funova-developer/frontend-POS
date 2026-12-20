"use client";

import Modal from "./ui/Modal";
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
import ConfirmDialog from "./ui/ConfirmDialog";
import Button from "./ui/Button";
import Select from "./ui/Select";
import StatusChip from "./ui/StatusChip";
import { describeAudit } from "../lib/auditText";
import { roleDescription } from "../lib/roleText";
import { useAction } from "../lib/useAction";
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

const STATUS_TONE: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  active: "success",
  disabled: "warning",
  locked: "danger",
  archived: "neutral",
};
const STATUS_LABEL: Record<string, string> = { active: "Active", disabled: "Disabled", locked: "Locked", archived: "Archived" };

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

  const { run } = useAction();
  const [confirm, setConfirm] = useState<
    null | { kind: "disable" | "archive" | "restore" | "reset2fa" | "removeRole" | "revokeAll"; assignmentId?: string; roleName?: string }
  >(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [secret, setSecret] = useState<{ title: string; subtitle: string; label: string; value: string } | null>(null);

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
        toast.info(`${res.succeeded ?? selectedIds.length} of ${res.total ?? selectedIds.length} people can be changed. ${res.failed ? `${res.failed} cannot.` : ""}`.trim(), "Preview");
        return;
      }
      setSelectedIds([]);
      if (res.failed) {
        toast.warning(`${res.succeeded ?? 0} done, ${res.failed} could not be changed. Open a person to see why.`, "Partly done");
      } else {
        notify("ok", `Done for ${res.succeeded ?? selectedIds.length} people.`);
      }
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

  const refreshActive = async () => {
    if (!activeUser) return;
    try {
      const fresh = await usersApi.getUser(activeUser.id);
      setActiveUser(fresh);
    } catch {
      /* the list reload below still shows the latest state */
    }
    await loadUsers();
  };

  const confirmCopy = {
    disable: {
      title: "Disable this staff member?",
      description: "They will be signed out and cannot sign in until you enable them again. Their records are kept.",
      label: "Disable",
      danger: false,
      reason: true,
      password: false,
    },
    archive: {
      title: "Archive this staff member?",
      description: "They are removed from the active team and can no longer sign in. You can restore them later.",
      label: "Archive",
      danger: true,
      reason: false,
      password: true,
    },
    restore: {
      title: "Restore this staff member?",
      description: "They will be able to sign in again. A new till PIN is created for them.",
      label: "Restore",
      danger: false,
      reason: false,
      password: true,
    },
    reset2fa: {
      title: "Reset two-step sign-in?",
      description: "Their authenticator app stops working and they must set it up again at next sign-in.",
      label: "Reset",
      danger: true,
      reason: false,
      password: true,
    },
    removeRole: {
      title: "Remove this role?",
      description: "They lose everything this role allows, immediately.",
      label: "Remove role",
      danger: true,
      reason: false,
      password: false,
    },
    revokeAll: {
      title: "Sign out everywhere?",
      description: "Every device this person is signed in on will be signed out.",
      label: "Sign out everywhere",
      danger: true,
      reason: false,
      password: false,
    },
  } as const;

  const handleConfirm = async (data: { password?: string; reason?: string }) => {
    if (!activeUser || !confirm) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      switch (confirm.kind) {
        case "disable":
          await usersApi.disableUser(activeUser.id, data.reason);
          notify("ok", "Staff member disabled.");
          break;
        case "archive":
          await usersApi.archiveUser(activeUser.id, { password: data.password || "" });
          notify("ok", "Staff member archived.");
          break;
        case "restore": {
          const res = await usersApi.restoreUser(activeUser.id, { password: data.password || "", give_pin: true });
          const pin = (res as { temporary_pin?: string } | undefined)?.temporary_pin;
          if (pin) {
            setSecret({
              title: `Till PIN for ${activeUser.name}`,
              subtitle: "Share this one-time PIN privately.",
              label: "One-time till PIN",
              value: pin,
            });
          }
          notify("ok", "Staff member restored.");
          break;
        }
        case "reset2fa":
          await usersApi.resetUser2fa(activeUser.id, data.password || "");
          notify("ok", "Two-step sign-in reset.");
          break;
        case "removeRole":
          await usersApi.deleteAssignment(activeUser.id, confirm.assignmentId || "");
          setAssignments((prev) => prev.filter((x) => x.id !== confirm.assignmentId));
          notify("ok", "Role removed.");
          break;
        case "revokeAll":
          await usersApi.revokeAllUserSessions(activeUser.id);
          setSessions([]);
          notify("ok", "Signed out everywhere.");
          break;
      }
      setConfirm(null);
      if (["disable", "archive", "restore", "reset2fa"].includes(confirm.kind)) await refreshActive();
    } catch (err) {
      setConfirmError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setConfirmBusy(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="pos-surface p-5 text-center">
        <FaUsers size={32} style={{ color: "var(--accent)" }} className="mb-3" />
        <h2 className="h5 fw-bold mb-2">Staff &amp; User Directory</h2>
        <p className="mb-0" style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
          Sign in to manage staff, roles, sessions and audit logs.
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

      <SecretDialog
        open={Boolean(secret)}
        title={secret?.title || ""}
        subtitle={secret?.subtitle}
        secretLabel={secret?.label || "Secret"}
        secretValue={secret?.value || ""}
        onClose={() => setSecret(null)}
      />

      {confirm && (
        <ConfirmDialog
          open
          title={confirmCopy[confirm.kind].title}
          description={
            confirm.kind === "removeRole" && confirm.roleName
              ? `${confirmCopy[confirm.kind].description} (${confirm.roleName})`
              : confirmCopy[confirm.kind].description
          }
          confirmLabel={confirmCopy[confirm.kind].label}
          danger={confirmCopy[confirm.kind].danger}
          requireReason={confirmCopy[confirm.kind].reason}
          reasonOptional
          requirePassword={confirmCopy[confirm.kind].password}
          passwordLabel="Your password"
          error={confirmError}
          submitting={confirmBusy}
          onCancel={() => {
            setConfirm(null);
            setConfirmError(null);
          }}
          onConfirm={handleConfirm}
        />
      )}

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
          <Select size="sm"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            
            style={{ fontSize: "0.8rem", height: 36 }}
            aria-label="Filter by role"
          >
            <option value="">All Roles</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id} data-description={roleDescription(r)}>{r.name}</option>
            ))}
          </Select>

          <Select size="sm"
            value={outletFilter}
            onChange={(e) => {
              setOutletFilter(e.target.value);
              setPage(1);
            }}
            
            style={{ fontSize: "0.8rem", height: 36 }}
            aria-label="Filter by outlet"
          >
            <option value="">All Outlets</option>
            {outlets.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </Select>

          <Select size="sm"
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [s, o] = e.target.value.split(":") as [typeof sortBy, typeof sortOrder];
              setSortBy(s);
              setSortOrder(o);
            }}
            
            style={{ fontSize: "0.8rem", height: 36 }}
            aria-label="Sort users"
          >
            <option value="created_at:desc">Newest First</option>
            <option value="name:asc">Name (A–Z)</option>
            <option value="last_login_at:desc">Last Sign-In</option>
            <option value="status:asc">Status</option>
          </Select>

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
            <Select size="sm"
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value as typeof bulkAction)}
              
              style={{ fontSize: "0.82rem" }}
            >
              <option value="disable">Disable</option>
              <option value="enable">Enable</option>
              <option value="unlock">Unlock</option>
              <option value="archive">Archive</option>
              <option value="assign_role">Assign Role</option>
              <option value="end_access">End Access</option>
              <option value="transfer">Transfer</option>
            </Select>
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
                <th>Sign-in security</th>
                <th className="text-end"></th>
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
                      <button
                        type="button"
                        onClick={() => openUserDetail(u)}
                        className="btn btn-link p-0 border-0 text-start fw-semibold text-decoration-none"
                        style={{ color: "var(--text-primary)" }}
                        title="Open profile"
                      >
                        {u.name}
                      </button>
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
                      <StatusChip tone={STATUS_TONE[u.status] ?? "neutral"}>{STATUS_LABEL[u.status] ?? u.status}</StatusChip>
                    </td>
                    <td style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                      {u.mfa_enabled ? "Two-step on" : "Two-step off"} · {u.has_pin ? "PIN set" : "No PIN"}
                    </td>
                    <td className="text-end">
                      <button
                        type="button"
                        onClick={() => openUserDetail(u)}
                        className="pos-btn-icon px-3 py-1"
                        style={{ fontSize: "0.78rem" }}
                      >
                        View profile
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
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create staff user"
        description="Add a person who will work in your restaurant."
        size="md"
        dirty={Boolean(newName || newEmail || newPhone || newPassword || newPin)}
      >
          <form onSubmit={handleCreateUser} noValidate>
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
              <Select
                value={newRoleId}
                onChange={(e) => setNewRoleId(e.target.value)}
                
              >
                <option value="">Select Role (optional)</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id} data-description={roleDescription(r)}>{r.name}</option>
                ))}
              </Select>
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
      </Modal>

      {/* User Detail Modal */}
      <Modal
        open={Boolean(activeUser)}
        onClose={() => setActiveUser(null)}
        title={activeUser?.name ?? "Staff member"}
        description={activeUser ? `${activeUser.email || "No email"} · Status: ${activeUser.status}` : undefined}
        size="lg"
      >
        {activeUser && (
          <div>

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
                      onClick={() =>
                        run(
                          () => usersApi.updateUser(activeUser.id, { name: editName, phone: editPhone || undefined }),
                          { success: "Profile saved.", onSuccess: refreshActive }
                        )
                      }
                      className="pos-btn-primary w-100 py-2"
                      style={{ fontSize: "0.82rem" }}
                    >
                      Save
                    </button>
                  </div>
                </div>

                <div className="d-flex flex-wrap gap-2">
                  {activeUser.status === "disabled" && (
                    <Button
                      variant="success"
                      size="sm"
                      leftIcon={<FaUserCheck size={12} />}
                      onClick={() =>
                        run(() => usersApi.enableUser(activeUser.id), {
                          success: "Staff member enabled.",
                          onSuccess: refreshActive,
                        })
                      }
                    >
                      Enable
                    </Button>
                  )}
                  {activeUser.status === "active" && (
                    <Button
                      variant="warning-soft"
                      size="sm"
                      leftIcon={<FaUserSlash size={12} />}
                      onClick={() => setConfirm({ kind: "disable" })}
                    >
                      Disable
                    </Button>
                  )}
                  {activeUser.status === "locked" && (
                    <Button
                      variant="warning"
                      size="sm"
                      leftIcon={<FaLockOpen size={12} />}
                      onClick={() =>
                        run(() => usersApi.unlockUser(activeUser.id), {
                          success: "Account unlocked.",
                          onSuccess: refreshActive,
                        })
                      }
                    >
                      Unlock
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      run(async () => setOffboarding(await usersApi.getOffboarding(activeUser.id)), {})
                    }
                  >
                    What happens if removed?
                  </Button>
                </div>

                {offboarding && (
                  <details className="pos-surface-muted p-3" open>
                    <summary className="fw-semibold" style={{ fontSize: "0.82rem", cursor: "pointer" }}>
                      What would change if this person is removed
                    </summary>
                    <pre className="mb-0 mt-2" style={{ fontSize: "0.75rem", whiteSpace: "pre-wrap" }}>
                      {JSON.stringify(offboarding, null, 2)}
                    </pre>
                  </details>
                )}

                <div className="pos-surface-muted p-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
                  <div style={{ fontSize: "0.82rem" }}>
                    <div className="fw-semibold">{activeUser.status === "archived" ? "Restore this person" : "Remove from the team"}</div>
                    <div style={{ color: "var(--text-secondary)" }}>
                      {activeUser.status === "archived"
                        ? "They will be able to sign in again after you confirm."
                        : "They can no longer sign in. Their past work and records are kept."}
                    </div>
                  </div>
                  {activeUser.status === "archived" ? (
                    <Button variant="success" size="sm" onClick={() => setConfirm({ kind: "restore" })}>
                      Restore
                    </Button>
                  ) : (
                    <Button variant="danger-soft" size="sm" onClick={() => setConfirm({ kind: "archive" })}>
                      Archive
                    </Button>
                  )}
                </div>

                <div className="pos-surface-muted p-3">
                  <div className="fw-semibold mb-2" style={{ fontSize: "0.82rem" }}>
                    Transfer Between Outlets
                  </div>
                  <div className="row g-2">
                    <div className="col-sm-4">
                      <Select size="sm"
                        value={transferFrom}
                        onChange={(e) => setTransferFrom(e.target.value)}
                        className="w-100"
                      >
                        <option value="">From Outlet</option>
                        {outlets.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="col-sm-4">
                      <Select size="sm"
                        value={transferTo}
                        onChange={(e) => setTransferTo(e.target.value)}
                        className="w-100"
                      >
                        <option value="">To Outlet</option>
                        {outlets.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="col-sm-4">
                      <button
                        type="button"
                        onClick={() => run(async () => {
                          await usersApi.transferUser(activeUser.id, {
                            from_outlet_id: transferFrom,
                            to_outlet_id: transferTo,
                          });
                        }, { success: "Moved to the new outlet." })}
                        disabled={!transferFrom || !transferTo}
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
                    onClick={() =>
                      run(async () => {
                        const res = await usersApi.setTemporaryPassword(activeUser.id);
                        if (res.temporary_password) {
                          setSecret({
                            title: `Temporary password for ${activeUser.name}`,
                            subtitle: "Share it privately. They must choose a new password when they sign in.",
                            label: "Temporary password",
                            value: res.temporary_password,
                          });
                        } else notify("ok", "Temporary password set.");
                      }, {})
                    }
                    className="pos-btn-icon px-3 py-2 d-flex align-items-center gap-2"
                    style={{ fontSize: "0.8rem" }}
                  >
                    <FaKey size={12} /> Set temporary password
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      run(() => usersApi.sendPasswordResetLink(activeUser.id), { success: "Password reset link sent by email." })
                    }
                    className="pos-btn-icon px-3 py-2"
                    style={{ fontSize: "0.8rem" }}
                  >
                    Email reset link
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      run(async () => {
                        const res = await usersApi.resetUserPin(activeUser.id);
                        if (res.pin) {
                          setSecret({
                            title: `New till PIN for ${activeUser.name}`,
                            subtitle: "Share this one-time PIN privately. They will set their own PIN on first sign-in.",
                            label: "One-time till PIN",
                            value: res.pin,
                          });
                        } else notify("ok", "Till PIN reset.");
                      }, {})
                    }
                    className="pos-btn-icon px-3 py-2"
                    style={{ fontSize: "0.8rem" }}
                  >
                    Reset till PIN
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirm({ kind: "reset2fa" })}
                    className="pos-btn-icon px-3 py-2 text-danger d-flex align-items-center gap-2"
                    style={{ fontSize: "0.8rem" }}
                  >
                    <FaShieldAlt size={12} /> Reset two-step sign-in
                  </button>
                </div>

                <div className="pos-surface-muted p-3">
                  <div className="fw-semibold mb-2" style={{ fontSize: "0.82rem" }}>
                    Change email (needs your password)
                  </div>
                  {pendingEmail && (
                    <div className="d-flex justify-content-between mb-2" style={{ fontSize: "0.8rem" }}>
                      <span>Pending: {pendingEmail.new_email}</span>
                      <button
                        type="button"
                        onClick={() =>
                          run(async () => {
                            await usersApi.cancelUserEmailChange(activeUser.id);
                            setPendingEmail(null);
                          }, { success: "Email change cancelled." })
                        }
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
                        onClick={() =>
                          run(async () => {
                            const res = await usersApi.requestUserEmailChange(activeUser.id, {
                              new_email: targetNewEmail,
                              password: adminPassword,
                            });
                            setPendingEmail(res);
                            setTargetNewEmail("");
                            setAdminPassword("");
                          }, { success: "Email change requested. A confirmation was sent." })
                        }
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
                    <Select size="sm"
                      value={assignRoleId}
                      onChange={(e) => setAssignRoleId(e.target.value)}
                      className="w-100"
                    >
                      <option value="">Select Role</option>
                      {roles.map((r) => (
                        <option key={r.id} value={r.id} data-description={roleDescription(r)}>{r.name}</option>
                      ))}
                    </Select>
                  </div>
                  <div className="col-sm-3">
                    <Select size="sm"
                      value={assignScopeType}
                      onChange={(e) => setAssignScopeType(e.target.value as ScopeType)}
                      className="w-100"
                    >
                      <option value="tenant">Tenant</option>
                      <option value="property">Property</option>
                      <option value="outlet">Outlet</option>
                    </Select>
                  </div>
                  <div className="col-sm-3">
                    <Select size="sm"
                      value={assignScopeId}
                      onChange={(e) => setAssignScopeId(e.target.value)}
                      className="w-100"
                      disabled={assignScopeType === "tenant"}
                    >
                      <option value="">All / Tenant-wide</option>
                      {outlets.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="col-sm-2">
                    <button
                      type="button"
                      disabled={!assignRoleId}
                      onClick={() =>
                        run(async () => {
                          const created = await usersApi.assignRole(activeUser.id, {
                            role_id: assignRoleId,
                            scope_type: assignScopeType,
                            scope_id: assignScopeId || null,
                          });
                          setAssignments((prev) => [created, ...prev]);
                          setAssignRoleId("");
                        }, { success: "Role assigned." })
                      }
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
                      onClick={() => setConfirm({ kind: "removeRole", assignmentId: a.id, roleName: a.role_name || a.role_key })}
                      aria-label={`Remove ${a.role_name || a.role_key || "role"}`}
                      title="Remove this role"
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
                    onClick={() => setConfirm({ kind: "revokeAll" })}
                    className="pos-btn-icon px-3 py-1 text-danger"
                    style={{ fontSize: "0.78rem" }}
                  >
                    Sign out everywhere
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
                      onClick={() =>
                        run(async () => {
                          await usersApi.revokeUserSession(activeUser.id, s.id);
                          setSessions((prev) => prev.filter((x) => x.id !== s.id));
                        }, { success: "Signed out of that device." })
                      }
                      className="btn btn-sm text-danger border-0"
                    >
                      Sign out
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
                {history.length === 0 && (
                  <div className="text-center py-4" style={{ color: "var(--text-secondary)", fontSize: "0.84rem" }}>
                    No activity recorded yet.
                  </div>
                )}
                {history.map((h) => {
                  const d = describeAudit(h);
                  return (
                    <div key={h.id} className="pos-surface-muted p-2 px-3" style={{ fontSize: "0.82rem" }}>
                      <div className="fw-semibold">{d.sentence}</div>
                      <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                        {d.when}
                        {d.where ? ` · ${d.where}` : ""}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
