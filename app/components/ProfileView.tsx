"use client";

import { useCallback, useEffect, useState } from "react";
import { FaCheckCircle, FaExclamationCircle } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { authApi } from "../lib/api/authApi";
import { distinctRoleNames, SessionPolicySummary, TwoFactorStatus, UserSession } from "../lib/api/types";
import { useTabParam } from "../lib/useTabParam";
import DevicesTab from "./profile/DevicesTab";
import ProfileTab from "./profile/ProfileTab";
import SignInTab from "./profile/SignInTab";
import TwoStepTab from "./profile/TwoStepTab";
import Avatar from "./ui/Avatar";
import Button from "./ui/Button";
import { fullDate } from "./profile/shared";

const TABS = ["profile", "signin", "two-step", "devices"] as const;
type Tab = (typeof TABS)[number];

export default function ProfileView({ onSignOut }: { onSignOut: () => void }) {
  const { user, isAuthenticated } = useAuth();
  const [tabFromUrl, setTab] = useTabParam(TABS);
  // A forced PIN change always shows the Sign-in tab.
  const tab: Tab = user?.pin_must_change ? "signin" : tabFromUrl;

  const [twoFa, setTwoFa] = useState<TwoFactorStatus>({ enabled: Boolean(user?.mfa_enabled) });
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [policy, setPolicy] = useState<SessionPolicySummary | null>(null);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);

  const loadTwoFa = useCallback(async () => {
    try {
      setTwoFa(await authApi.get2faStatus());
    } catch {
      /* the card keeps what it knew */
    }
  }, []);

  const loadSessions = useCallback(async () => {
    try {
      const res = await authApi.listSessions();
      setSessions(res.data ?? []);
      setPolicy(res.policy ?? null);
    } catch {
      setSessions([]);
    } finally {
      setSessionsLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    const id = setTimeout(() => {
      void loadTwoFa();
      void loadSessions();
    }, 0);
    return () => clearTimeout(id);
  }, [isAuthenticated, loadTwoFa, loadSessions]);

  const roleNames = distinctRoleNames(user?.roles);
  const tabs: { id: Tab; label: string }[] = [
    { id: "profile", label: "Profile" },
    { id: "signin", label: "Password & PIN" },
    { id: "two-step", label: "Two-step" },
    { id: "devices", label: sessionsLoaded ? `My devices (${sessions.length})` : "My devices" },
  ];

  return (
    <div>
      <div className="pos-surface p-4 mb-3">
        <div className="d-flex flex-wrap align-items-start justify-content-between gap-3">
          <div className="d-flex align-items-center gap-3 pt-2">
            <Avatar name={user?.name || "User"} size={60} />
            <div>
              <h1 className="h4 fw-bold mb-1">{user?.name || "Your account"}</h1>
              {roleNames.length > 0 && (
                <div className="d-flex flex-wrap gap-1 mb-1">
                  {roleNames.map((r) => (
                    <span key={r} className="fv-chip fv-chip-info" style={{ fontWeight: 600 }}>
                      {r}
                    </span>
                  ))}
                </div>
              )}
              <div className="d-flex flex-wrap align-items-center gap-2" style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                {user?.email && (
                  <span className="text-break d-inline-flex align-items-center gap-1">
                    {user.email}
                    {user.email_verified === false ? (
                      <FaExclamationCircle size={12} style={{ color: "var(--fv-amber, #b7791f)" }} aria-label="Email not verified" />
                    ) : (
                      <FaCheckCircle size={12} style={{ color: "var(--fv-green, #16795a)" }} aria-label="Email verified" />
                    )}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="text-md-end" style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
            <div className="d-inline-flex align-items-center gap-2">
              {twoFa.enabled ? (
                <FaCheckCircle size={13} style={{ color: "var(--fv-green, #16795a)" }} aria-hidden="true" />
              ) : (
                <FaExclamationCircle size={13} style={{ color: "var(--fv-amber, #b7791f)" }} aria-hidden="true" />
              )}
              <span>{twoFa.enabled ? "Two-step is on" : "Two-step is off"}</span>
            </div>
            {user?.last_login_at && <div className="mt-1">Last sign-in {fullDate(user.last_login_at)}</div>}
          </div>
        </div>

        <div role="tablist" aria-label="Account sections" className="d-flex flex-wrap gap-2 mt-4 pt-3 border-top">
          {tabs.map((t) => (
            <Button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              variant={tab === t.id ? "primary" : "secondary"}
              size="sm"
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </Button>
          ))}
        </div>
      </div>

      <div role="tabpanel">
        {tab === "profile" && <ProfileTab />}
        {tab === "signin" && <SignInTab />}
        {tab === "two-step" && <TwoStepTab status={twoFa} onChanged={loadTwoFa} />}
        {tab === "devices" && (
          <DevicesTab sessions={sessions} policy={policy} loaded={sessionsLoaded} onReload={loadSessions} onSignOutThisDevice={onSignOut} />
        )}
      </div>
    </div>
  );
}
