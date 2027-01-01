"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FaChevronDown, FaChevronLeft, FaChevronRight, FaLock, FaSearch, FaUndo, FaUserEdit } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { orgApi } from "../lib/api/orgApi";
import { usersApi } from "../lib/api/usersApi";
import { distinctRoleNames } from "../lib/api/types";
import type { IdentityUser, Outlet, PersonAccess, Role } from "../lib/api/types";
import PermGlance, { GroupIcon } from "./PermGlance";
import "../roles.css";
import { KNOWN_PERMISSION_KEYS, PERMISSION_GROUPS, permissionLabel } from "../lib/permissionText";
import { useAction } from "../lib/useAction";
import Avatar from "./ui/Avatar";
import Button from "./ui/Button";
import ConfirmDialog from "./ui/ConfirmDialog";
import Select from "./ui/Select";
import StatusChip from "./ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

type Draft = Record<string, { on: boolean; limit: string }>;
const PAGE = 20;

const unwrap = <T,>(res: unknown): T[] => {
  if (Array.isArray(res)) return res as T[];
  const r = res as { data?: T[]; items?: T[] };
  return r?.data ?? r?.items ?? [];
};

function draftOf(v: PersonAccess): Draft {
  const d: Draft = {};
  for (const p of v.effective) d[p.key] = { on: true, limit: p.limit === null ? "" : String(Number(p.limit)) };
  return d;
}

const toLimit = (s: string) => {
  const n = Number(s.trim());
  return s.trim() === "" || !Number.isFinite(n) ? null : n;
};

/**
 * "By person": find somebody (search, branch, role), then switch single things on or off for this person only.
 * Roles stay the base; whatever differs is kept just for them, and "Back to their roles" removes it.
 */
export default function RolesByPerson({
  roles,
  serverPerms,
  canManageRoles,
  onMakeRoleFor,
}: {
  roles: Role[];
  serverPerms: { key: string; description?: string; name?: string }[];
  canManageRoles: boolean;
  onMakeRoleFor: (person: IdentityUser, fromRoleId: string | null) => void;
}) {
  const { hasPerm } = useAuth();
  const action = useAction();

  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [roleId, setRoleId] = useState("");
  const [outletId, setOutletId] = useState("");
  const [page, setPage] = useState(1);
  const [outlets, setOutlets] = useState<Outlet[]>([]);

  const [rows, setRows] = useState<IdentityUser[]>([]);
  const [meta, setMeta] = useState({ total: 0, pages: 1 });
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [pickedId, setPickedId] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [view, setView] = useState<PersonAccess | null>(null);
  const [viewError, setViewError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [findPerm, setFindPerm] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const seq = useRef(0);
  const detailRef = useRef<HTMLElement | null>(null);

  // Branches for the filter.
  useEffect(() => {
    let live = true;
    orgApi.listOutlets().then((o) => { if (live) setOutlets(o); }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  // Typing waits a moment before asking the server.
  useEffect(() => {
    const id = setTimeout(() => { setSearch(q.trim()); setPage(1); }, 300);
    return () => clearTimeout(id);
  }, [q]);

  const loadList = useCallback(async () => {
    const mine = ++seq.current;
    setListError(null);
    try {
      const res = await usersApi.listUsers({
        page,
        limit: PAGE,
        search: search || undefined,
        role_id: roleId || undefined,
        outlet_id: outletId || undefined,
        sort: "name",
        order: "asc",
      });
      if (mine !== seq.current) return;
      const data = unwrap<IdentityUser>(res);
      const m = (res as { meta?: { total?: number; pages?: number } }).meta;
      setRows(data);
      setMeta({ total: m?.total ?? data.length, pages: m?.pages ?? 1 });
      setPickedId((cur) => cur ?? data[0]?.id ?? null);
    } catch (e) {
      if (mine === seq.current) setListError(e instanceof Error ? e.message : "Could not load people.");
    } finally {
      if (mine === seq.current) setListLoading(false);
    }
  }, [page, search, roleId, outletId]);

  useEffect(() => {
    const id = setTimeout(() => void loadList(), 0);
    return () => clearTimeout(id);
  }, [loadList]);

  const loadView = useCallback(async (id: string) => {
    setViewError(null);
    try {
      const v = await usersApi.getAccess(id);
      setView(v);
      setDraft(null);
    } catch (e) {
      setViewError(e instanceof Error ? e.message : "Could not load this person.");
    }
  }, []);

  useEffect(() => {
    if (!pickedId) return;
    const id = setTimeout(() => void loadView(pickedId), 0);
    return () => clearTimeout(id);
  }, [pickedId, loadView]);

  const serverText = useMemo(() => new Map(serverPerms.map((p) => [p.key, p.description ?? p.name ?? ""])), [serverPerms]);
  const base = useMemo(() => new Map((view?.base ?? []).map((b) => [b.key, b])), [view]);
  const saved = useMemo(() => (view ? draftOf(view) : {}), [view]);
  const working = draft ?? saved;
  const listed = view && view.person.id === pickedId ? view : null;

  const diff = useMemo(() => {
    let added = 0, removed = 0, limits = 0;
    const keys = new Set([...Object.keys(working), ...base.keys()]);
    for (const k of keys) {
      const on = Boolean(working[k]?.on);
      const b = base.get(k);
      if (on && !b) added++;
      else if (!on && b) removed++;
      else if (on && b && (toLimit(working[k].limit) ?? null) !== (b.limit ?? null)) limits++;
    }
    return { added, removed, limits };
  }, [working, base]);

  const dirty = useMemo(() => {
    if (!draft) return false;
    const ks = new Set([...Object.keys(draft), ...Object.keys(saved)]);
    for (const k of ks) {
      const a = Boolean(draft[k]?.on), b = Boolean(saved[k]?.on);
      if (a !== b) return true;
      if (a && (toLimit(draft[k].limit) ?? null) !== (toLimit(saved[k].limit) ?? null)) return true;
    }
    return false;
  }, [draft, saved]);

  const editable = Boolean(listed?.can_change);
  const person = rows.find((u) => u.id === pickedId) ?? null;
  const personName = listed?.person.name ?? person?.name ?? "";
  const first = personName.split(" ")[0] || "this person";

  const groups = useMemo(() => {
    const s = findPerm.trim().toLowerCase();
    const extraKeys = [...new Set([...Object.keys(working), ...base.keys()])].filter((k) => !KNOWN_PERMISSION_KEYS.has(k) && !k.startsWith("platform."));
    const known = PERMISSION_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !s || `${i.label} ${i.help}`.toLowerCase().includes(s)) }));
    const extra = extraKeys.length
      ? [{ id: "other", title: "Other", blurb: "", items: extraKeys.map((k) => ({ key: k, label: permissionLabel(k, serverText.get(k)), help: "", limit: undefined })).filter((i) => !s || i.label.toLowerCase().includes(s)) }]
      : [];
    return [...known, ...extra].filter((g) => g.items.length > 0);
  }, [findPerm, working, base, serverText]);

  const totalItems = PERMISSION_GROUPS.reduce((n, g) => n + g.items.length, 0);
  const onCount = Object.values(working).filter((v) => v.on).length;

  const pick = (id: string) => {
    if (id === pickedId) return;
    if (dirty) setPendingId(id);
    else { setView(null); setPickedId(id); }
    // On a phone the person's page is below the list: bring it into view.
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 900px)").matches) {
      setTimeout(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
  };

  const toggle = (key: string, on: boolean) =>
    setDraft((d) => ({ ...(d ?? saved), [key]: { on, limit: (d ?? saved)[key]?.limit ?? (base.get(key)?.limit != null ? String(Number(base.get(key)!.limit)) : "") } }));
  const setLimit = (key: string, limit: string) =>
    setDraft((d) => ({ ...(d ?? saved), [key]: { on: true, limit } }));

  const save = () => {
    if (!pickedId || !draft) return;
    const list = Object.entries(draft).filter(([, v]) => v.on).map(([key, v]) => ({ key, limit: toLimit(v.limit) }));
    void action.run(() => usersApi.setAccess(pickedId, list), {
      success: `Saved. ${first}'s access is updated.`,
      onSuccess: () => void 0,
    }).then((v) => { if (v) { setView(v); setDraft(null); } });
  };

  const back = () => {
    if (!pickedId) return;
    setResetOpen(false);
    void action.run(() => usersApi.resetAccess(pickedId), { success: `${first} now has exactly what their roles give.` })
      .then((v) => { if (v) { setView(v); setDraft(null); } });
  };

  const roleOptions = [{ value: "", label: "All roles" }, ...roles.map((r) => ({ value: r.id, label: r.name }))];
  const outletOptions = [{ value: "", label: "All branches" }, ...outlets.map((o) => ({ value: o.id, label: o.name }))];
  const filtering = Boolean(search || roleId || outletId);
  const from = meta.total === 0 ? 0 : (page - 1) * PAGE + 1;
  const to = Math.min(meta.total, page * PAGE);

  return (
    <div className="fv-roles fv-people">
      <aside className="fv-people-list" aria-label="People">
        <div className="fv-people-filters">
          <label className="fv-search">
            <FaSearch size={12} aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, email or phone" aria-label="Search people" />
          </label>
          <div className="fv-people-selects">
            <Select value={roleId} onValueChange={(v) => { setRoleId(v); setPage(1); }} options={roleOptions} size="sm" placeholder="All roles" />
            <Select value={outletId} onValueChange={(v) => { setOutletId(v); setPage(1); }} options={outletOptions} size="sm" placeholder="All branches" />
          </div>
          <div className="fv-people-count">
            <span>{listLoading ? "Loading..." : meta.total === 0 ? "No people" : `${from}-${to} of ${meta.total} ${meta.total === 1 ? "person" : "people"}`}</span>
            {filtering && <button type="button" onClick={() => { setQ(""); setSearch(""); setRoleId(""); setOutletId(""); setPage(1); }}>Clear filters</button>}
          </div>
        </div>

        <div className="fv-people-rows">
          {listLoading && rows.length === 0 && <LoadingState label="Loading people..." />}
          {listError && <ErrorState message={listError} onRetry={() => void loadList()} />}
          {!listLoading && !listError && rows.length === 0 && (
            <EmptyState title="Nobody found" description={filtering ? "Try a different name, or clear the filters." : "No people yet."} />
          )}
          {rows.map((u) => (
            <button key={u.id} type="button" onClick={() => pick(u.id)} className={`fv-role-card ${pickedId === u.id ? "active" : ""}`} aria-current={pickedId === u.id}>
              <Avatar name={u.name} size={38} />
              <span className="fv-role-main">
                <span className="fv-role-name">{u.name}</span>
                <span className="fv-role-sub">{distinctRoleNames(u.roles).join(", ") || "No role yet"}</span>
              </span>
              {u.status !== "active" && <span className="fv-people-flag">{String(u.status)}</span>}
            </button>
          ))}
        </div>

        {meta.pages > 1 && (
          <nav className="fv-pager" aria-label="Pages">
            <button type="button" disabled={page <= 1 || listLoading} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><FaChevronLeft size={11} /></button>
            <span>Page {page} of {meta.pages}</span>
            <button type="button" disabled={page >= meta.pages || listLoading} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><FaChevronRight size={11} /></button>
          </nav>
        )}
      </aside>

      <section className="fv-roles-detail" aria-live="polite" ref={detailRef}>
        {!pickedId ? (
          <EmptyState title="Pick a person" description="Choose somebody on the left to see and change what they can do." />
        ) : viewError ? (
          <ErrorState message={viewError} onRetry={() => void loadView(pickedId)} />
        ) : !listed ? (
          <LoadingState label="Loading..." />
        ) : (
          <>
            <div className="fv-role-head">
              <div className="d-flex align-items-center gap-3 min-w-0">
                <Avatar name={listed.person.name} size={48} />
                <div className="min-w-0">
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <h2 className="h5 fw-bold mb-0">{listed.person.name}</h2>
                    {person && <StatusChip tone={person.status === "active" ? "success" : "neutral"}>{person.status === "active" ? "Active" : String(person.status)}</StatusChip>}
                    {listed.has_exceptions && <StatusChip tone="info" dot={false}>Changed for {first}</StatusChip>}
                  </div>
                  <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>{person?.email || person?.phone || "Counter PIN"}</div>
                </div>
              </div>
              <div className="d-flex gap-2 flex-wrap">
                <Link className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-2" href={`/staff/${listed.person.id}?tab=access`}>
                  <FaUserEdit size={11} /> Change their role
                </Link>
                {listed.has_exceptions && editable && (
                  <Button variant="secondary" size="sm" leftIcon={<FaUndo size={11} />} onClick={() => setResetOpen(true)} disabled={action.busy}>
                    Back to their roles
                  </Button>
                )}
              </div>
            </div>

            <div>
              <div className="fv-perm-help mb-2">Their roles</div>
              <div className="d-flex flex-wrap gap-2">
                {listed.roles.length === 0 && <span style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>No role yet. Anything you switch on below is all they can do.</span>}
                {listed.roles.map((r) => <StatusChip key={r.id} tone="neutral" dot={false}>{r.name}</StatusChip>)}
                {canManageRoles && editable && person && listed.roles.length > 0 && (
                  <button type="button" className="fv-link-btn" onClick={() => onMakeRoleFor(person, listed.roles[0].id)}>Make a role just for them instead</button>
                )}
              </div>
            </div>

            {!editable && (
              <div className="fv-note fv-note-warn">
                <FaLock size={12} />
                <span>You can see what {first} can do, but you cannot change it. Only a person above them, who holds that access themselves, can.</span>
              </div>
            )}
            {editable && (
              <div className="fv-note">
                <FaUndo size={12} />
                <span>Their roles are the starting point. Switch anything on or off just for <strong>{first}</strong>. Other people with the same roles stay as they are.</span>
              </div>
            )}

            <div className="fv-perm-top">
              <div className="fv-perm-count">
                <strong>{onCount}</strong> of {totalItems} things allowed
                <div className="fv-meter" aria-hidden><span style={{ width: `${Math.min(100, (onCount / totalItems) * 100)}%` }} /></div>
              </div>
              <label className="fv-search">
                <FaSearch size={12} aria-hidden />
                <input value={findPerm} onChange={(e) => setFindPerm(e.target.value)} placeholder="Search, for example “refund”" aria-label="Search what they can do" />
              </label>
            </div>

            <div className="fv-diffrow" aria-label="Changes for this person">
              <span className={`fv-diff add ${diff.added ? "" : "zero"}`}><strong>{diff.added}</strong> added</span>
              <span className={`fv-diff rem ${diff.removed ? "" : "zero"}`}><strong>{diff.removed}</strong> taken away</span>
              <span className={`fv-diff lim ${diff.limits ? "" : "zero"}`}><strong>{diff.limits}</strong> {diff.limits === 1 ? "limit" : "limits"} changed</span>
              <span className="fv-diff-hint">compared with what their roles give</span>
            </div>

            {!findPerm && (
              <PermGlance
                groups={PERMISSION_GROUPS}
                isOn={(k) => Boolean(working[k]?.on)}
                onPick={(id) => {
                  setOpen((o) => ({ ...o, [id]: true }));
                  setTimeout(() => document.getElementById(`rl-g-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
                }}
              />
            )}

            {groups.length === 0 && <EmptyState title="Nothing matches" description="Try a different word." />}
            {groups.map((g) => {
              const keys = g.items.map((i) => i.key);
              const on = keys.filter((k) => working[k]?.on).length;
              const isOpen = findPerm ? true : (open[g.id] ?? on > 0);
              return (
                <div key={g.id} id={`rl-g-${g.id}`} className="fv-perm-group">
                  <button type="button" className="fv-perm-group-head" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [g.id]: !isOpen }))}>
                    <span className="rl-ghead">
                      <GroupIcon id={g.id} />
                      <span>
                        <span className="fv-perm-group-title">{g.title}</span>
                        {g.blurb && <span className="fv-perm-group-blurb">{g.blurb}</span>}
                      </span>
                    </span>
                    <span className="fv-perm-group-right">
                      <span className={`fv-pill-count ${on === 0 ? "none" : on === keys.length ? "all" : ""}`}>{on === 0 ? "None" : on === keys.length ? "All" : `${on} of ${keys.length}`}</span>
                      <FaChevronDown size={11} className={isOpen ? "rot" : ""} aria-hidden />
                    </span>
                  </button>
                  {isOpen && (
                    <div className="fv-perm-body">
                      {g.items.map((i) => {
                        const checked = Boolean(working[i.key]?.on);
                        const b = base.get(i.key);
                        const mineKey = hasPerm(i.key);
                        const locked = !editable || (!mineKey && !checked) || action.busy;
                        const state = checked && !b ? "added" : !checked && b ? "removed" : checked && b && (toLimit(working[i.key].limit) ?? null) !== (b.limit ?? null) ? "limit" : "";
                        return (
                          <div key={i.key} className={`fv-perm-row ${checked ? "on" : ""} ${state ? `chg-${state}` : ""}`}>
                            <label className="fv-switch">
                              <input type="checkbox" checked={checked} disabled={locked} onChange={(e) => toggle(i.key, e.target.checked)} aria-label={i.label} />
                              <span className="fv-switch-track" aria-hidden />
                            </label>
                            <div className="fv-perm-text">
                              <div className="fv-perm-label">
                                {i.label}
                                {state === "added" && <span className="fv-tag add">Added for {first}</span>}
                                {state === "removed" && <span className="fv-tag rem">Taken away</span>}
                                {state === "limit" && <span className="fv-tag lim">Limit changed</span>}
                              </div>
                              {i.help && <div className="fv-perm-help">{i.help}</div>}
                              {b && <div className="fv-perm-from">From {[...new Set(b.from)].join(", ")}</div>}
                              {editable && !mineKey && !checked && <div className="fv-perm-help fv-perm-warn"><FaLock size={9} /> You do not have this yourself, so you cannot give it.</div>}
                              {i.limit && checked && (
                                <div className="fv-perm-limit">
                                  <span>{i.limit.label}</span>
                                  <input inputMode="decimal" value={working[i.key]?.limit ?? ""} onChange={(e) => setLimit(i.key, e.target.value)} disabled={!editable} placeholder="No limit" aria-label={i.limit.label} />
                                  <span>{i.limit.unit}</span>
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
          </>
        )}
      </section>

      {dirty && (
        <div className="fv-savebar fv-savebar-wide" role="region" aria-label="Unsaved changes">
          <span>
            <strong>{first}: {diff.added} added, {diff.removed} taken away{diff.limits ? `, ${diff.limits} ${diff.limits === 1 ? "limit" : "limits"} changed` : ""}.</strong> Not saved yet.
          </span>
          <span className="d-flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDraft(null)} disabled={action.busy}>Discard</Button>
            <Button size="sm" onClick={save} loading={action.busy}>Save for {first}</Button>
          </span>
        </div>
      )}

      <ConfirmDialog
        open={resetOpen}
        title={`Back to what ${first}'s roles give?`}
        description={`Everything changed just for ${first} is removed: ${listed?.summary.added ?? 0} added, ${listed?.summary.removed ?? 0} taken away. They will have exactly what their roles give.`}
        confirmLabel="Yes, go back"
        submitting={action.busy}
        onCancel={() => setResetOpen(false)}
        onConfirm={back}
      />
      <ConfirmDialog
        open={Boolean(pendingId)}
        title="Leave without saving?"
        description={`You changed ${first}'s access but did not save. If you open someone else, those changes are lost.`}
        confirmLabel="Discard and open"
        danger
        onCancel={() => setPendingId(null)}
        onConfirm={() => { setDraft(null); setView(null); setPickedId(pendingId); setPendingId(null); }}
      />
    </div>
  );
}
