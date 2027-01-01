"use client";

import Modal from "./ui/Modal";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  FaDownload,
  FaEnvelope,
  FaExclamationTriangle,
  FaIdCard,
  FaInfoCircle,
  FaKey,
  FaLaptop,
  FaLockOpen,
  FaSearch,
  FaShieldAlt,
  FaTrash,
  FaUserCheck,
  FaUserPlus,
  FaUserSlash,
  FaUsers,
} from "react-icons/fa";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { useBranch } from "../context/BranchContext";
import { useToast } from "../context/ToastContext";
import SecretDialog from "./ui/SecretDialog";
import ConfirmDialog from "./ui/ConfirmDialog";
import Button from "./ui/Button";
import Select from "./ui/Select";
import StatusChip from "./ui/StatusChip";
import { roleDescription } from "../lib/roleText";
import ScopePicker from "./ScopePicker";
import FormField from "./ui/FormField";
import PasswordField from "./ui/PasswordField";
import Avatar from "./ui/Avatar";
import BulkActionBar, { BulkKind, BulkOutcome } from "./BulkActionBar";
import MenuButton, { MenuItem } from "./ui/MenuButton";
import { timeAgo } from "../lib/format";
import "../staff.css";
import StaffSummary, { SummaryPick } from "./staff/StaffSummary";
import { lastSeenLabel, placeLabel, riskOf, roleLabel, signInMethods } from "../lib/staffText";
import { rolesForSignIn, rolesYouCanGive, scopeChoices } from "../lib/assignable";
import { useAction } from "../lib/useAction";
import { orgApi } from "../lib/api/orgApi";
import {
  ExportFormat,
  formatUserRoles,
  IdentityUser,
  Outlet,
  Property,
  Role,
  ScopeType,
  UserStatus,
  UserSummary,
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
/** The date N days ago (YYYY-MM-DD), for the "Added" filter. */
const sinceDate = (days: string) => (days ? new Date(Date.now() - Number(days) * 86_400_000).toISOString().slice(0, 10) : undefined);

const STATUS_LABEL: Record<string, string> = { active: "Active", disabled: "Disabled", locked: "Locked", archived: "Archived" };

export default function UsersView({ searchQuery, pendingInvites = null, addSignal = 0 }: { searchQuery: string; pendingInvites?: number | null; addSignal?: number }) {
  const { isAuthenticated, hasPerm, user: me } = useAuth();
  const router = useRouter();
  /** Your own row: you can look, but account changes are made in My profile. */
  const isSelf = (id?: string | null) => Boolean(me?.id && id && id === me.id);
  /** The server says this person has the same or more access than you: look, but never change. */
  const outranks = (u?: IdentityUser | null) => Boolean(u && !isSelf(u.id) && u.can_manage === false);
  const toast = useToast();
  const pathname = usePathname();
  const urlParams = useSearchParams();
  const [users, setUsers] = useState<IdentityUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [localQuery, setLocalQuery] = useState(() => urlParams.get("q") ?? "");
  const [debouncedQuery, setDebouncedQuery] = useState(() => (urlParams.get("q") ?? "").trim());
  const [signInKind, setSignInKind] = useState<"pin" | "email">("pin");
  const [newScopeType, setNewScopeType] = useState<ScopeType>("tenant");
  const [newScopeId, setNewScopeId] = useState("");
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<UserSummary | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  // The header's "Add staff" button counts up; each new number opens the form once.
  const [seenAdd, setSeenAdd] = useState(addSignal);
  if (addSignal !== seenAdd) { setSeenAdd(addSignal); setShowCreate(true); }
  // Filters live in the address bar, so a filtered list can be bookmarked, shared or reloaded.
  const pick = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
    const v = urlParams.get(key) ?? "";
    return (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
  };
  const [statusFilter, setStatusFilter] = useState<UserStatus | "all">(() => pick("status", ["all", "active", "disabled", "locked", "archived"] as const, "all"));
  const [roleFilter, setRoleFilter] = useState(() => urlParams.get("role") ?? "");
  const [outletFilter, setOutletFilter] = useState(() => urlParams.get("outlet") ?? "");
  const [sortBy, setSortBy] = useState<"name" | "created_at" | "last_login_at" | "status" | "email">(() => pick("sort", ["name", "created_at", "last_login_at", "status", "email"] as const, "created_at"));
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">(() => pick("order", ["asc", "desc"] as const, "desc"));
  const [addedFilter, setAddedFilter] = useState<"" | "7" | "30" | "90">(() => pick("added", ["", "7", "30", "90"] as const, ""));
  const [mfaFilter, setMfaFilter] = useState<"" | "on" | "off">(() => pick("twostep", ["", "on", "off"] as const, ""));
  const [neverFilter, setNeverFilter] = useState(() => urlParams.get("never") === "1");
  const [attentionFilter, setAttentionFilter] = useState(() => urlParams.get("attention") === "1");
  const [pageSize, setPageSize] = useState<10 | 25 | 50>(() => (Number(urlParams.get("size")) === 10 ? 10 : Number(urlParams.get("size")) === 50 ? 50 : 25));
  const [page, setPage] = useState(() => Math.max(1, Number(urlParams.get("page")) || 1));
  // The branch chosen at the top of the page filters this list; "All outlets" there shows everyone.
  const { activeId: topOutlet, allSelected, supportsAll } = useBranch();
  const topKey = supportsAll && !allSelected ? topOutlet : "";
  const seenTop = useRef<string | null>(null);
  const urlOutlet = useRef(urlParams.get("outlet") ?? "");
  useEffect(() => {
    const first = seenTop.current === null;
    if (!first && seenTop.current === topKey) return;
    if (first && (urlOutlet.current || !topKey)) { seenTop.current = topKey; return; }
    // "Seen" is only recorded when the change is really applied, so a re-render in between cannot lose it.
    const t = setTimeout(() => { seenTop.current = topKey; setOutletFilter(topKey); setPage(1); }, 0);
    return () => clearTimeout(t);
  }, [topKey]);
  const [showMore, setShowMore] = useState(() => Boolean(urlParams.get("added") || urlParams.get("twostep") || urlParams.get("never")));
  const moreCount = [addedFilter, mfaFilter, neverFilter ? "1" : ""].filter(Boolean).length;
  const filterCount = moreCount + [roleFilter, outletFilter, statusFilter !== "all" ? "1" : "", attentionFilter ? "1" : "", localQuery].filter(Boolean).length;
  const clearFilters = () => {
    setStatusFilter("all");
    setRoleFilter("");
    setOutletFilter("");
    setAddedFilter("");
    setMfaFilter("");
    setNeverFilter(false);
    setAttentionFilter(false);
    setLocalQuery("");
    setPage(1);
  };
  const [totalUsers, setTotalUsers] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [generatedPinInfo, setGeneratedPinInfo] = useState<{ name: string; pin: string } | null>(null);

  // Create modal
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPin, setNewPin] = useState("");
  const [newRoleId, setNewRoleId] = useState("");
  const [createErrors, setCreateErrors] = useState<ValidationErrors>({});
  const [sameName, setSameName] = useState<IdentityUser[]>([]);

  const [adminPassword, setAdminPassword] = useState("");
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
    null | { kind: "disable" | "archive" | "restore"; user: IdentityUser }
  >(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [secret, setSecret] = useState<{ title: string; subtitle: string; label: string; value: string } | null>(null);

  const loadUsers = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [res, rolesRes, outletsRes, propsRes, sumRes] = await Promise.allSettled([
        usersApi.listUsers({
          page,
          limit: pageSize,
          search: debouncedQuery || undefined,
          status: statusFilter,
          role_id: roleFilter || undefined,
          outlet_id: outletFilter || undefined,
          created_from: sinceDate(addedFilter),
          mfa: mfaFilter ? mfaFilter === "on" : undefined,
          never_signed_in: neverFilter || undefined,
          attention: attentionFilter || undefined,
          sort: sortBy,
          order: sortOrder,
        }),
        orgApi.listRoles(),
        orgApi.listOutlets(),
        orgApi.listProperties(),
        usersApi.userSummary(outletFilter || undefined),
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
      if (sumRes.status === "fulfilled") setSummary(sumRes.value);
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, page, pageSize, debouncedQuery, statusFilter, roleFilter, outletFilter, addedFilter, mfaFilter, neverFilter, attentionFilter, sortBy, sortOrder, notify]);

  useEffect(() => {
    const id = setTimeout(() => {
      const next = (localQuery || searchQuery).trim();
      setDebouncedQuery((prev) => {
        if (prev !== next) setPage(1);
        return next;
      });
    }, 300);
    return () => clearTimeout(id);
  }, [localQuery, searchQuery]);

  useEffect(() => {
    const sp = new URLSearchParams();
    if (debouncedQuery) sp.set("q", debouncedQuery);
    if (statusFilter !== "all") sp.set("status", statusFilter);
    if (roleFilter) sp.set("role", roleFilter);
    if (outletFilter) sp.set("outlet", outletFilter);
    if (addedFilter) sp.set("added", addedFilter);
    if (mfaFilter) sp.set("twostep", mfaFilter);
    if (neverFilter) sp.set("never", "1");
    if (attentionFilter) sp.set("attention", "1");
    if (sortBy !== "created_at") sp.set("sort", sortBy);
    if (sortOrder !== "desc") sp.set("order", sortOrder);
    if (pageSize !== 25) sp.set("size", String(pageSize));
    if (page > 1) sp.set("page", String(page));
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [debouncedQuery, statusFilter, roleFilter, outletFilter, addedFilter, mfaFilter, neverFilter, attentionFilter, sortBy, sortOrder, pageSize, page, pathname, router]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadUsers();
    }, 0);
    return () => clearTimeout(id);
  }, [loadUsers]);

  // Warn (not block) when somebody with the same name is already on the team: two "Rahul Singh" cause mix-ups.
  useEffect(() => {
    const name = newName.trim();
    if (!showCreate || name.length < 3) return;
    let alive = true;
    const id = setTimeout(() => {
      usersApi
        .listUsers({ search: name, limit: 10, status: "all", include_archived: true })
        .then((res) => {
          if (!alive) return;
          const list = Array.isArray(res) ? res : res.data || res.items || [];
          const norm = (x: string) => x.trim().toLowerCase().replace(/\s+/g, " ");
          setSameName(list.filter((u) => norm(u.name) === norm(name)).slice(0, 3));
        })
        .catch(() => alive && setSameName([]));
    }, 400);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [newName, showCreate]);

  const resetCreate = () => {
    setSameName([]);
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
        created_from: sinceDate(addedFilter),
        mfa: mfaFilter ? mfaFilter === "on" : undefined,
        never_signed_in: neverFilter || undefined,
        attention: attentionFilter || undefined,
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
    const items: MenuItem[] = [{ label: "Open profile", icon: <FaUsers size={12} />, onSelect: () => router.push(`/staff/${u.id}`) }];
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
  } as const;

  const handleConfirm = async (data: { password?: string; reason?: string }) => {
    if (!confirm) return;
    const target = confirm.user;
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
      }
      setConfirm(null);
      await loadUsers();
    } catch (err) {
      setConfirmError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setConfirmBusy(false);
    }
  };

  const pickSummary = (p: SummaryPick) => {
    setStatusFilter(p === "active" ? "active" : "all");
    setAttentionFilter(p === "attention");
    setPage(1);
  };

  const giveableRoles = rolesForSignIn(rolesYouCanGive(roles), signInKind);
  const newRole = roles.find((r) => r.id === newRoleId);
  const newChoices = scopeChoices(newRole, properties, outlets);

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
          description={`${confirmCopy[confirm.kind].description} (${confirm.user.name})`}
          confirmLabel={confirmCopy[confirm.kind].label}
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

      <StaffSummary
        summary={summary}
        pendingInvites={pendingInvites}
        canInvite={hasPerm("user.manage")}
        picked={attentionFilter ? "attention" : statusFilter === "active" ? "active" : statusFilter === "all" ? "all" : null}
        onPick={pickSummary}
      />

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
          </div>
        </div>
        <div className="sf-filters">
          <div className="df-seg-group overflow-auto">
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
          <button
            type="button"
            className={`fv-chip-btn sf-attn ${attentionFilter ? "is-on" : ""}`}
            aria-pressed={attentionFilter}
            onClick={() => { setAttentionFilter((v) => !v); setPage(1); }}
          >
            <FaExclamationTriangle size={11} aria-hidden="true" />
            <span>Need a look</span>
          </button>
          <Button variant={showMore || moreCount ? "soft" : "secondary"} size="sm" aria-expanded={showMore} onClick={() => setShowMore((v) => !v)}>
            More filters{moreCount ? ` (${moreCount})` : ""}
          </Button>
          {filterCount > 0 && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>
        {showMore && (
          <div className="row g-3">
            <div className="col-sm-4">
              <FormField label="Added">
                {(p) => (
                  <Select
                    {...p}
                    value={addedFilter}
                    onValueChange={(v) => { setAddedFilter(v as typeof addedFilter); setPage(1); }}
                    options={[
                      { value: "", label: "Any time" },
                      { value: "7", label: "Last 7 days" },
                      { value: "30", label: "Last 30 days" },
                      { value: "90", label: "Last 90 days" },
                    ]}
                  />
                )}
              </FormField>
            </div>
            <div className="col-sm-4">
              <FormField label="Two-step sign-in">
                {(p) => (
                  <Select
                    {...p}
                    value={mfaFilter}
                    onValueChange={(v) => { setMfaFilter(v as typeof mfaFilter); setPage(1); }}
                    options={[
                      { value: "", label: "Everyone" },
                      { value: "on", label: "Two-step is on" },
                      { value: "off", label: "Two-step is off" },
                    ]}
                  />
                )}
              </FormField>
            </div>
            <div className="col-sm-4">
              <FormField label="Sign-in history">
                {(p) => (
                  <Select
                    {...p}
                    value={neverFilter ? "never" : ""}
                    onValueChange={(v) => { setNeverFilter(v === "never"); setPage(1); }}
                    options={[
                      { value: "", label: "Everyone" },
                      { value: "never", label: "Never signed in" },
                    ]}
                  />
                )}
              </FormField>
            </div>
          </div>
        )}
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
          <table className="table pos-table sf-table align-middle mb-0" style={{ color: "var(--text-primary)" }}>
            <thead>
              <tr>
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
                <th>Role and place</th>
                <th>Sign-in</th>
                <th>Status</th>
                <th>Last seen</th>
                <th style={{ width: 56 }}><span className="visually-hidden">Actions</span></th>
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
                  <td colSpan={7}>
                    <div className="sf-empty">
                      <span className="sf-empty-icon" aria-hidden="true">{filterCount > 0 ? <FaSearch /> : <FaUsers />}</span>
                      <div className="sf-empty-title">{filterCount > 0 ? "Nobody matches these filters" : "No staff yet"}</div>
                      <div style={{ fontSize: "0.84rem" }}>
                        {filterCount > 0 ? "Try a different search, or clear the filters." : "Add your first cashier, captain or manager."}
                      </div>
                      <div className="mt-2">
                        {filterCount > 0 ? (
                          <Button variant="secondary" size="sm" onClick={clearFilters}>Clear filters</Button>
                        ) : hasPerm("user.manage") ? (
                          <Button size="sm" leftIcon={<FaUserPlus size={12} />} onClick={() => setShowCreate(true)}>Add staff</Button>
                        ) : null}
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const role = roleLabel(u);
                  const place = placeLabel(u);
                  const risk = riskOf(u);
                  const locked = u.status === "locked";
                  const canAct = hasPerm("user.manage") && !isSelf(u.id) && !outranks(u);
                  return (
                    <tr key={u.id} className={u.status === "disabled" || u.status === "archived" ? "sf-row-off" : undefined}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(u.id)}
                          onChange={() => toggleSelect(u.id)}
                          disabled={isSelf(u.id) || outranks(u)}
                          title={isSelf(u.id) ? "This is you. Use My profile for your own account." : outranks(u) ? "This person has the same or more access than you." : undefined}
                          className="form-check-input"
                          aria-label={`Select ${u.name}`}
                        />
                      </td>
                      <td>
                        <div className="sf-person">
                          <Avatar name={u.name} />
                          <div className="min-w-0">
                            <Link href={`/staff/${u.id}`} className="sf-name" title="Open profile">
                              {u.name}
                            </Link>
                            {isSelf(u.id) && (
                              <span className="ms-2 align-middle">
                                <StatusChip tone="info" dot={false}>You</StatusChip>
                              </span>
                            )}
                            {outranks(u) && (
                              <span className="ms-2 align-middle" title="They have the same or more access than you, so you can look but not change.">
                                <StatusChip tone="neutral" dot={false}>Same or more access</StatusChip>
                              </span>
                            )}
                            <div className="sf-sub sf-clip">{u.email || u.phone || "Counter PIN only"}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="fw-semibold sf-clip" title={role.full}>{role.short}</div>
                        <div className="sf-sub sf-clip" title={place.full}>{place.short}</div>
                      </td>
                      <td>
                        <div className="sf-methods">
                          {signInMethods(u).map((m) => (
                            <span key={m} className="sf-method">
                              {m === "email" ? <FaEnvelope size={10} aria-hidden="true" /> : <FaKey size={10} aria-hidden="true" />}
                              {m === "email" ? "Email" : "Counter PIN"}
                            </span>
                          ))}
                          {signInMethods(u).length === 0 && <span className="sf-method">Not set up</span>}
                        </div>
                        {risk ? (
                          <span className="sf-risk" title={risk.hint}>
                            <FaExclamationTriangle size={10} aria-hidden="true" />
                            {risk.label}
                          </span>
                        ) : u.status === "active" && u.email && u.mfa_enabled ? (
                          <span className="sf-safe" title="Two-step sign-in is on">
                            <FaShieldAlt size={10} aria-hidden="true" />
                            Two-step on
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <StatusChip tone={STATUS_TONE[u.status] ?? "neutral"}>{STATUS_LABEL[u.status] ?? u.status}</StatusChip>
                      </td>
                      <td>
                        <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>{lastSeenLabel(u, timeAgo)}</div>
                        {locked && canAct && (
                          <button
                            type="button"
                            className="sf-link"
                            onClick={() => void run(() => usersApi.unlockUser(u.id), { success: `${u.name} unlocked.`, onSuccess: loadUsers })}
                          >
                            <FaLockOpen size={10} className="me-1" aria-hidden="true" />
                            Unlock
                          </button>
                        )}
                      </td>
                      <td className="text-end">
                        {isSelf(u.id) ? null : canAct ? (
                          <MenuButton label={`Actions for ${u.name}`} items={rowItems(u)} />
                        ) : (
                          <Button variant="ghost" size="sm" onClick={() => router.push(`/staff/${u.id}`)}>
                            View
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3">
          <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }} className="tabular-nums">
            {totalUsers === 0 ? "No staff" : `Showing ${(page - 1) * pageSize + 1}-${Math.min(page * pageSize, totalUsers)} of ${totalUsers} staff`}
          </span>
          <div className="d-flex flex-wrap align-items-center gap-3">
            <label className="d-flex align-items-center gap-2 mb-0" style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
              Rows per page
              <span style={{ width: 84 }}>
                <Select
                  value={String(pageSize)}
                  onValueChange={(v) => { setPageSize(Number(v) as 10 | 25 | 50); setPage(1); }}
                  aria-label="Rows per page"
                  options={[10, 25, 50].map((n) => ({ value: String(n), label: String(n) }))}
                />
              </span>
            </label>
            <div className="d-flex gap-2">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="pos-btn-icon px-3 py-1" style={{ fontSize: "0.8rem" }}>
                Prev
              </button>
              <span className="align-self-center tabular-nums" style={{ fontSize: "0.8rem" }}>
                Page {page} of {totalPages}
              </span>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="pos-btn-icon px-3 py-1" style={{ fontSize: "0.8rem" }}>
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Add staff */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Add staff"
        description="Create an account for someone who works with you."
        icon={<FaUserPlus size={14} />}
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
              <button type="button" role="radio" aria-checked={signInKind === "pin"} className="fv-choice" onClick={() => { setSignInKind("pin"); setNewRoleId(""); setNewScopeId(""); }}>
                <span className="sf-choice-row">
                  <span className="sf-choice-icon" aria-hidden="true"><FaIdCard size={15} /></span>
                  <span>
                    <span className="fv-choice-title d-block">Counter staff</span>
                    <span className="fv-choice-text">Cashiers and captains. They sign in at the counter or on the captain app with a PIN. No email needed.</span>
                  </span>
                </span>
              </button>
              <button type="button" role="radio" aria-checked={signInKind === "email"} className="fv-choice" onClick={() => { setSignInKind("email"); setNewRoleId(""); setNewScopeId(""); }}>
                <span className="sf-choice-row">
                  <span className="sf-choice-icon" aria-hidden="true"><FaLaptop size={15} /></span>
                  <span>
                    <span className="fv-choice-title d-block">Back-office staff</span>
                    <span className="fv-choice-text">Managers, accountants and store keepers. They sign in on the website with email and password.</span>
                  </span>
                </span>
              </button>
            </div>
            {signInKind === "email" && (
              <div className="sf-callout mt-2" role="note">
                <FaInfoCircle size={13} aria-hidden="true" />
                <span>Prefer not to choose their password? Use the <Link href="/staff/invitations">Invitations tab</Link> instead. They set their own.</span>
              </div>
            )}
          </section>

          <section className="d-flex flex-column gap-3">
            <div className="fv-section-title">Person</div>
            <FormField label="Full name" required error={createErrors.newName}>
              {(p) => <input {...p} className="fv-input" value={newName} autoComplete="off" onChange={(e) => setNewName(e.target.value)} />}
            </FormField>
            {sameName.length > 0 && newName.trim().length >= 3 && (
              <div className="sf-callout is-warn" role="note">
                <FaExclamationTriangle size={13} aria-hidden="true" style={{ color: "#d97706" }} />
                <div>
                <div className="fw-semibold">Someone with this name is already on your team</div>
                {sameName.map((u) => (
                  <div key={u.id} style={{ color: "var(--text-secondary)" }}>
                    <Link href={`/staff/${u.id}`} target="_blank" style={{ color: "inherit" }}>{u.name}</Link>
                    {" · "}{formatUserRoles(u.roles) || "No role"}{u.email ? ` · ${u.email}` : ""}{u.status === "archived" ? " · archived" : ""}
                  </div>
                ))}
                <div style={{ color: "var(--text-secondary)" }}>You can still add a new person, but check it is not the same one.</div>
                </div>
              </div>
            )}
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
                  onValueChange={(v) => { setNewRoleId(v); setNewScopeId(""); }}
                  placeholder={giveableRoles.length ? "Choose a role" : "No role available to you"}
                  disabled={giveableRoles.length === 0}
                  options={giveableRoles.map((r) => ({ value: r.id, label: r.name, description: roleDescription(r) }))}
                />
              )}
            </FormField>
            {newRoleId && (
              <ScopePicker
                label={signInKind === "pin" ? "Where do they work?" : "Where will they work?"}
                scopeType={newScopeType}
                scopeId={newScopeId}
                onChange={(t, id) => {
                  setNewScopeType(t);
                  setNewScopeId(id);
                }}
                properties={newChoices.properties}
                outlets={newChoices.outlets}
                allowedTypes={newChoices.types}
                error={createErrors.newScope}
              />
            )}
          </section>
        </form>
      </Modal>
    </div>
  );
}
