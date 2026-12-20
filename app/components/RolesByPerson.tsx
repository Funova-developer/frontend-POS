"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FaCheck, FaChevronDown, FaCopy, FaSearch, FaUserEdit } from "react-icons/fa";
import { distinctRoleNames } from "../lib/api/types";
import type { IdentityUser, Permission, Role } from "../lib/api/types";
import { KNOWN_PERMISSION_KEYS, PERMISSION_GROUPS, permissionLabel } from "../lib/permissionText";
import Avatar from "./ui/Avatar";
import Button from "./ui/Button";
import StatusChip from "./ui/StatusChip";
import { EmptyState } from "./ui/StateBoxes";

const keyOf = (p: string | { key: string }) => (typeof p === "string" ? p : p.key);
const limitOf = (p: string | { key: string; limit?: number | null }) => (typeof p === "string" ? null : (p.limit ?? null));

/**
 * "By person": look somebody up and see, in plain words, everything they can do today and which role gives it.
 * Access is always given through roles, so changing a person means changing their role (or making a role just for them).
 */
export default function RolesByPerson({
  roles,
  people,
  serverPerms,
  canManageRoles,
  onMakeRoleFor,
}: {
  roles: Role[];
  people: IdentityUser[];
  serverPerms: Permission[];
  canManageRoles: boolean;
  onMakeRoleFor: (person: IdentityUser, fromRoleId: string | null) => void;
}) {
  const [q, setQ] = useState("");
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return people.filter((u) => !s || `${u.name} ${u.email ?? ""} ${u.phone ?? ""} ${distinctRoleNames(u.roles).join(" ")}`.toLowerCase().includes(s));
  }, [people, q]);

  const person = people.find((u) => u.id === pickedId) ?? list[0] ?? null;
  const serverText = useMemo(() => new Map(serverPerms.map((p) => [p.key, p.description ?? p.name ?? ""])), [serverPerms]);

  const mine = useMemo(() => {
    if (!person) return { roles: [] as Role[], can: new Map<string, { limit: number | null; from: string[] }> };
    const names = distinctRoleNames(person.roles?.length ? person.roles : person.assignments?.filter((a) => a.status !== "ended"));
    const have = roles.filter((r) => names.includes(r.name));
    const can = new Map<string, { limit: number | null; from: string[] }>();
    for (const r of have) {
      for (const p of r.permissions ?? []) {
        const k = keyOf(p);
        const cur = can.get(k);
        const lim = limitOf(p);
        // The more generous role wins: no limit beats a limit, a higher limit beats a lower one.
        const best = !cur ? lim : cur.limit === null || lim === null ? null : Math.max(cur.limit, lim);
        can.set(k, { limit: best, from: [...(cur?.from ?? []), r.name] });
      }
    }
    return { roles: have, can };
  }, [person, roles]);

  const groups = useMemo(() => {
    const known = PERMISSION_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => mine.can.has(i.key)), total: g.items.length }));
    const extraKeys = [...mine.can.keys()].filter((k) => !KNOWN_PERMISSION_KEYS.has(k) && !k.startsWith("platform."));
    const extra = extraKeys.length
      ? [{ id: "other", title: "Other", blurb: "", total: extraKeys.length, items: extraKeys.map((k) => ({ key: k, label: permissionLabel(k, serverText.get(k)), help: "" })) }]
      : [];
    return [...known, ...extra].filter((g) => g.items.length > 0);
  }, [mine, serverText]);

  const total = PERMISSION_GROUPS.reduce((n, g) => n + g.items.length, 0);
  const firstRole = mine.roles[0]?.id ?? null;
  const limitFor = (key: string) => PERMISSION_GROUPS.flatMap((g) => g.items).find((i) => i.key === key)?.limit;

  return (
    <div className="fv-roles">
      <aside className="fv-roles-list" aria-label="People">
        <label className="fv-search" style={{ position: "sticky", top: 0, zIndex: 1 }}>
          <FaSearch size={12} aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, email or role" aria-label="Search people" />
        </label>
        {list.map((u) => (
          <button key={u.id} type="button" onClick={() => setPickedId(u.id)} className={`fv-role-card ${person?.id === u.id ? "active" : ""}`}>
            <Avatar name={u.name} size={36} />
            <span className="fv-role-main">
              <span className="fv-role-name">{u.name}</span>
              <span className="fv-role-sub">{distinctRoleNames(u.roles).join(", ") || "No role yet"}</span>
            </span>
          </button>
        ))}
        {list.length === 0 && <EmptyState title="Nobody found" description="Try a different name." />}
      </aside>

      <section className="fv-roles-detail" aria-live="polite">
        {!person ? (
          <EmptyState title="Pick a person" description="Choose somebody on the left to see what they can do." />
        ) : (
          <>
            <div className="fv-role-head">
              <div className="d-flex align-items-center gap-3 min-w-0">
                <Avatar name={person.name} size={48} />
                <div className="min-w-0">
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <h2 className="h5 fw-bold mb-0">{person.name}</h2>
                    <StatusChip tone={person.status === "active" ? "success" : "neutral"}>{person.status === "active" ? "Active" : String(person.status)}</StatusChip>
                  </div>
                  <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>{person.email || person.phone || "Counter PIN"}</div>
                </div>
              </div>
              <div className="d-flex gap-2 flex-wrap">
                <Link className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-2" href={`/staff/${person.id}?tab=access`}>
                  <FaUserEdit size={11} /> Change their role
                </Link>
                {canManageRoles && (
                  <Button variant="secondary" size="sm" leftIcon={<FaCopy size={11} />} onClick={() => onMakeRoleFor(person, firstRole)}>
                    Make a role just for them
                  </Button>
                )}
              </div>
            </div>

            <div>
              <div className="fv-perm-help mb-2">Their roles</div>
              <div className="d-flex flex-wrap gap-2">
                {mine.roles.length === 0 && <span style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>No role yet, so they cannot do anything. Give them one on their Staff page.</span>}
                {mine.roles.map((r) => (
                  <StatusChip key={r.id} tone={r.is_system ? "neutral" : "info"} dot={false}>{r.name}</StatusChip>
                ))}
              </div>
            </div>

            <div className="fv-note">
              <FaCheck size={12} />
              <span>
                Access always comes from roles. To give <strong>{person.name.split(" ")[0]}</strong> more or less, change their role, or make a role just for them and give them that one.
              </span>
            </div>

            <div className="fv-perm-top">
              <div className="fv-perm-count">
                <strong>{mine.can.size}</strong> of {total} things allowed
                <div className="fv-meter" aria-hidden><span style={{ width: `${Math.min(100, (mine.can.size / total) * 100)}%` }} /></div>
              </div>
            </div>

            {groups.length === 0 && <EmptyState title="Nothing allowed yet" description="Give this person a role to let them work." />}
            {groups.map((g) => {
              const isOpen = open[g.id] ?? true;
              return (
                <div key={g.id} className="fv-perm-group">
                  <button type="button" className="fv-perm-group-head" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [g.id]: !isOpen }))}>
                    <span>
                      <span className="fv-perm-group-title">{g.title}</span>
                      {g.blurb && <span className="fv-perm-group-blurb">{g.blurb}</span>}
                    </span>
                    <span className="fv-perm-group-right">
                      <span className="fv-pill-count">{g.items.length} of {g.total}</span>
                      <FaChevronDown size={11} className={isOpen ? "rot" : ""} aria-hidden />
                    </span>
                  </button>
                  {isOpen && (
                    <div className="fv-perm-body">
                      {g.items.map((i) => {
                        const got = mine.can.get(i.key)!;
                        const lim = limitFor(i.key);
                        return (
                          <div key={i.key} className="fv-perm-row on">
                            <span className="fv-tick" aria-hidden><FaCheck size={10} /></span>
                            <div className="fv-perm-text">
                              <div className="fv-perm-label">
                                {i.label}
                                {lim && got.limit !== null && <span className="fv-perm-limit-text"> · up to {got.limit}{lim.unit}</span>}
                              </div>
                              {i.help && <div className="fv-perm-help">{i.help}</div>}
                              <div className="fv-perm-from">From {[...new Set(got.from)].join(", ")}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}
      </section>
    </div>
  );
}
