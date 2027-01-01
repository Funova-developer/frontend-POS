"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  FaArrowLeft, FaCalendarAlt, FaCalendarCheck, FaClock, FaEnvelope, FaExclamationTriangle, FaHistory, FaKey,
  FaMapMarkerAlt, FaPhoneAlt, FaShieldAlt, FaUserShield, FaDesktop, FaUser,
} from "react-icons/fa";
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
import AttendanceTab from "./AttendanceTab";
import ActivityTab from "./ActivityTab";
import OverviewTab from "./OverviewTab";
import SecurityTab from "./SecurityTab";
import SessionsTab from "./SessionsTab";
import type { StaffCtx } from "./shared";
import { placeLabel, riskOf, signInLabel } from "../../lib/staffText";
import { protectionScore } from "../../lib/staffAttendance";
import "../../staff.css";
import "../../staffProfile.css";

const TABS = ["overview", "access", "attendance", "security", "sessions", "activity"] as const;
const TAB_LABEL: Record<(typeof TABS)[number], string> = {
  overview: "Overview",
  access: "Access",
  attendance: "Attendance",
  security: "Sign-in & security",
  sessions: "Sessions",
  activity: "Activity",
};
const TAB_ICON: Record<(typeof TABS)[number], React.ReactNode> = {
  overview: <FaUser size={12} />,
  access: <FaUserShield size={12} />,
  attendance: <FaCalendarCheck size={12} />,
  security: <FaKey size={12} />,
  sessions: <FaDesktop size={12} />,
  activity: <FaHistory size={12} />,
};
const STATUS_TONE: Record<string, "success" | "warning" | "danger" | "neutral"> = { active: "success", disabled: "warning", locked: "danger", archived: "neutral" };
const STATUS_LABEL: Record<string, string> = { active: "Active", disabled: "Disabled", locked: "Locked", archived: "Archived" };

/** One person of the team on a page of their own: who they are, what they can do, how they sign in, where they are signed in, what happened. */
export default function StaffProfile({ id }: { id: string }) {
  const { hasPerm, user: me } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useTabParam(TABS);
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

  const back = (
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
  const liveRoles = user.roles?.length ? user.roles : (user.assignments ?? []).filter((a) => a.status !== "ended");
  const place = placeLabel({ roles: liveRoles });
  const risk = riskOf(user);

  const prot = protectionScore(user);
  const ringTone = prot.score >= 100 ? "good" : prot.score >= 60 ? "mid" : "low";
  const visibleTabs = TABS.filter((t) => t !== "attendance" || hasPerm("attendance.view"));

  return (
    <div className="sp d-flex flex-column gap-3">
      <div>
        {back}
        <header className="sp-hero">
          <div className="sp-cover" aria-hidden />
          <div className="sp-hero-body">
            <div className={`sp-avatar is-${user.status}`}>
              <Avatar name={user.name} size={92} />
              <i className="sp-dot" aria-hidden />
            </div>
            <div className="sp-id">
              <div className="d-flex flex-wrap align-items-center gap-2">
                <h1 className="sp-name">{user.name}</h1>
                <StatusChip tone={STATUS_TONE[user.status] ?? "neutral"}>{STATUS_LABEL[user.status] ?? user.status}</StatusChip>
                {isSelf && <StatusChip tone="info" dot={false}>You</StatusChip>}
              </div>
              <div className="sp-roles">
                {roleNames.length === 0 ? <span className="sp-role none">No role yet</span> : roleNames.map((n) => <span key={n} className="sp-role">{n}</span>)}
              </div>
              <ul className="sp-facts">
                {user.email && <li><FaEnvelope size={11} aria-hidden /> {user.email}</li>}
                {user.phone && <li><FaPhoneAlt size={11} aria-hidden /> {user.phone}</li>}
                {!user.email && !user.phone && <li><FaKey size={11} aria-hidden /> Counter PIN only</li>}
                <li><FaMapMarkerAlt size={11} aria-hidden /> Works at {place.full}</li>
                <li><FaKey size={11} aria-hidden /> Signs in with {signInLabel(user).toLowerCase()}</li>
                <li><FaClock size={11} aria-hidden /> Last sign-in {user.last_login_at ? timeAgo(user.last_login_at) : "never"}</li>
                {user.created_at && <li><FaCalendarAlt size={11} aria-hidden /> Added {fullDate(user.created_at)}</li>}
              </ul>
            </div>
            <button type="button" className={`sp-protect is-${ringTone}`} onClick={() => setTab("security")} aria-label={`Account protection ${prot.score} percent. Open sign-in and security.`}>
              <span className="sp-ring" style={{ "--p": String(prot.score) } as React.CSSProperties} aria-hidden><b>{prot.score}%</b></span>
              <span className="sp-protect-text">
                <strong>{prot.todo.length === 0 ? "Well protected" : "Needs protection"}</strong>
                <span>{prot.todo.length === 0 ? "Everything is switched on." : prot.todo.slice(0, 2).join(", ") + " missing"}</span>
              </span>
              <FaShieldAlt size={13} aria-hidden className="sp-protect-ico" />
            </button>
          </div>
        </header>
      </div>

      {risk && (
        <div className="sf-callout is-warn" role="note">
          <FaExclamationTriangle size={13} aria-hidden="true" style={{ color: "#d97706" }} />
          <div>
            <div className="fw-semibold">{risk.label}</div>
            <div style={{ color: "var(--text-secondary)" }}>{risk.hint}</div>
          </div>
        </div>
      )}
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

      <div role="tablist" aria-label="Staff profile sections" className="sp-tabs">
        {visibleTabs.map((t) => (
          <button key={t} type="button" role="tab" id={`staff-p-${t}`} aria-selected={tab === t} aria-controls={`staff-pp-${t}`} className="sp-tab" onClick={() => setTab(t)}>
            {TAB_ICON[t]}
            {TAB_LABEL[t]}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`staff-pp-${tab}`} aria-labelledby={`staff-p-${tab}`}>
        {tab === "overview" && <OverviewTab ctx={ctx} onTab={(t) => setTab(t as (typeof TABS)[number])} />}
        {tab === "access" && <AccessTab ctx={ctx} version={version} />}
        {tab === "attendance" && <AttendanceTab ctx={ctx} />}
        {tab === "security" && <SecurityTab ctx={ctx} />}
        {tab === "sessions" && <SessionsTab ctx={ctx} version={version} />}
        {tab === "activity" && <ActivityTab ctx={ctx} version={version} />}
      </div>
    </div>
  );
}
