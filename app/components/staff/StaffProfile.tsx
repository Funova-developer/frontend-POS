"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FaArrowLeft, FaCalendarAlt, FaClock, FaDesktop, FaEnvelope, FaHistory, FaKey, FaPhone, FaShieldAlt, FaUser, FaUserShield } from "react-icons/fa";
import { useRouter } from "next/navigation";
import { useAuth } from "../../context/AuthContext";
import { orgApi } from "../../lib/api/orgApi";
import { distinctRoleNames, IdentityUser, Outlet, Property, Role } from "../../lib/api/types";
import { usersApi } from "../../lib/api/usersApi";
import { ApiError } from "../../lib/apiClient";
import { useTabParam } from "../../lib/useTabParam";
import Avatar from "../ui/Avatar";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";
import { fullDate, timeAgo } from "../profile/shared";
import AccessTab from "./AccessTab";
import ActivityTab from "./ActivityTab";
import OverviewTab from "./OverviewTab";
import SecurityTab from "./SecurityTab";
import SessionsTab from "./SessionsTab";
import type { StaffCtx } from "./shared";

const TABS = ["overview", "access", "security", "sessions", "activity"] as const;
const TAB_LABEL: Record<(typeof TABS)[number], string> = {
  overview: "Overview",
  access: "Access",
  security: "Sign-in & security",
  sessions: "Sessions",
  activity: "Activity",
};
const TAB_ICON: Record<(typeof TABS)[number], React.ReactNode> = {
  overview: <FaUser size={13} />,
  access: <FaUserShield size={13} />,
  security: <FaKey size={13} />,
  sessions: <FaDesktop size={13} />,
  activity: <FaHistory size={13} />,
};
const STATUS_TONE: Record<string, "success" | "warning" | "danger" | "neutral"> = { active: "success", disabled: "warning", locked: "danger", archived: "neutral" };
const STATUS_LABEL: Record<string, string> = { active: "Active", disabled: "Disabled", locked: "Locked", archived: "Archived" };

/** One person of the team on a page of their own: who they are, what they can do, how they sign in, where they are signed in, what happened. */
export default function StaffProfile({ id, inModal = false }: { id: string; inModal?: boolean }) {
  const { hasPerm, user: me } = useAuth();
  const router = useRouter();
  const [urlTab, setUrlTab] = useTabParam(TABS);
  const [modalTab, setModalTab] = useState<(typeof TABS)[number]>("overview");
  const tab = inModal ? modalTab : urlTab;
  const setTab = inModal ? setModalTab : setUrlTab;
  const [user, setUser] = useState<IdentityUser | null>(null);
  const [problem, setProblem] = useState<"missing" | string | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [version, setVersion] = useState(0);

  const reload = useCallback(async () => {
    try {
      setUser(await usersApi.getUser(id));
      setProblem(null);
      setVersion((v) => v + 1);
    } catch (err) {
      setProblem(err instanceof ApiError && err.status === 404 ? "missing" : err instanceof Error ? err.message : "Could not load this person.");
    }
  }, [id]);

  useEffect(() => {
    const t = setTimeout(() => void reload(), 0);
    return () => clearTimeout(t);
  }, [reload]);

  useEffect(() => {
    void Promise.allSettled([orgApi.listRoles(), orgApi.listOutlets(), orgApi.listProperties()]).then(([r, o, p]) => {
      if (r.status === "fulfilled") setRoles(r.value);
      if (o.status === "fulfilled") setOutlets(o.value);
      if (p.status === "fulfilled") setProperties(p.value);
    });
  }, []);

  const back = inModal ? null : (
    <Link href="/staff" className="d-inline-flex align-items-center gap-2 text-decoration-none mb-2" style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
      <FaArrowLeft size={11} /> All staff
    </Link>
  );

  if (problem) {
    return (
      <div className="d-flex flex-column gap-2">
        {back}
        <div className="pos-surface p-5 text-center">
          <div className="fw-semibold mb-1">{problem === "missing" ? "We could not find this person" : "This person could not be loaded"}</div>
          <p className="mb-3" style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
            {problem === "missing" ? "They may have been removed, or you may not have access to see them." : problem}
          </p>
          <div className="d-flex gap-2 justify-content-center">
            <Button variant="secondary" onClick={() => router.push("/staff")}>Back to staff</Button>
            {problem !== "missing" && <Button onClick={() => void reload()}>Try again</Button>}
          </div>
        </div>
      </div>
    );
  }
  if (!user) {
    return (
      <div className="d-flex flex-column gap-2">
        {back}
        <div className="pos-surface p-5 text-center" style={{ color: "var(--text-secondary)" }}>Loading...</div>
      </div>
    );
  }

  const isSelf = Boolean(me?.id && me.id === user.id);
  const sameOrMore = !isSelf && user.can_manage === false;
  const canEdit = hasPerm("user.manage") && !isSelf && !sameOrMore;
  const ctx: StaffCtx = { user, canEdit, isSelf, roles, outlets, properties, reload };
  const roleNames = distinctRoleNames(user.roles?.length ? user.roles : user.assignments?.filter((a) => a.status !== "ended"));

  return (
    <div className="d-flex flex-column gap-3">
      <div>
        {back}
        <div className="pos-surface p-4">
          <div className="d-flex flex-column flex-lg-row align-items-start align-items-lg-center justify-content-between gap-4">
            <div className="d-flex align-items-start sm:align-items-center gap-3 min-w-0">
              <Avatar name={user.name} size={56} />
              <div className="min-w-0">
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <h1 className="h4 fw-bold mb-0">{user.name}</h1>
                  <StatusChip tone={STATUS_TONE[user.status] ?? "neutral"}>{STATUS_LABEL[user.status] ?? user.status}</StatusChip>
                  {isSelf && <StatusChip tone="info" dot={false}>You</StatusChip>}
                  {inModal && (
                    <Link href={`/staff/${user.id}`} className="ms-auto small text-decoration-none fw-semibold" style={{ color: "var(--accent)" }}>
                      Open full page →
                    </Link>
                  )}
                </div>
                <div className="d-flex flex-wrap gap-1 mt-2">
                  {roleNames.length === 0 ? (
                    <StatusChip tone="neutral" dot={false}>No role</StatusChip>
                  ) : (
                    roleNames.map((n) => <StatusChip key={n} tone="neutral" dot={false}>{n}</StatusChip>)
                  )}
                </div>
                <div className="d-flex flex-wrap align-items-center gap-x-4 gap-y-1 mt-2" style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                  <span className="d-inline-flex align-items-center gap-1">
                    {user.email ? <FaEnvelope size={11} /> : user.phone ? <FaPhone size={11} /> : <FaKey size={11} />}
                    <span>{user.email || user.phone || "Counter PIN only"}</span>
                  </span>
                  <span className="d-inline-flex align-items-center gap-1">
                    <FaClock size={11} />
                    <span>Last sign-in: {user.last_login_at ? timeAgo(user.last_login_at) : "Never"}</span>
                  </span>
                  {user.created_at && (
                    <span className="d-inline-flex align-items-center gap-1">
                      <FaCalendarAlt size={11} />
                      <span>Added {fullDate(user.created_at)}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="d-flex flex-wrap gap-2 flex-shrink-0">
              <div className="pos-surface-muted px-3 py-2 rounded-3" style={{ minWidth: 118 }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-secondary)" }} className="text-uppercase fw-semibold">
                  Sign-in
                </div>
                <div className="fw-semibold" style={{ fontSize: "0.84rem" }}>
                  {user.auth_method === "pin" ? "Counter PIN" : "Email & Password"}
                </div>
              </div>
              <div className="pos-surface-muted px-3 py-2 rounded-3" style={{ minWidth: 118 }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-secondary)" }} className="text-uppercase fw-semibold d-flex align-items-center gap-1">
                  <FaShieldAlt size={10} /> Two-step
                </div>
                <div className="fw-semibold" style={{ fontSize: "0.84rem", color: user.mfa?.enabled || user.mfa_enabled ? "var(--accent)" : "var(--text-primary)" }}>
                  {user.mfa?.enabled || user.mfa_enabled ? "Enabled" : "Off"}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {sameOrMore && (
        <div className="pos-surface-muted p-3" role="note" style={{ fontSize: "0.86rem" }}>
          <div className="fw-semibold">{user.name} has the same or more access than you</div>
          <div style={{ color: "var(--text-secondary)" }}>
            You can look at this page, but you cannot change their details, access or sign-in. Only someone with more access can.
          </div>
        </div>
      )}
      {isSelf && (
        <div className="pos-surface-muted p-3 d-flex flex-wrap align-items-center justify-content-between gap-2" role="note" style={{ fontSize: "0.86rem" }}>
          <div>
            <div className="fw-semibold">This is your own account</div>
            <div style={{ color: "var(--text-secondary)" }}>Your name, password, PIN and two-step sign-in are changed in My profile, so you cannot lock yourself out from here.</div>
          </div>
          <Button size="sm" onClick={() => router.push("/profile")}>Open My profile</Button>
        </div>
      )}

      <div role="tablist" aria-label="Staff profile sections" className="fv-tabs overflow-auto">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" id={`staff-p-${t}`} aria-selected={tab === t} aria-controls={`staff-pp-${t}`} className="fv-tab text-nowrap" onClick={() => setTab(t)}>
            {TAB_ICON[t]}
            <span>{TAB_LABEL[t]}</span>
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`staff-pp-${tab}`} aria-labelledby={`staff-p-${tab}`}>
        {tab === "overview" && <OverviewTab ctx={ctx} />}
        {tab === "access" && <AccessTab ctx={ctx} version={version} />}
        {tab === "security" && <SecurityTab ctx={ctx} />}
        {tab === "sessions" && <SessionsTab ctx={ctx} version={version} />}
        {tab === "activity" && <ActivityTab ctx={ctx} version={version} />}
      </div>
    </div>
  );
}
