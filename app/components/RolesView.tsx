"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FaChevronDown,
  FaClock,
  FaCopy,
  FaKey,
  FaUsers,
  FaCheckCircle,
  FaLock,
  FaPencilAlt,
  FaPlus,
  FaSearch,
  FaTrashAlt,
  FaUndo,
  FaUserShield,
} from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { orgApi } from "../lib/api/orgApi";
import { usersApi } from "../lib/api/usersApi";
import type { IdentityUser, Permission, Role } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import { KNOWN_PERMISSION_KEYS, PERMISSION_GROUPS, ROLE_PURPOSE, permissionLabel, type PermissionGroup, type PermissionItem } from "../lib/permissionText";
import { useAction } from "../lib/useAction";
import RolesByPerson from "./RolesByPerson";
import RolesCompare from "./RolesCompare";
import PermGlance, { GroupIcon } from "./PermGlance";
import MenuButton, { type MenuItem } from "./ui/MenuButton";
import "../roles.css";
import Avatar from "./ui/Avatar";
import Button from "./ui/Button";
import ConfirmDialog from "./ui/ConfirmDialog";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import Select from "./ui/Select";
import StatusChip from "./ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

type Draft = Record<string, { on: boolean; limit: string }>;

const keyOf = (p: string | { key: string }) => (typeof p === "string" ? p : p.key);
const limitOf = (p: string | { key: string; limit?: number | null }) => (typeof p === "string" ? null : (p.limit ?? null));

function draftOf(role: Role): Draft {
  const d: Draft = {};
  for (const p of role.permissions ?? []) {
    const lim = limitOf(p);
    d[keyOf(p)] = { on: true, limit: lim === null ? "" : String(Number(lim)) };
  }
  return d;
}

function sameDraft(a: Draft, b: Draft) {
  const ka = Object.keys(a).filter((k) => a[k].on).sort();
  const kb = Object.keys(b).filter((k) => b[k].on).sort();
  if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
  return ka.every((k) => (a[k].limit || "") === (b[k].limit || ""));
}

const unwrap = <T,>(res: unknown): T[] => {
  if (Array.isArray(res)) return res as T[];
  const r = res as { data?: T[]; items?: T[] };
  return r?.data ?? r?.items ?? [];
};

function slugOf(name: string) {
  const s = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 50);
  return /^[a-z]/.test(s) && s.length >= 2 ? s : `role_${s || "custom"}`;
}

export default function RolesView() {
  const { hasPerm } = useAuth();
  const action = useAction();
  const canManageRoles = hasPerm("role.manage");

  const [roles, setRoles] = useState<Role[]>([]);
  const [serverPerms, setServerPerms] = useState<Permission[]>([]);
  const [holdersList, setHoldersList] = useState<IdentityUser[]>([]);
  const [holdersState, setHoldersState] = useState<"idle" | "loading" | "error">("idle");
  const [roleFilter, setRoleFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<"role" | "person" | "compare">("role");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"can" | "people">("can");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newFrom, setNewFrom] = useState("");
  const [newError, setNewError] = useState<string | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [renameNote, setRenameNote] = useState("");
  const [newNote, setNewNote] = useState("");

  const load = useCallback(async () => {
    setError(null);
    const [r, p] = await Promise.allSettled([orgApi.listRoles(), orgApi.listPermissions()]);
    if (r.status === "fulfilled") {
      setRoles(r.value);
      setSelectedId((cur) => (cur && r.value.some((x) => x.id === cur) ? cur : r.value[0]?.id ?? null));
    } else {
      setError(r.reason instanceof Error ? r.reason.message : "Could not load the roles.");
    }
    if (p.status === "fulfilled") setServerPerms(p.value);
    setLoading(false);
  }, []);

  useEffect(() => {
    const id = setTimeout(() => void load(), 0);
    return () => clearTimeout(id);
  }, [load]);

  const role = roles.find((r) => r.id === selectedId) ?? null;
  const serverText = useMemo(() => new Map(serverPerms.map((p) => [p.key, p.description ?? p.name ?? ""])), [serverPerms]);

  const countOf = (r: Role) => r.people_count ?? 0;

  // The people of the chosen role are loaded only when somebody opens that tab, not for every role up front.
  const holderRoleId = mode === "role" && tab === "people" ? role?.id : undefined;
  useEffect(() => {
    if (!holderRoleId) return;
    let live = true;
    const id = setTimeout(() => {
      setHoldersState("loading");
      usersApi
        .listUsers({ role_id: holderRoleId, limit: 100, page: 1 })
        .then((res) => { if (live) { setHoldersList(unwrap<IdentityUser>(res)); setHoldersState("idle"); } })
        .catch(() => { if (live) setHoldersState("error"); });
    }, 0);
    return () => { live = false; clearTimeout(id); };
  }, [holderRoleId]);

  const saved = useMemo(() => (role ? draftOf(role) : {}), [role]);
  const working = draft ?? saved;
  const dirty = draft !== null && !sameDraft(draft, saved);

  // Things in this role that I do not hold myself: then the server will not let me change it.
  const notMine = useMemo(
    () => Object.keys(saved).filter((k) => saved[k].on && !hasPerm(k)),
    [saved, hasPerm],
  );
  const editable = Boolean(role && !role.is_system && canManageRoles && notMine.length === 0);
  const isOwnerRole = role?.key === "tenant_owner";
  const [confirm, setConfirm] = useState<null | "edit" | "reset" | "delete">(null);

  const select = (id: string) => {
    if (id === selectedId) return;
    if (dirty && !window.confirm("You have changes that are not saved. Leave without saving?")) return;
    setSelectedId(id);
    setDraft(null);
    setTab("can");
    setQuery("");
  };

  const toggle = (key: string, on: boolean) => {
    const base = draft ?? saved;
    setDraft({ ...base, [key]: { on, limit: base[key]?.limit ?? "" } });
  };
  const setLimit = (key: string, limit: string) => {
    const base = draft ?? saved;
    setDraft({ ...base, [key]: { on: base[key]?.on ?? true, limit: limit.replace(/[^0-9.]/g, "") } });
  };
  const setGroup = (keys: string[], on: boolean) => {
    const base = draft ?? saved;
    const next = { ...base };
    for (const k of keys) {
      if (on && !hasPerm(k)) continue;
      next[k] = { on, limit: base[k]?.limit ?? "" };
    }
    setDraft(next);
  };

  const save = () => {
    if (!role || !draft) return;
    const permissions = Object.entries(draft)
      .filter(([, v]) => v.on)
      .map(([key, v]) => ({ key, limit: v.limit.trim() === "" ? null : Number(v.limit) }));
    void action.run(() => orgApi.updateRole(role.id, { permissions }), {
      success: "Saved. The new access applies the next time each person signs in or refreshes.",
      onSuccess: async () => {
        setDraft(null);
        await load();
      },
    });
  };

  const create = () => {
    const name = newName.trim();
    if (name.length < 2) {
      setNewError("Give the role a name, for example “Floor supervisor”.");
      return;
    }
    setNewError(null);
    const make = (key: string) =>
      orgApi.createRole({ name, key, description: newNote.trim() || undefined, copy_from_role_id: newFrom || undefined });
    void action.run(
      async () => {
        const base = slugOf(name);
        try {
          return await make(base);
        } catch (e) {
          if (e instanceof ApiError && (e.status === 409 || e.status === 400 || e.status === 500)) {
            return await make(`${base.slice(0, 50)}_${Math.random().toString(36).slice(2, 6)}`);
          }
          throw e;
        }
      },
      {
        success: `“${name}” is ready. Choose what it can do.`,
        onSuccess: async () => {
          setNewOpen(false);
          setNewName("");
          setNewNote("");
          setNewFrom("");
          await load();
        },
        onError: (m) => setNewError(m),
        silent: true,
      },
    ).then((created) => {
      if (created?.id) {
        setSelectedId(created.id);
        setDraft(null);
        setTab("can");
        setMode("role");
      }
    });
  };

  const rename = () => {
    if (!role || renameValue.trim().length < 2) return;
    void action.run(() => orgApi.updateRole(role.id, { name: renameValue.trim(), description: renameNote.trim() || null }), {
      success: "Saved.",
      onSuccess: async () => {
        setRenameOpen(false);
        await load();
      },
    });
  };

  const q = query.trim().toLowerCase();
  const groups = useMemo((): PermissionGroup[] => {
    const known = PERMISSION_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter((i) => !q || `${i.label} ${i.help} ${g.title}`.toLowerCase().includes(q)),
    }));
    // keys a newer server knows about that this screen has no sentence for yet
    const extra = serverPerms
      .filter((p) => !KNOWN_PERMISSION_KEYS.has(p.key))
      .map((p): PermissionItem => ({ key: p.key, label: permissionLabel(p.key, p.description), help: "" }))
      .filter((i) => !q || i.label.toLowerCase().includes(q));
    const all = extra.length ? [...known, { id: "other", title: "Other", blurb: "", items: extra }] : known;
    return all.filter((g) => g.items.length > 0);
  }, [q, serverPerms]);

  const onCount = Object.values(working).filter((v) => v.on).length;
  const totalCount = PERMISSION_GROUPS.reduce((n, g) => n + g.items.length, 0);

  const purpose = (r: Role) => r.description?.trim() || ROLE_PURPOSE[r.key ?? ""] || (r.is_system ? "" : "A role made for this business.");

  if (loading) return <LoadingState label="Loading roles..." />;
  if (error && roles.length === 0) return <ErrorState message={error} onRetry={() => void load()} />;

  const copyOptions = [
    { value: "", label: "Start empty", description: "Choose everything yourself" },
    ...roles.map((r) => ({ value: r.id, label: `Copy of ${r.name}`, description: purpose(r) || undefined })),
  ];

  const rf = roleFilter.trim().toLowerCase();
  const visibleRoles = roles.filter((r) => !rf || `${r.name} ${purpose(r)}`.toLowerCase().includes(rf));
  const standardRoles = visibleRoles.filter((r) => r.is_system);
  const ownRoles = visibleRoles.filter((r) => !r.is_system);

  // What saving would change, compared with what the role allows now.
  const diff = { added: 0, removed: 0, limits: 0 };
  if (dirty && draft) {
    for (const k of new Set([...Object.keys(saved), ...Object.keys(draft)])) {
      const was = saved[k]?.on ?? false;
      const now = draft[k]?.on ?? false;
      if (!was && now) diff.added += 1;
      else if (was && !now) diff.removed += 1;
      else if (was && now && (saved[k].limit || "") !== (draft[k].limit || "")) diff.limits += 1;
    }
  }
  const affected = role ? countOf(role) : 0;
  const changedOn = role?.updated_at ? new Date(role.updated_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null;

  const openRename = () => {
    if (!role) return;
    setRenameValue(role.name);
    setRenameNote(role.description ?? "");
    setRenameOpen(true);
  };
  const copyAsNew = () => {
    if (!role) return;
    setNewFrom(role.id);
    setNewName("");
    setNewNote("");
    setNewError(null);
    setNewOpen(true);
  };
  const moreItems: MenuItem[] = role && canManageRoles
    ? [
        { label: "Copy as a new role", icon: <FaCopy size={12} />, onSelect: copyAsNew },
        ...(role.customized ? [{ label: "Go back to standard", icon: <FaUndo size={12} />, onSelect: () => setConfirm("reset" as const) }] : []),
        ...(!role.is_system && !role.customized
          ? [{
              label: affected > 0 ? "Delete role (people have it)" : "Delete role",
              icon: <FaTrashAlt size={12} />,
              tone: "danger" as const,
              separated: true,
              disabled: affected > 0,
              onSelect: () => setConfirm("delete" as const),
            }]
          : []),
      ]
    : [];

  const roleCard = (r: Role) => {
    const n = countOf(r);
    return (
      <button key={r.id} type="button" onClick={() => select(r.id)} className={`fv-role-card ${r.id === selectedId ? "active" : ""}`} aria-current={r.id === selectedId}>
        <span className="fv-role-ico"><FaUserShield size={14} /></span>
        <span className="fv-role-main">
          <span className="fv-role-name">{r.name}</span>
          <span className="fv-role-sub">{purpose(r) || "No description"}</span>
          <span className="fv-role-meta">
            {!r.is_system || r.customized ? <StatusChip tone="info" dot={false}>{r.customized ? "Changed" : "Made by you"}</StatusChip> : null}
            <span>{n} {n === 1 ? "person" : "people"}</span>
          </span>
        </span>
      </button>
    );
  };

  return (
    <div className="rl d-flex flex-column gap-3">
      <header className="rl-header">
        <div>
          <h1 className="rl-title">Roles and permissions</h1>
          <p className="rl-lead">
            A role is a set of things a person is allowed to do. Give people a role under Staff. Someone who needs something different gets a role of their own, made here.
          </p>
        </div>
        {canManageRoles && (
          <Button leftIcon={<FaPlus size={11} />} onClick={() => { setNewError(null); setNewFrom(""); setNewNote(""); setNewOpen(true); }}>
            New role
          </Button>
        )}
      </header>

      <div className="fv-modebar" role="group" aria-label="View">
        <button type="button" aria-pressed={mode === "role"} onClick={() => setMode("role")}>By role</button>
        <button type="button" aria-pressed={mode === "person"} onClick={() => setMode("person")}>By person</button>
        <button type="button" aria-pressed={mode === "compare"} onClick={() => setMode("compare")}>Compare roles</button>
      </div>

      {mode === "person" && (
        <RolesByPerson
          roles={roles}
          serverPerms={serverPerms}
          canManageRoles={canManageRoles}
          onMakeRoleFor={(u, from) => { setNewError(null); setNewFrom(from ?? ""); setNewNote(""); setNewName(`${u.name.split(" ")[0]}'s role`); setNewOpen(true); }}
        />
      )}

      {mode === "compare" && <RolesCompare roles={roles} />}

      {mode === "role" && (
        <div className="fv-roles">
          <aside className="fv-roles-list" aria-label="Roles">
            <label className="fv-search rl-role-search">
              <FaSearch size={12} aria-hidden />
              <input value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} placeholder="Search roles" aria-label="Search roles" />
            </label>
            {standardRoles.length > 0 && <div className="rl-list-label">Standard roles</div>}
            {standardRoles.map(roleCard)}
            {ownRoles.length > 0 && <div className="rl-list-label">Your roles</div>}
            {ownRoles.map(roleCard)}
            {roles.length === 0 && <EmptyState title="No roles yet" />}
            {roles.length > 0 && visibleRoles.length === 0 && <EmptyState title="No role matches" description="Try a different word." />}
          </aside>

          <section className="fv-roles-detail" aria-live="polite">
            {!role ? (
              <EmptyState title="Pick a role" description="Choose a role on the left to see what it can do." />
            ) : (
              <>
                <div className="fv-role-head">
                  <div className="min-w-0">
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <h2 className="rl-role-title">{role.name}</h2>
                      <StatusChip tone={role.is_system ? "neutral" : "info"} dot={false}>{role.is_system ? "Standard" : role.customized ? "Changed for your business" : "Made by you"}</StatusChip>
                    </div>
                    <p className="rl-role-sub">{purpose(role) || "No description yet."}</p>
                  </div>
                  <div className="d-flex gap-2 align-items-center flex-wrap">
                    {role.is_system && canManageRoles && !isOwnerRole && (
                      <Button size="sm" leftIcon={<FaPencilAlt size={11} />} onClick={() => setConfirm("edit")}>Edit this role</Button>
                    )}
                    {!role.is_system && canManageRoles && (
                      <Button variant="secondary" size="sm" leftIcon={<FaPencilAlt size={11} />} onClick={openRename}>Name and description</Button>
                    )}
                    {moreItems.length > 0 && <MenuButton items={moreItems} label="More about this role" />}
                  </div>
                </div>

                <div className="rl-stats">
                  <div className="rl-stat s-green">
                    <span className="ico"><FaCheckCircle size={14} /></span>
                    <span className="k">Allowed</span>
                    <span className="v">{onCount}<small> of {totalCount}</small></span>
                    <span className="bar" aria-hidden><i style={{ width: `${Math.min(100, (onCount / totalCount) * 100)}%` }} /></span>
                  </div>
                  <div className="rl-stat s-blue"><span className="ico"><FaUsers size={14} /></span><span className="k">People</span><span className="v">{countOf(role)}<small> {countOf(role) === 1 ? "person" : "people"}</small></span></div>
                  <div className="rl-stat s-amber"><span className="ico"><FaKey size={13} /></span><span className="k">Signs in with</span><span className="v t">{role.needs_email === false ? "Counter PIN" : "Email and password"}</span></div>
                  <div className="rl-stat s-violet"><span className="ico"><FaClock size={13} /></span><span className="k">Last changed</span><span className="v t">{changedOn ?? "Standard role"}</span></div>
                </div>

                {role.is_system && (
                  <div className="fv-note">
                    <FaLock size={12} />
                    <span>
                      {isOwnerRole
                        ? "The Owner role is the same for every business and cannot be changed."
                        : "This is the standard role. Choose “Edit this role” to change it for your business only. Other businesses are not affected, and people who have it keep it."}
                    </span>
                  </div>
                )}
                {!role.is_system && !canManageRoles && (
                  <div className="fv-note"><FaLock size={12} /><span>You can look at this role but only an owner can change it.</span></div>
                )}
                {!role.is_system && canManageRoles && notMine.length > 0 && (
                  <div className="fv-note fv-note-warn">
                    <FaLock size={12} />
                    <span>
                      This role can do {notMine.length} {notMine.length === 1 ? "thing" : "things"} you cannot do yourself ({notMine.slice(0, 2).map((k) => permissionLabel(k, serverText.get(k))).join(", ")}
                      {notMine.length > 2 ? "…" : ""}), so you cannot change it. Someone with more access can.
                    </span>
                  </div>
                )}

                <div role="tablist" className="fv-tabs">
                  <button type="button" role="tab" aria-selected={tab === "can"} className="fv-tab" onClick={() => setTab("can")}>What they can do</button>
                  <button type="button" role="tab" aria-selected={tab === "people"} className="fv-tab" onClick={() => setTab("people")}>
                    People <span className="fv-count">{countOf(role)}</span>
                  </button>
                </div>

                {tab === "can" && (
                  <div className="d-flex flex-column gap-3">
                    <div className="fv-perm-top">
                      <div className="fv-perm-count">
                        <strong>{onCount}</strong> of {totalCount} things allowed
                        <div className="fv-meter" aria-hidden><span style={{ width: `${Math.min(100, (onCount / totalCount) * 100)}%` }} /></div>
                      </div>
                      <label className="fv-search">
                        <FaSearch size={12} aria-hidden />
                        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search, for example “refund”" aria-label="Search what a role can do" />
                      </label>
                    </div>

                    {!q && (
                      <PermGlance
                        groups={PERMISSION_GROUPS}
                        isOn={(k) => Boolean(working[k]?.on)}
                        onPick={(id) => {
                          setOpenGroups((o) => ({ ...o, [id]: true }));
                          setTimeout(() => document.getElementById(`rl-g-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
                        }}
                      />
                    )}

                    {groups.length === 0 && <EmptyState title="Nothing matches" description="Try a different word." />}

                    {groups.map((g) => {
                      const keys = g.items.map((i) => i.key);
                      const on = keys.filter((k) => working[k]?.on).length;
                      const open = q ? true : (openGroups[g.id] ?? on > 0);
                      return (
                        <div key={g.id} id={`rl-g-${g.id}`} className="fv-perm-group">
                          <button type="button" className="fv-perm-group-head" aria-expanded={open} onClick={() => setOpenGroups((o) => ({ ...o, [g.id]: !open }))}>
                            <span className="rl-ghead">
                              <GroupIcon id={g.id} />
                              <span>
                                <span className="fv-perm-group-title">{g.title}</span>
                                {g.blurb && <span className="fv-perm-group-blurb">{g.blurb}</span>}
                              </span>
                            </span>
                            <span className="fv-perm-group-right">
                              <span className={`fv-pill-count ${on === 0 ? "none" : on === keys.length ? "all" : ""}`}>{on === 0 ? "None" : on === keys.length ? "All" : `${on} of ${keys.length}`}</span>
                              <FaChevronDown size={11} className={open ? "rot" : ""} aria-hidden />
                            </span>
                          </button>
                          {open && (
                            <div className="fv-perm-body">
                              {editable && !q && (
                                <div className="fv-perm-bulk">
                                  <button type="button" onClick={() => setGroup(keys, true)}>Allow all</button>
                                  <button type="button" onClick={() => setGroup(keys, false)}>Allow none</button>
                                </div>
                              )}
                              {g.items.map((i) => {
                                const checked = Boolean(working[i.key]?.on);
                                const was = Boolean(saved[i.key]?.on);
                                const mine = hasPerm(i.key);
                                const locked = !editable || (!mine && !checked);
                                const limit = i.limit;
                                const state = checked && !was ? "added" : !checked && was ? "removed" : checked && was && (working[i.key]?.limit || "") !== (saved[i.key]?.limit || "") ? "limit" : "";
                                return (
                                  <div key={i.key} className={`fv-perm-row ${checked ? "on" : ""} ${state ? `chg-${state}` : ""}`}>
                                    <label className="fv-switch">
                                      <input type="checkbox" checked={checked} disabled={locked} onChange={(e) => toggle(i.key, e.target.checked)} aria-label={i.label} />
                                      <span className="fv-switch-track" aria-hidden />
                                    </label>
                                    <div className="fv-perm-text">
                                      <div className="fv-perm-label">
                                        {i.label}
                                        {state === "added" && <span className="fv-tag add">Will be allowed</span>}
                                        {state === "removed" && <span className="fv-tag rem">Will be taken away</span>}
                                        {state === "limit" && <span className="fv-tag lim">Limit changed</span>}
                                      </div>
                                      {i.help && <div className="fv-perm-help">{i.help}</div>}
                                      {editable && !mine && !checked && <div className="fv-perm-help fv-perm-warn"><FaLock size={9} /> You do not have this yourself, so you cannot give it.</div>}
                                      {limit && checked && (
                                        <div className="fv-perm-limit">
                                          <span>{limit.label}</span>
                                          <input
                                            inputMode="decimal"
                                            value={working[i.key]?.limit ?? ""}
                                            onChange={(e) => setLimit(i.key, e.target.value)}
                                            disabled={!editable}
                                            placeholder="No limit"
                                            aria-label={limit.label}
                                          />
                                          <span>{limit.unit}</span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {tab === "people" && (
                  <div className="d-flex flex-column gap-2">
                    {holdersState === "loading" && <LoadingState label="Loading people..." />}
                    {holdersState === "error" && <ErrorState message="Could not load the people who have this role." onRetry={() => { setHoldersState("idle"); setTab("can"); setTimeout(() => setTab("people"), 0); }} />}
                    {holdersState === "idle" && holdersList.length === 0 && (
                      <EmptyState title="Nobody has this role yet" description="Give it to someone from their page under Staff." action={<Link className="btn btn-sm btn-outline-secondary" href="/staff">Go to Staff</Link>} />
                    )}
                    {holdersState === "idle" && holdersList.map((u) => (
                      <Link key={u.id} href={`/staff/${u.id}`} className="fv-holder">
                        <Avatar name={u.name} size={34} />
                        <span className="min-w-0">
                          <span className="fv-holder-name">{u.name}</span>
                          <span className="fv-holder-sub">{u.email || u.phone || "Counter PIN"}</span>
                        </span>
                        <StatusChip tone={u.status === "active" ? "success" : "neutral"}>{u.status === "active" ? "Active" : String(u.status)}</StatusChip>
                      </Link>
                    ))}
                    <p className="fv-perm-help mb-0 mt-1">
                      Someone who needs a bit more or less than this role? Make a copy of it, change what differs, and give them the copy.
                    </p>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {dirty && mode === "role" && (
        <div className="fv-savebar" role="region" aria-label="Unsaved changes">
          <span>
            <strong>{diff.added} allowed, {diff.removed} taken away{diff.limits ? `, ${diff.limits} ${diff.limits === 1 ? "limit" : "limits"} changed` : ""}.</strong>{" "}
            {affected > 0 ? `${affected} ${affected === 1 ? "person gets" : "people get"} this as soon as you save.` : "Nobody has this role yet."}
          </span>
          <span className="d-flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDraft(null)} disabled={action.busy}>Discard</Button>
            <Button size="sm" onClick={save} loading={action.busy}>Save changes</Button>
          </span>
        </div>
      )}

      <Modal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="New role"
        icon={<FaUserShield size={15} />}
        description="Name it, then choose what it can do on the next screen."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setNewOpen(false)}>Cancel</Button>
            <Button onClick={create} loading={action.busy}>Create role</Button>
          </>
        }
      >
        <div className="d-flex flex-column gap-3">
          <FormField label="Role name" required error={newError}>
            {(p) => <input {...p} className="pos-input w-100 px-3 py-2" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={100} placeholder="For example: Floor supervisor" />}
          </FormField>
          <FormField label="What is it for?" hint="Optional. One sentence, shown under the name.">
            {(p) => <input {...p} className="pos-input w-100 px-3 py-2" value={newNote} onChange={(e) => setNewNote(e.target.value)} maxLength={300} placeholder="For example: Captain who may also give small discounts" />}
          </FormField>
          <div className="rl-choice" role="radiogroup" aria-label="Start from">
            <button type="button" role="radio" aria-checked={newFrom === ""} className={newFrom === "" ? "on" : ""} onClick={() => setNewFrom("")}>
              <strong>Start empty</strong>
              <span>Choose everything yourself</span>
            </button>
            <button type="button" role="radio" aria-checked={newFrom !== ""} className={newFrom !== "" ? "on" : ""} onClick={() => setNewFrom(newFrom || roles[0]?.id || "")}>
              <strong>Copy a role</strong>
              <span>Change only what is different</span>
            </button>
          </div>
          {newFrom !== "" && (
            <FormField label="Copy of">
              {(p) => <Select {...p} value={newFrom} onValueChange={setNewFrom} options={copyOptions.filter((o) => o.value !== "")} />}
            </FormField>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirm === "edit"}
        title={`Edit ${role?.name ?? "this role"} for your business?`}
        description="Your business gets its own version of this role, with the same name and the same permissions. Everyone in your business who has it keeps it, and nothing changes until you save."
        hint="You can go back to the standard role at any time."
        confirmLabel="Yes, edit it"
        submitting={action.busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (!role) return;
          void action
            .run(() => orgApi.customizeRole(role.id), {
              success: "Now choose what this role can do, then save.",
              onSuccess: async () => { setConfirm(null); await load(); },
            })
            .then((made) => { if (made?.id) { setSelectedId(made.id); setDraft(null); setTab("can"); } });
        }}
      />
      <ConfirmDialog
        open={confirm === "reset"}
        title="Go back to the standard role?"
        description="Your changes to this role are dropped and everybody who has it gets the standard permissions again."
        confirmLabel="Go back to standard"
        danger
        submitting={action.busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (!role) return;
          void action
            .run(() => orgApi.resetRoleToStandard(role.id), {
              success: "This role is the standard role again.",
              onSuccess: async () => { setConfirm(null); setDraft(null); await load(); },
            })
            .then((back) => { if (back?.id) setSelectedId(back.id); });
        }}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        title={`Delete “${role?.name ?? "this role"}”?`}
        description="The role is removed for good. Nobody has it, so nobody loses access."
        confirmLabel="Delete role"
        danger
        submitting={action.busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (!role) return;
          void action.run(() => orgApi.deleteRole(role.id), {
            success: "Role deleted.",
            onSuccess: async () => { setConfirm(null); setDraft(null); setSelectedId(null); await load(); },
          });
        }}
      />

      <Modal
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        title="Name and description"
        icon={<FaPencilAlt size={14} />}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenameOpen(false)}>Cancel</Button>
            <Button onClick={rename} loading={action.busy} disabled={renameValue.trim().length < 2}>Save</Button>
          </>
        }
      >
        <div className="d-flex flex-column gap-3">
          <FormField label="Role name">
            {(p) => <input {...p} className="pos-input w-100 px-3 py-2" value={renameValue} onChange={(e) => setRenameValue(e.target.value)} maxLength={100} />}
          </FormField>
          <FormField label="What is it for?" hint="Optional. One sentence, shown under the name.">
            {(p) => <input {...p} className="pos-input w-100 px-3 py-2" value={renameNote} onChange={(e) => setRenameNote(e.target.value)} maxLength={300} />}
          </FormField>
        </div>
      </Modal>
    </div>
  );
}
