"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FaChevronDown,
  FaCopy,
  FaLock,
  FaPencilAlt,
  FaPlus,
  FaSearch,
  FaUserShield,
} from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { orgApi } from "../lib/api/orgApi";
import { usersApi } from "../lib/api/usersApi";
import { distinctRoleNames } from "../lib/api/types";
import type { IdentityUser, Permission, Role } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import { KNOWN_PERMISSION_KEYS, PERMISSION_GROUPS, ROLE_PURPOSE, permissionLabel, type PermissionGroup, type PermissionItem } from "../lib/permissionText";
import { useAction } from "../lib/useAction";
import RolesByPerson from "./RolesByPerson";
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
  const [people, setPeople] = useState<IdentityUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<"role" | "person">("role");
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

  const load = useCallback(async () => {
    setError(null);
    const everyone = async () => {
      const all: IdentityUser[] = [];
      for (let page = 1; page <= 20; page++) {
        const res = await usersApi.listUsers({ limit: 100, page });
        const rows = unwrap<IdentityUser>(res);
        all.push(...rows);
        const pages = (res as { meta?: { pages?: number } })?.meta?.pages ?? 1;
        if (page >= pages || rows.length === 0) break;
      }
      return all;
    };
    const [r, p, u] = await Promise.allSettled([orgApi.listRoles(), orgApi.listPermissions(), everyone()]);
    if (r.status === "fulfilled") {
      setRoles(r.value);
      setSelectedId((cur) => cur ?? r.value[0]?.id ?? null);
    } else {
      setError(r.reason instanceof Error ? r.reason.message : "Could not load the roles.");
    }
    if (p.status === "fulfilled") setServerPerms(p.value);
    if (u.status === "fulfilled") setPeople(u.value);
    setLoading(false);
  }, []);

  useEffect(() => {
    const id = setTimeout(() => void load(), 0);
    return () => clearTimeout(id);
  }, [load]);

  const role = roles.find((r) => r.id === selectedId) ?? null;
  const serverText = useMemo(() => new Map(serverPerms.map((p) => [p.key, p.description ?? p.name ?? ""])), [serverPerms]);

  const holders = useCallback(
    (r: Role) => people.filter((u) => distinctRoleNames(u.roles).includes(r.name)),
    [people],
  );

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
  const [confirm, setConfirm] = useState<null | "edit" | "reset">(null);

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
      orgApi.createRole({ name, key, copy_from_role_id: newFrom || undefined });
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
    void action.run(() => orgApi.updateRole(role.id, { name: renameValue.trim() }), {
      success: "Name changed.",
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

  const purpose = (r: Role) => ROLE_PURPOSE[r.key ?? ""] ?? r.description ?? (r.is_system ? "" : "A role made for this business.");

  if (loading) return <LoadingState label="Loading roles..." />;
  if (error && roles.length === 0) return <ErrorState message={error} onRetry={() => void load()} />;

  const copyOptions = [
    { value: "", label: "Start empty", description: "Choose everything yourself" },
    ...roles.map((r) => ({ value: r.id, label: `Copy of ${r.name}`, description: purpose(r) || undefined })),
  ];

  return (
    <div className="d-flex flex-column gap-3">
      <header className="d-flex flex-wrap justify-content-between align-items-start gap-3">
        <div>
          <h1 className="h4 fw-bold mb-1" style={{ color: "var(--text-primary)" }}>Roles and permissions</h1>
          <p className="mb-0" style={{ fontSize: "0.88rem", color: "var(--text-secondary)", maxWidth: 640 }}>
            A role is a set of things a person is allowed to do. Give people a role under Staff. For somebody who needs something different, make a role for them here.
          </p>
        </div>
        {canManageRoles && (
          <Button leftIcon={<FaPlus size={11} />} onClick={() => { setNewError(null); setNewFrom(""); setNewOpen(true); }}>
            New role
          </Button>
        )}
      </header>

      <div className="fv-modebar" role="group" aria-label="View">
        <button type="button" aria-pressed={mode === "role"} onClick={() => setMode("role")}>By role</button>
        <button type="button" aria-pressed={mode === "person"} onClick={() => setMode("person")}>By person</button>
      </div>

      {mode === "person" && (
        <RolesByPerson
          roles={roles}
          people={people}
          serverPerms={serverPerms}
          canManageRoles={canManageRoles}
          onMakeRoleFor={(u, from) => { setNewError(null); setNewFrom(from ?? ""); setNewName(`${u.name.split(" ")[0]}'s role`); setNewOpen(true); }}
        />
      )}

      {mode === "role" && (
      <div className="fv-roles">
        <aside className="fv-roles-list" aria-label="Roles">
          {roles.map((r) => {
            const n = holders(r).length;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => select(r.id)}
                className={`fv-role-card ${r.id === selectedId ? "active" : ""}`}
                aria-current={r.id === selectedId}
              >
                <span className="fv-role-ico"><FaUserShield size={14} /></span>
                <span className="fv-role-main">
                  <span className="fv-role-name">{r.name}</span>
                  <span className="fv-role-sub">{purpose(r) || "No description"}</span>
                  <span className="fv-role-meta">
                    <StatusChip tone={r.is_system ? "neutral" : "info"} dot={false}>{r.is_system ? "Standard" : r.customized ? "Changed" : "Made by you"}</StatusChip>
                    <span>{n} {n === 1 ? "person" : "people"}</span>
                  </span>
                </span>
              </button>
            );
          })}
          {roles.length === 0 && <EmptyState title="No roles yet" />}
        </aside>

        <section className="fv-roles-detail" aria-live="polite">
          {!role ? (
            <EmptyState title="Pick a role" description="Choose a role on the left to see what it can do." />
          ) : (
            <>
              <div className="fv-role-head">
                <div className="min-w-0">
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <h2 className="h5 fw-bold mb-0">{role.name}</h2>
                    <StatusChip tone={role.is_system ? "neutral" : "info"} dot={false}>{role.is_system ? "Standard" : role.customized ? "Changed for your business" : "Made by you"}</StatusChip>
                    <StatusChip tone={role.needs_email === false ? "warning" : "success"} dot={false}>
                      {role.needs_email === false ? "Signs in with a counter PIN" : "Signs in with email"}
                    </StatusChip>
                  </div>
                  <p className="mb-0 mt-1" style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>{purpose(role)}</p>
                </div>
                <div className="d-flex gap-2 flex-wrap">
                  {role.is_system && canManageRoles && !isOwnerRole && (
                    <Button size="sm" leftIcon={<FaPencilAlt size={11} />} onClick={() => setConfirm("edit")}>
                      Edit this role
                    </Button>
                  )}
                  {!role.is_system && canManageRoles && (
                    <Button variant="secondary" size="sm" leftIcon={<FaPencilAlt size={11} />} onClick={() => { setRenameValue(role.name); setRenameOpen(true); }}>
                      Rename
                    </Button>
                  )}
                  {role.customized && canManageRoles && (
                    <Button variant="ghost" size="sm" onClick={() => setConfirm("reset")}>
                      Go back to standard
                    </Button>
                  )}
                  {canManageRoles && (
                    <Button variant="secondary" size="sm" leftIcon={<FaCopy size={11} />} onClick={() => { setNewFrom(role.id); setNewName(""); setNewError(null); setNewOpen(true); }}>
                      Copy as a new role
                    </Button>
                  )}
                </div>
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
                  People <span className="fv-count">{holders(role).length}</span>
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

                  {groups.length === 0 && <EmptyState title="Nothing matches" description="Try a different word." />}

                  {groups.map((g) => {
                    const keys = g.items.map((i) => i.key);
                    const on = keys.filter((k) => working[k]?.on).length;
                    const open = q ? true : (openGroups[g.id] ?? on > 0);
                    return (
                      <div key={g.id} className="fv-perm-group">
                        <button type="button" className="fv-perm-group-head" aria-expanded={open} onClick={() => setOpenGroups((o) => ({ ...o, [g.id]: !open }))}>
                          <span>
                            <span className="fv-perm-group-title">{g.title}</span>
                            {g.blurb && <span className="fv-perm-group-blurb">{g.blurb}</span>}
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
                              const mine = hasPerm(i.key);
                              const locked = !editable || (!mine && !checked);
                              const limit = i.limit;
                              return (
                                <div key={i.key} className={`fv-perm-row ${checked ? "on" : ""}`}>
                                  <label className="fv-switch">
                                    <input type="checkbox" checked={checked} disabled={locked} onChange={(e) => toggle(i.key, e.target.checked)} aria-label={i.label} />
                                    <span className="fv-switch-track" aria-hidden />
                                  </label>
                                  <div className="fv-perm-text">
                                    <div className="fv-perm-label">{i.label}</div>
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
                  {holders(role).length === 0 ? (
                    <EmptyState title="Nobody has this role yet" description="Give it to someone from their page under Staff." action={<Link className="btn btn-sm btn-outline-secondary" href="/staff">Go to Staff</Link>} />
                  ) : (
                    holders(role).map((u) => (
                      <Link key={u.id} href={`/staff/${u.id}`} className="fv-holder">
                        <Avatar name={u.name} size={34} />
                        <span className="min-w-0">
                          <span className="fv-holder-name">{u.name}</span>
                          <span className="fv-holder-sub">{u.email || u.phone || "Counter PIN"}</span>
                        </span>
                        <StatusChip tone={u.status === "active" ? "success" : "neutral"}>{u.status === "active" ? "Active" : String(u.status)}</StatusChip>
                      </Link>
                    ))
                  )}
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

      {dirty && (
        <div className="fv-savebar" role="region" aria-label="Unsaved changes">
          <span><strong>Changes not saved yet.</strong> They only start working after you save.</span>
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
            {(p) => <input {...p} className="pos-input w-100 px-3 py-2" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="For example: Floor supervisor" maxLength={100} autoFocus />}
          </FormField>
          <FormField label="Start from" hint="Copy a role you already have so you only change what is different.">
            {(p) => <Select {...p} value={newFrom} onValueChange={setNewFrom} options={copyOptions} />}
          </FormField>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirm === "edit"}
        title={`Edit ${role?.name ?? "this role"} for your business?`}
        description="Your business gets its own version of this role, with the same name and the same permissions. Everyone in your business who has it keeps it, and nothing changes for them until you change a permission. Other businesses are not affected."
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

      <Modal
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        title="Rename role"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenameOpen(false)}>Cancel</Button>
            <Button onClick={rename} loading={action.busy} disabled={renameValue.trim().length < 2}>Save name</Button>
          </>
        }
      >
        <FormField label="Role name">
          {(p) => <input {...p} className="pos-input w-100 px-3 py-2" value={renameValue} onChange={(e) => setRenameValue(e.target.value)} maxLength={100} />}
        </FormField>
      </Modal>
    </div>
  );
}
