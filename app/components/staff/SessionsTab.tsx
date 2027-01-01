"use client";

import { useCallback, useEffect, useState } from "react";
import { FaClock, FaDesktop, FaMobileAlt, FaSignOutAlt, FaTabletAlt, FaThLarge } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { UserSession } from "../../lib/api/types";
import { usersApi } from "../../lib/api/usersApi";
import { ApiError } from "../../lib/apiClient";
import { ipLabel } from "../../lib/format";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import { timeAgo } from "../profile/shared";
import { SpCard, SpEmpty, SpLoading, SpStat } from "./parts";
import type { StaffCtx } from "./shared";

const icon = (s: UserSession) =>
  s.auth_method === "pin" ? <FaThLarge size={18} /> : s.device_kind === "mobile" ? <FaMobileAlt size={18} /> : s.device_kind === "tablet" ? <FaTabletAlt size={18} /> : <FaDesktop size={18} />;

const kindOf = (s: UserSession) => (s.auth_method === "pin" ? "Counter" : s.device_kind === "mobile" ? "Phone" : s.device_kind === "tablet" ? "Tablet" : "Computer");

export default function SessionsTab({ ctx, version }: { ctx: StaffCtx; version: number }) {
  const { user, canEdit } = ctx;
  const { hasPerm } = useAuth();
  const { run } = useAction();
  const mayView = hasPerm("session.view");
  const mayEnd = canEdit && hasPerm("session.manage");
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!mayView) return;
    try {
      const res = await usersApi.getUserSessions(user.id);
      setSessions(Array.isArray(res) ? res : res.data ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the devices.");
    } finally {
      setLoaded(true);
    }
  }, [user.id, mayView]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load, version]);

  if (!mayView) {
    return <SpCard icon={<FaDesktop size={15} />} title="Sessions" description="Where this person is signed in."><div className="sp-muted">You do not have permission to see signed-in devices.</div></SpCard>;
  }

  const counters = sessions.filter((s) => s.auth_method === "pin").length;
  const newest = sessions.map((s) => s.last_active_at).filter(Boolean).sort().pop();

  return (
    <div className="sp-stack">
      {confirmAll && (
        <ConfirmDialog
          open
          title="Sign out everywhere?"
          description={`Every device ${user.name} is signed in on will be signed out now.`}
          confirmLabel="Sign out everywhere"
          danger
          submitting={busy}
          onCancel={() => setConfirmAll(false)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await usersApi.revokeAllUserSessions(user.id);
              setConfirmAll(false);
              await load();
            } catch (err) {
              setError(err instanceof ApiError ? err.message : "Could not sign them out.");
              setConfirmAll(false);
            } finally {
              setBusy(false);
            }
          }}
        />
      )}

      <div className="sp-stats">
        <SpStat icon={<FaDesktop size={15} />} label="Signed in now" value={loaded ? sessions.length : "-"} sub={sessions.length === 0 ? "No devices" : sessions.length === 1 ? "One device" : "Devices"} color="#16795A" />
        <SpStat icon={<FaThLarge size={15} />} label="At a counter" value={loaded ? counters : "-"} sub="With a PIN" color="#7c3aed" />
        <SpStat icon={<FaClock size={15} />} label="Last active" value={newest ? timeAgo(newest) : "-"} color="#2563eb" />
      </div>

      <SpCard
        icon={<FaDesktop size={15} />}
        title="Where they are signed in"
        description="Phones, tablets, counters and browsers that are signed in right now."
        action={mayEnd && sessions.length > 0 ? <Button variant="danger-soft" size="sm" leftIcon={<FaSignOutAlt size={11} />} onClick={() => setConfirmAll(true)}>Sign out everywhere</Button> : undefined}
      >
        {error && <div className="alert alert-danger py-2" role="alert" style={{ fontSize: "0.84rem" }}>{error}</div>}
        {!loaded && <SpLoading />}
        {loaded && !error && sessions.length === 0 && <SpEmpty icon={<FaDesktop size={18} />} title="Not signed in anywhere" text="When this person signs in on a phone, counter or browser, it shows up here." />}
        <div className="sp-devices">
          {sessions.map((s) => (
            <div key={s.id} className={`sp-device ${s.auth_method === "pin" ? "is-pin" : ""}`}>
              <div className="sp-device-top">
                <span className="sp-session-ico" aria-hidden="true">{icon(s)}</span>
                <div className="sp-device-name">
                  <strong>{s.device_name || s.user_agent || "Unknown device"}</strong>
                  <span className="sp-pill">{kindOf(s)}{s.auth_method === "pin" ? " · PIN" : ""}</span>
                </div>
              </div>
              <dl className="sp-device-facts">
                <div><dt>Active</dt><dd>{timeAgo(s.last_active_at)}</dd></div>
                <div><dt>Address</dt><dd>{ipLabel(s.ip || s.ip_address)}</dd></div>
              </dl>
              {mayEnd && (
                <Button variant="secondary" size="sm" leftIcon={<FaSignOutAlt size={11} />} onClick={() => void run(async () => { await usersApi.revokeUserSession(user.id, s.id); await load(); }, { success: "Signed out of that device." })}>
                  Sign out this device
                </Button>
              )}
            </div>
          ))}
        </div>
      </SpCard>
    </div>
  );
}
