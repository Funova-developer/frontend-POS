"use client";

import Modal from "./ui/Modal";
import { useCallback, useEffect, useState } from "react";
import {
  FaArrowRight,
  FaDownload,
  FaHistory,
  FaKey,
  FaLockOpen,
  FaPlus,
  FaSearch,
  FaShieldAlt,
  FaTrash,
  FaUserCheck,
  FaUserSlash,
  FaUsers,
} from "react-icons/fa";
import { useRouter } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import PasswordInput from "./PasswordInput";
import SecretDialog from "./ui/SecretDialog";
import ConfirmDialog from "./ui/ConfirmDialog";
import Button from "./ui/Button";
import Select from "./ui/Select";
import StatusChip from "./ui/StatusChip";
import { describeAudit } from "../lib/auditText";
import { roleDescription } from "../lib/roleText";
import { SCOPE_LABEL } from "../lib/scopeText";
import ScopePicker from "./ScopePicker";
import FormField from "./ui/FormField";
import PasswordField from "./ui/PasswordField";
import Avatar from "./ui/Avatar";
import BulkActionBar, { BulkKind, BulkOutcome } from "./BulkActionBar";
import OffboardingSummary from "./OffboardingSummary";
import MenuButton, { MenuItem } from "./ui/MenuButton";
import { timeAgo } from "../lib/format";
import { useAction } from "../lib/useAction";
import { orgApi } from "../lib/api/orgApi";
import {
  AuditHistoryEntry,
  ExportFormat,
  formatUserRoles,
  IdentityUser,
  OffboardingPreview,
  Outlet,
  Property,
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
  const { isAuthenticated, hasPerm, user: me } = useAuth();
  const router = useRouter();
  /** Your own row: you can look, but account changes are made in My profile. */
  const isSelf = (id?: string | null) => Boolean(me?.id && id && id === me.id);
  /** The server says this person holds more access than you: look, but never change. */
  const outranks = (u?: IdentityUser | null) => Boolean(u && !isSelf(u.id) && u.can_manage === false);
  const toast = useToast();
  const [users, setUsers] = useState<IdentityUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [localQuery, setLocalQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [signInKind, setSignInKind] = useState<"pin" | "email">("pin");
  const [newScopeType, setNewScopeType] = useState<ScopeType>("tenant");
  const [newScopeId, setNewScopeId] = useState("");
  const [showEmailChange, setShowEmailChange] = useState(false);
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
  const [assignScopeType, setAssignScopeType] = useState<ScopeType>("tenant");
  const [assignScopeId, setAssignScopeId] = useState("");
  const [transferFrom, setTransferFrom] = useState("");
  const [transferTo, setTransferTo] = useState("");
  const [targetNewEmail, setTargetNewEmail] = useState("");
  const [bulkAction, setBulkAction] = useState<BulkKind>("disable");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkOutcome, setBulkOutcome] = useState<BulkOutcome[] | null>(null);
  /** Everyone seen so far, so the bulk bar knows each ticked person's status even after changing page. */
  const [knownPeople, setKnownPeople] = useState<Record<string, IdentityUser>>({});

  const notify = useCallback(
    (type: "ok" | "err", text: string) => {
      if (type === "ok") toast.success(text);
      else toast.error(text);
    },
    [toast]
  );

  const { run } = useAction();
  const [confirm, setConfirm] = useState<
    null | { kind: "disable" | "archive" | "restore" | "reset2fa" | "removeRole" | "revokeAll" | "transfer"; assignmentId?: string; roleName?: string; user?: IdentityUser }
  >(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [secret, setSecret] = useState<{ title: string; subtitle: string; label: string; value: string } | null>(null);

  const loadUsers = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [res, rolesRes, outletsRes, propsRes] = await Promise.allSettled([
        usersApi.listUsers({
          page,
          limit: 15,
          search: debouncedQuery || undefined,
          status: statusFilter,
          role_id: roleFilter || undefined,
          outlet_id: outletFilter || undefined,
          sort: sortBy,
          order: sortOrder,
        }),
        orgApi.listRoles(),
        orgApi.listOutlets(),
        orgApi.listProperties(),
      ]);
      if (res.status === "fulfilled") {
        const val = res.value;
        const list = Array.isArray(val)
          ? val
          : val.data || val.items || [];
        setUsers(list);
        setKnownPeople((prev) => ({ ...prev, ...Object.fromEntries(list.map((u: IdentityUser) => [u.id, u])) }));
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
      if (propsRes.status === "fulfilled") setProperties(propsRes.value);
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, page, debouncedQuery, statusFilter, roleFilter, outletFilter, sortBy, sortOrder, notify]);

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedQuery((localQuery || searchQuery).trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [localQuery, searchQuery]);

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

  const resetCreate = () => {
    setNewName("");
    setNewEmail("");
    setNewPhone("");
    setNewPassword("");
    setNewPin("");
    setNewRoleId("");
    setNewScopeType("tenant");
    setNewScopeId("");
    setSignInKind("pin");
    setCreateErrors({});
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const withEmail = signInKind === "email";
    const errs: ValidationErrors = {
      newName: validateRequired(newName, "Full name", 2),
      newEmail: withEmail ? validateEmail(newEmail, true) : undefined,
      newPhone: validatePhone(newPhone, false),
      newPassword: withEmail ? validatePassword(newPassword, { required: true, minLength: 8 }) : undefined,
      newPin: withEmail ? validatePin(newPin, false) : validatePin(newPin, false),
      newRole: !newRoleId ? "Choose a role." : undefined,
      newScope: newScopeType !== "tenant" && !newScopeId ? `Choose a ${newScopeType}.` : undefined,
    };
    setCreateErrors(errs);
    if (hasErrors(errs)) return;
    await run(
      async () => {
        const created = await usersApi.createUser({
          name: newName.trim(),
          email: withEmail ? newEmail.trim() : undefined,
          phone: newPhone.trim() || undefined,
          password: withEmail ? newPassword : undefined,
          pin: newPin.trim() || undefined,
          must_change_password: withEmail ? true : undefined,
          assignment: {
            role_id: newRoleId,
            scope_type: newScopeType,
            scope_id: newScopeType === "tenant" ? null : newScopeId,
          },
        });
        if (created.temporary_pin) setGeneratedPinInfo({ name: created.name, pin: created.temporary_pin });
        setShowCreate(false);
        resetCreate();
        await loadUsers();
      },
      { success: "Staff member added." }
    );
  };

  const handleExport = async (format: ExportFormat) => {
    try {
      const res = await usersApi.exportUsers({
        search: debouncedQuery || undefined,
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

  const handleBulkApply = async (ids: string[]): Promise<boolean> => {
    if (ids.length === 0) return false;
    setBulkBusy(true);
    try {
      const res = await usersApi.bulkUsers({
        action: bulkAction,
        user_ids: ids,
        password: bulkAction === "archive" ? adminPassword || undefined : undefined,
      });
      setBulkOutcome((res.results ?? []) as BulkOutcome[]);
      setSelectedIds([]);
      setAdminPassword("");
      await loadUsers();
      return true;
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Bulk action failed.");
      return false;
    } finally {
      setBulkBusy(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const rowItems = (u: IdentityUser): MenuItem[] => {
    const items: MenuItem[] = [{ label: "View profile", icon: <FaUsers size={12} />, onSelect: () => openUserDetail(u) }];
    if (isSelf(u.id))
      return [...items, { label: "Edit in My profile", icon: <FaKey size={12} />, onSelect: () => router.push("/profile") }];
    if (outranks(u)) return items;
    if (u.status === "disabled")
      items.push({
        label: "Enable",
        icon: <FaUserCheck size={12} />,
        tone: "success",
        onSelect: () => void run(() => usersApi.enableUser(u.id), { success: `${u.name} enabled.`, onSuccess: loadUsers }),
      });
    if (u.status === "active")
      items.push({ label: "Disable", icon: <FaUserSlash size={12} />, tone: "warning", onSelect: () => setConfirm({ kind: "disable", user: u }) });
    if (u.status === "locked")
      items.push({
        label: "Unlock",
        icon: <FaLockOpen size={12} />,
        tone: "warning",
        onSelect: () => void run(() => usersApi.unlockUser(u.id), { success: `${u.name} unlocked.`, onSuccess: loadUsers }),
      });
    if (u.status !== "archived")
      items.push({
        label: "Reset counter PIN",
        icon: <FaKey size={12} />,
        onSelect: () =>
          void run(async () => {
            const res = await usersApi.resetUserPin(u.id);
            if (res.pin)
              setSecret({
                title: `New counter PIN for ${u.name}`,
                subtitle: "Share this one-time PIN privately. They set their own PIN at first sign-in.",
                label: "One-time counter PIN",
                value: res.pin,
              });
          }, {}),
      });
    if (u.status === "archived")
      items.push({ label: "Restore", icon: <FaUserCheck size={12} />, tone: "success", separated: true, onSelect: () => setConfirm({ kind: "restore", user: u }) });
    else items.push({ label: "Archive", icon: <FaTrash size={12} />, tone: "danger", separated: true, onSelect: () => setConfirm({ kind: "archive", user: u }) });
    return items;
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
      title: "Disable this person?",
      description: "They are signed out now and cannot sign in until you enable them again. Their records are kept.",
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
      description: "They will be able to sign in again. A new counter PIN is created for them.",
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
    transfer: {
      title: "Move to another outlet?",
      description: "Their roles at the old outlet end and the same roles start at the new one.",
      label: "Move",
      danger: false,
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
    if (!confirm) return;
    const target = confirm.user ?? activeUser;
    if (!target) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      switch (confirm.kind) {
        case "disable":
          await usersApi.disableUser(target.id, data.reason);
          notify("ok", "Staff member disabled.");
          break;
        case "archive":
          await usersApi.archiveUser(target.id, { password: data.password || "" });
          notify("ok", "Staff member archived.");
          break;
        case "restore": {
          const res = await usersApi.restoreUser(target.id, { password: data.password || "", give_pin: true });
          const pin = (res as { temporary_pin?: string } | undefined)?.temporary_pin;
          if (pin) {
            setSecret({
              title: `Counter PIN for ${target.name}`,
              subtitle: "Share this one-time PIN privately.",
              label: "One-time counter PIN",
              value: pin,
            });
          }
          notify("ok", "Staff member restored.");
          break;
        }
        case "reset2fa":
          await usersApi.resetUser2fa(target.id, data.password || "");
          notify("ok", "Two-step sign-in reset.");
          break;
        case "removeRole":
          await usersApi.deleteAssignment(target.id, confirm.assignmentId || "");
          setAssignments((prev) => prev.filter((x) => x.id !== confirm.assignmentId));
          notify("ok", "Role removed.");
          break;
        case "transfer":
          await usersApi.transferUser(target.id, { from_outlet_id: transferFrom, to_outlet_id: transferTo });
          notify("ok", `Moved to ${outletName(transferTo)}.`);
          setTransferFrom("");
          setTransferTo("");
          if (activeUser) void openUserDetail(activeUser);
          break;
        case "revokeAll":
          await usersApi.revokeAllUserSessions(target.id);
          setSessions([]);
          notify("ok", "Signed out everywhere.");
          break;
      }
      setConfirm(null);
      if (["disable", "archive", "restore", "reset2fa", "transfer"].includes(confirm.kind)) {
        if (activeUser && activeUser.id === target.id) await refreshActive();
        else await loadUsers();
      }
    } catch (err) {
      setConfirmError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setConfirmBusy(false);
    }
  };

  /** The open person holds more access than you: show them, but offer nothing to change. */
  const rankLocked = outranks(activeUser);
  const movableOutlets = Array.from(
    new Map(
      assignments
        .filter((a) => a.scope_type === "outlet" && a.scope_id && a.status !== "ended")
        .map((a) => [a.scope_id as string, a.scope_name || outlets.find((o) => o.id === a.scope_id)?.name || "Outlet"])
    )
  ).map(([id, name]) => ({ id, name }));
  const transferTargets = outlets.filter((o) => o.id !== transferFrom && o.is_active !== false);
  const outletName = (id: string) => outlets.find((o) => o.id === id)?.name || movableOutlets.find((o) => o.id === id)?.name || "that outlet";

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
      <SecretDialog
        open={Boolean(generatedPinInfo)}
        title={`Counter PIN for ${generatedPinInfo?.name || "Staff"}`}
        subtitle="Share this one-time PIN privately. They set their own PIN at first sign-in."
        secretLabel="One-time counter PIN"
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
              : confirm.kind === "transfer"
                ? `Move ${(confirm.user ?? activeUser)?.name ?? "this person"} from ${outletName(transferFrom)} to ${outletName(transferTo)}? Every role they hold at ${outletName(transferFrom)} ends, and the same roles start at ${outletName(transferTo)} with the same end date. Roles for the whole business or a property stay as they are. If they are signed in on a counter, they are signed out and sign in again at ${outletName(transferTo)}.`
                : confirmCopy[confirm.kind].description
          }
          confirmLabel={confirmCopy[confirm.kind].label}
          hint={confirm.kind === "transfer" ? "You can move them back later. Press Move to continue." : undefined}
          danger={confirmCopy[confirm.kind].danger}
          requireReason={confirmCopy[confirm.kind].reason}
          reasonLabel="Why are you disabling this account?"
          reasonSuggestions={["Left the job", "On leave", "Security concern", "Role changed"]}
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

      {/* Toolbar */}
      <div className="pos-surface p-3 d-flex flex-column gap-3">
        <div className="fv-toolbar">
          <div className="position-relative" style={{ flex: "1 1 260px", maxWidth: 360 }}>
            <FaSearch
              size={13}
              style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-secondary)" }}
              aria-hidden="true"
            />
            <input
              type="search"
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder="Search by name, email or phone"
              aria-label="Search staff"
              className="fv-input"
              style={{ paddingLeft: 38 }}
            />
          </div>
          <div style={{ width: 170 }}>
            <Select
              value={roleFilter}
              onValueChange={(v) => {
                setRoleFilter(v);
                setPage(1);
              }}
              aria-label="Filter by role"
              options={[{ value: "", label: "All roles" }, ...roles.map((r) => ({ value: r.id, label: r.name, description: roleDescription(r) }))]}
            />
          </div>
          <div style={{ width: 170 }}>
            <Select
              value={outletFilter}
              onValueChange={(v) => {
                setOutletFilter(v);
                setPage(1);
              }}
              aria-label="Filter by outlet"
              options={[{ value: "", label: "All outlets" }, ...outlets.map((o) => ({ value: o.id, label: o.name }))]}
            />
          </div>
          <div style={{ width: 170 }}>
            <Select
              value={`${sortBy}:${sortOrder}`}
              onValueChange={(v) => {
                const [sb, so] = v.split(":") as [typeof sortBy, typeof sortOrder];
                setSortBy(sb);
                setSortOrder(so);
              }}
              aria-label="Sort staff"
              options={[
                { value: "created_at:desc", label: "Newest first" },
                { value: "name:asc", label: "Name A to Z" },
                { value: "last_login_at:desc", label: "Last sign-in" },
                { value: "status:asc", label: "Status" },
              ]}
            />
          </div>
          <div className="fv-toolbar-end">
            {hasPerm("user.export") && (
              <div className="dropdown">
                <Button variant="secondary" data-bs-toggle="dropdown" leftIcon={<FaDownload size={12} />}>
                  Export
                </Button>
                <ul className="dropdown-menu dropdown-menu-end">
                  {(["csv", "json", "ndjson", "xlsx", "pdf"] as ExportFormat[]).map((fmt) => (
                    <li key={fmt}>
                      <button type="button" className="dropdown-item text-uppercase" style={{ fontSize: "0.8rem" }} onClick={() => handleExport(fmt)}>
                        {fmt}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {hasPerm("user.manage") && (
              <Button leftIcon={<FaPlus size={12} />} onClick={() => setShowCreate(true)}>
                Add staff
              </Button>
            )}
          </div>
        </div>
        <div className="df-seg-group overflow-auto align-self-start">
          {(["all", "active", "disabled", "locked", "archived"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`df-seg-btn text-capitalize ${statusFilter === st ? "active" : ""}`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {(selectedIds.length > 0 || bulkOutcome) && (
        <BulkActionBar
          people={selectedIds.map((id) => knownPeople[id]).filter((u): u is IdentityUser => Boolean(u))}
          action={bulkAction}
          onActionChange={setBulkAction}
          password={adminPassword}
          onPasswordChange={setAdminPassword}
          busy={bulkBusy}
          outcome={bulkOutcome}
          onApply={(ids) => handleBulkApply(ids)}
          onClear={() => {
            setSelectedIds([]);
            setAdminPassword("");
          }}
          onDismissOutcome={() => setBulkOutcome(null)}
        />
      )}

      {/* Users Table */}
      <div className="pos-surface p-3 p-md-4">
        <div className="table-responsive">
          <table className="table pos-table align-middle mb-0" style={{ color: "var(--text-primary)" }}>
            <thead>
              <tr style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                <th style={{ width: 36 }}>
                  <input
                    type="checkbox"
                    className="form-check-input"
                    aria-label="Select all on this page"
                    checked={users.some((u) => !isSelf(u.id) && !outranks(u)) && users.filter((u) => !isSelf(u.id) && !outranks(u)).every((u) => selectedIds.includes(u.id))}
                    onChange={(e) => setSelectedIds(e.target.checked ? users.filter((u) => !isSelf(u.id) && !outranks(u)).map((u) => u.id) : [])}
                  />
                </th>
                <th>Staff member</th>
                <th>Role</th>
                <th>Status</th>
                <th>Sign-in security</th>
                <th>Last sign-in</th>
                <th style={{ width: 56 }}></th>
              </tr>
            </thead>
            <tbody style={{ fontSize: "0.86rem" }}>
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-5" style={{ color: "var(--text-secondary)" }}>
                    Loading staff...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-5" style={{ color: "var(--text-secondary)" }}>
                    <div className="fw-semibold mb-1" style={{ color: "var(--text-primary)" }}>No staff found</div>
                    Try a different filter, or add your first staff member.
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
                        disabled={isSelf(u.id) || outranks(u)}
                        title={isSelf(u.id) ? "This is you. Use My profile for your own account." : outranks(u) ? "This person has more access than you." : undefined}
                        className="form-check-input"
                        aria-label={`Select ${u.name}`}
                      />
                    </td>
                    <td>
                      <div className="d-flex align-items-center gap-3">
                        <Avatar name={u.name} />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => openUserDetail(u)}
                            className="btn btn-link p-0 border-0 text-start fw-semibold text-decoration-none"
                            style={{ color: "var(--text-primary)" }}
                            title="Open profile"
                          >
                            {u.name}
                          </button>
                          {isSelf(u.id) && (
                            <span className="ms-2 align-middle">
                              <StatusChip tone="info" dot={false}>You</StatusChip>
                            </span>
                          )}
                          {outranks(u) && (
                            <span className="ms-2 align-middle" title="They hold more access than you, so you can look but not change.">
                              <StatusChip tone="neutral" dot={false}>More access than you</StatusChip>
                            </span>
                          )}
                          <div className="text-truncate" style={{ fontSize: "0.76rem", color: "var(--text-secondary)", maxWidth: 260 }}>
                            {u.email || u.phone || "Counter PIN only"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style={{ maxWidth: 220 }}>
                      <span className="text-truncate d-inline-block align-middle" style={{ maxWidth: 220 }} title={formatUserRoles(u.roles)}>
                        {formatUserRoles(u.roles) || "No role"}
                      </span>
                    </td>
                    <td>
                      <StatusChip tone={STATUS_TONE[u.status] ?? "neutral"}>{STATUS_LABEL[u.status] ?? u.status}</StatusChip>
                    </td>
                    <td>
                      <div className="d-flex flex-wrap gap-1">
                        <StatusChip tone={u.mfa_enabled ? "success" : "neutral"}>{u.mfa_enabled ? "Two-step on" : "Two-step off"}</StatusChip>
                        <StatusChip tone={u.has_pin ? "success" : "neutral"}>{u.has_pin ? "Counter PIN" : "No PIN"}</StatusChip>
                      </div>
                    </td>
                    <td style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                      {u.last_login_at ? timeAgo(u.last_login_at) : "Never"}
                    </td>
                    <td className="text-end">
                      {isSelf(u.id) ? null : hasPerm("user.manage") && !outranks(u) ? (
                        <MenuButton label={`Actions for ${u.name}`} items={rowItems(u)} />
                      ) : (
                        <Button variant="ghost" size="sm" onClick={() => openUserDetail(u)}>
                          View
                        </Button>
                      )}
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

      {/* Add staff */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Add staff"
        description="Create an account for someone who works with you."
        size="md"
        dirty={Boolean(newName || newEmail || newPhone || newPassword || newPin || newRoleId)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-staff-form">
              Add staff
            </Button>
          </>
        }
      >
        <form id="add-staff-form" onSubmit={handleCreateUser} noValidate className="d-flex flex-column gap-4">
          <section>
            <div className="fv-section-title">How will they sign in?</div>
            <div role="radiogroup" aria-label="Sign-in method" className="d-flex flex-column gap-2">
              <button type="button" role="radio" aria-checked={signInKind === "pin"} className="fv-choice" onClick={() => setSignInKind("pin")}>
                <span>
                  <span className="fv-choice-title d-block">Counter staff</span>
                  <span className="fv-choice-text">Cashiers and captains. They sign in at the counter or on the captain app with a PIN. No email needed.</span>
                </span>
              </button>
              <button type="button" role="radio" aria-checked={signInKind === "email"} className="fv-choice" onClick={() => setSignInKind("email")}>
                <span>
                  <span className="fv-choice-title d-block">Back-office staff</span>
                  <span className="fv-choice-text">Managers, accountants and store keepers. They sign in on the website with email and password.</span>
                </span>
              </button>
            </div>
            {signInKind === "email" && (
              <div className="fv-hint mt-2">
                Prefer not to choose their password? Use the Invitations tab instead. They will set their own.
              </div>
            )}
          </section>

          <section className="d-flex flex-column gap-3">
            <div className="fv-section-title">Person</div>
            <FormField label="Full name" required error={createErrors.newName}>
              {(p) => <input {...p} className="fv-input" value={newName} autoComplete="off" onChange={(e) => setNewName(e.target.value)} />}
            </FormField>
            <div className="row g-3">
              {signInKind === "email" && (
                <div className="col-sm-6">
                  <FormField label="Email" required error={createErrors.newEmail}>
                    {(p) => <input {...p} type="email" className="fv-input" value={newEmail} autoComplete="off" onChange={(e) => setNewEmail(e.target.value)} />}
                  </FormField>
                </div>
              )}
              <div className={signInKind === "email" ? "col-sm-6" : "col-12"}>
                <FormField label="Phone" optional error={createErrors.newPhone}>
                  {(p) => <input {...p} type="tel" className="fv-input" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />}
                </FormField>
              </div>
            </div>
          </section>

          <section className="d-flex flex-column gap-3">
            <div className="fv-section-title">Sign-in details</div>
            {signInKind === "email" && (
              <PasswordField
                label="Temporary password"
                required
                value={newPassword}
                onChange={setNewPassword}
                error={createErrors.newPassword}
                autoComplete="new-password"
                hint="They must change it the first time they sign in."
                context={{ name: newName, email: newEmail }}
              />
            )}
            <FormField
              label="Counter PIN"
              optional={signInKind === "email"}
              error={createErrors.newPin}
              hint={signInKind === "pin" ? "4 to 8 digits. Leave blank and we create a one-time PIN for you to share." : "4 to 8 digits, for signing in at a counter. Leave blank to skip."}
            >
              {(p) => <input {...p} inputMode="numeric" className="fv-input tabular-nums" value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 8))} />}
            </FormField>
          </section>

          <section className="d-flex flex-column gap-3">
            <div className="fv-section-title">Role and place of work</div>
            <FormField label="Role" required error={createErrors.newRole}>
              {(p) => (
                <Select
                  {...p}
                  value={newRoleId}
                  onValueChange={setNewRoleId}
                  placeholder="Choose a role"
                  options={roles.map((r) => ({ value: r.id, label: r.name, description: roleDescription(r) }))}
                />
              )}
            </FormField>
            <ScopePicker
              scopeType={newScopeType}
              scopeId={newScopeId}
              onChange={(t, id) => {
                setNewScopeType(t);
                setNewScopeId(id);
              }}
              properties={properties}
              outlets={outlets}
              error={createErrors.newScope}
            />
          </section>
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

            {rankLocked && (detailTab === "overview" || detailTab === "credentials" || detailTab === "assignments" || detailTab === "sessions") && (
              <div className="pos-surface-muted p-4 d-flex flex-column gap-2 mb-3" style={{ fontSize: "0.88rem" }} role="note">
                <div className="fw-semibold">{activeUser.name} has more access than you</div>
                <div style={{ color: "var(--text-secondary)" }}>
                  You can look at this person, but you cannot change their details, sign-in, roles or outlet. Ask someone with the same or higher access.
                </div>
                {detailTab === "overview" && (
                  <div className="d-flex flex-wrap gap-4 mt-1" style={{ fontSize: "0.84rem" }}>
                    <span><span style={{ color: "var(--text-secondary)" }}>Email</span><br />{activeUser.email || "None"}</span>
                    <span><span style={{ color: "var(--text-secondary)" }}>Phone</span><br />{activeUser.phone || "None"}</span>
                    <span><span style={{ color: "var(--text-secondary)" }}>Status</span><br />{STATUS_LABEL[activeUser.status] ?? activeUser.status}</span>
                  </div>
                )}
              </div>
            )}

            {isSelf(activeUser.id) && (detailTab === "overview" || detailTab === "credentials") && (
              <div className="pos-surface-muted p-4 d-flex flex-column gap-3" style={{ fontSize: "0.88rem" }}>
                <div>
                  <div className="fw-semibold">This is your own account</div>
                  <div style={{ color: "var(--text-secondary)" }}>
                    To keep you from locking yourself out, you cannot disable, archive or change your own sign-in from the staff list.
                    Change your name, phone, password, PIN and two-step sign-in in My profile.
                  </div>
                </div>
                <div>
                  <Button variant="primary" size="sm" onClick={() => router.push("/profile")}>
                    Open My profile
                  </Button>
                </div>
              </div>
            )}

            {detailTab === "overview" && !isSelf(activeUser.id) && !rankLocked && (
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
                      offboarding
                        ? setOffboarding(null)
                        : run(async () => setOffboarding(await usersApi.getOffboarding(activeUser.id)), {})
                    }
                    aria-expanded={Boolean(offboarding)}
                  >
                    {offboarding ? "Hide what changes" : "What changes if archived?"}
                  </Button>
                </div>

                {offboarding && (
                  <OffboardingSummary preview={offboarding} />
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

                <div className="pos-surface-muted p-3 d-flex flex-column gap-3">
                  <div>
                    <div className="fw-semibold" style={{ fontSize: "0.84rem" }}>Move to another outlet</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                      Their roles at the old outlet move to the new one. Roles for the whole business or a property are not touched.
                    </div>
                  </div>
                  {movableOutlets.length === 0 ? (
                    <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                      {activeUser.status === "archived"
                        ? "Archived people cannot be moved."
                        : "This person has no role tied to a single outlet, so there is nothing to move."}
                    </div>
                  ) : (
                    <>
                      <div className="row g-2 align-items-end">
                        <div className="col-sm-5">
                          <FormField label="From outlet">
                            {(p) => (
                              <Select
                                {...p}
                                value={transferFrom}
                                onValueChange={(v) => {
                                  setTransferFrom(v);
                                  if (v === transferTo) setTransferTo("");
                                }}
                                placeholder="Choose outlet"
                                options={movableOutlets.map((o) => ({ value: o.id, label: o.name }))}
                              />
                            )}
                          </FormField>
                        </div>
                        <div className="col-sm-2 d-none d-sm-flex justify-content-center pb-2" aria-hidden="true">
                          <FaArrowRight size={14} style={{ color: "var(--text-secondary)" }} />
                        </div>
                        <div className="col-sm-5">
                          <FormField label="To outlet">
                            {(p) => (
                              <Select
                                {...p}
                                value={transferTo}
                                onValueChange={setTransferTo}
                                placeholder={transferFrom ? "Choose a different outlet" : "Choose outlet"}
                                options={transferTargets.map((o) => ({ value: o.id, label: o.name }))}
                              />
                            )}
                          </FormField>
                        </div>
                      </div>
                      {transferFrom && transferTargets.length === 0 && (
                        <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>There is no other open outlet to move them to.</div>
                      )}
                      <div className="d-flex justify-content-end">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!transferFrom || !transferTo || transferFrom === transferTo}
                          onClick={() => setConfirm({ kind: "transfer" })}
                        >
                          Review move
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {detailTab === "credentials" && !isSelf(activeUser.id) && !rankLocked && (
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
                            title: `New counter PIN for ${activeUser.name}`,
                            subtitle: "Share this one-time PIN privately. They will set their own PIN on first sign-in.",
                            label: "One-time counter PIN",
                            value: res.pin,
                          });
                        } else notify("ok", "Counter PIN reset.");
                      }, {})
                    }
                    className="pos-btn-icon px-3 py-2"
                    style={{ fontSize: "0.8rem" }}
                  >
                    Reset counter PIN
                  </button>
                  {(activeUser.mfa_enabled || activeUser.mfa?.enabled) && (
                  <button
                      type="button"
                      onClick={() => setConfirm({ kind: "reset2fa" })}
                      className="pos-btn-icon px-3 py-2 text-danger d-flex align-items-center gap-2"
                      style={{ fontSize: "0.8rem" }}
                    >
                      <FaShieldAlt size={12} /> Reset two-step sign-in
                    </button>
                  )}
                </div>

                <div className="pos-surface-muted p-3 d-flex flex-column gap-3">
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                    <div style={{ fontSize: "0.84rem" }}>
                      <div className="fw-semibold">Email address</div>
                      <div style={{ color: "var(--text-secondary)" }}>{activeUser.email || "No email on this account"}</div>
                    </div>
                    {!showEmailChange && !pendingEmail && (
                      <Button variant="secondary" size="sm" onClick={() => setShowEmailChange(true)}>
                        Change email
                      </Button>
                    )}
                  </div>
                  {pendingEmail && pendingEmail.new_email && (
                    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 p-2 px-3 rounded-3" style={{ background: "var(--fv-amber-soft)", fontSize: "0.82rem" }}>
                      <span>
                        Waiting for confirmation: <strong>{pendingEmail.new_email}</strong>
                      </span>
                      <Button
                        variant="danger-soft"
                        size="sm"
                        onClick={() =>
                          run(async () => {
                            await usersApi.cancelUserEmailChange(activeUser.id);
                            setPendingEmail(null);
                          }, { success: "Email change cancelled." })
                        }
                      >
                        Cancel request
                      </Button>
                    </div>
                  )}
                  {showEmailChange && !pendingEmail && (
                    <div className="d-flex flex-column gap-3">
                      <FormField label="New email" required>
                        {(p) => <input {...p} type="email" className="fv-input" value={targetNewEmail} onChange={(e) => setTargetNewEmail(e.target.value)} />}
                      </FormField>
                      <FormField label="Your password" required hint="We ask for it to make sure it is really you.">
                        {(p) => <PasswordInput {...p} value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} />}
                      </FormField>
                      <div className="d-flex gap-2 justify-content-end">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setShowEmailChange(false);
                            setTargetNewEmail("");
                            setAdminPassword("");
                          }}
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          disabled={!targetNewEmail || !adminPassword}
                          onClick={() =>
                            run(async () => {
                              const res = await usersApi.requestUserEmailChange(activeUser.id, {
                                new_email: targetNewEmail,
                                password: adminPassword,
                              });
                              setPendingEmail(res);
                              setTargetNewEmail("");
                              setAdminPassword("");
                              setShowEmailChange(false);
                            }, { success: "We sent a confirmation to the new email." })
                          }
                        >
                          Send confirmation
                        </Button>
                      </div>
                    </div>
                  )}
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
                {!rankLocked && (
                <div className="pos-surface-muted p-3 d-flex flex-column gap-3">
                  <div className="fw-semibold" style={{ fontSize: "0.84rem" }}>Give another role</div>
                  <FormField label="Role">
                    {(p) => (
                      <Select
                        {...p}
                        value={assignRoleId}
                        onValueChange={setAssignRoleId}
                        placeholder="Choose a role"
                        options={roles.map((r) => ({ value: r.id, label: r.name, description: roleDescription(r) }))}
                      />
                    )}
                  </FormField>
                  <ScopePicker
                    label="Where does it apply?"
                    scopeType={assignScopeType}
                    scopeId={assignScopeId}
                    onChange={(t, id) => {
                      setAssignScopeType(t);
                      setAssignScopeId(id);
                    }}
                    properties={properties}
                    outlets={outlets}
                  />
                  <div className="d-flex justify-content-end">
                    <Button
                      size="sm"
                      disabled={!assignRoleId || (assignScopeType !== "tenant" && !assignScopeId)}
                      onClick={() =>
                        run(async () => {
                          const created = await usersApi.assignRole(activeUser.id, {
                            role_id: assignRoleId,
                            scope_type: assignScopeType,
                            scope_id: assignScopeType === "tenant" ? null : assignScopeId,
                          });
                          setAssignments((prev) => [created, ...prev]);
                          setAssignRoleId("");
                          setAssignScopeId("");
                        }, { success: "Role added." })
                      }
                    >
                      Add role
                    </Button>
                  </div>
                </div>
                )}

                {assignments.map((a) => (
                  <div
                    key={a.id}
                    className="pos-surface-muted p-2 px-3 d-flex justify-content-between align-items-center"
                    style={{ fontSize: "0.82rem" }}
                  >
                    <div>
                      <strong>{a.role_name || a.role_key || a.role_id}</strong>
                      <span style={{ color: "var(--text-secondary)" }}>
                        {" "}· {a.scope_type === "tenant" ? "Whole business" : `${SCOPE_LABEL[a.scope_type] ?? a.scope_type}${a.scope_name ? `: ${a.scope_name}` : ""}`}
                      </span>
                    </div>
                    {!isSelf(activeUser.id) && !rankLocked && (
                    <button
                      type="button"
                      onClick={() => setConfirm({ kind: "removeRole", assignmentId: a.id, roleName: a.role_name || a.role_key })}
                      aria-label={`Remove ${a.role_name || a.role_key || "role"}`}
                      title="Remove this role"
                      className="btn btn-sm text-danger border-0"
                    >
                      <FaTrash size={12} />
                    </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {detailTab === "sessions" && (
              <div className="d-flex flex-column gap-2">
                {!rankLocked && (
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
                )}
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
                      {d.details.length > 0 && (
                        <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>{d.details.join(" · ")}</div>
                      )}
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
