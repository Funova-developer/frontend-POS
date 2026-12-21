"use client";

import { useCallback, useEffect, useState } from "react";
import { FaDesktop, FaMobileAlt, FaTabletAlt, FaThLarge } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { UserSession } from "../../lib/api/types";
import { usersApi } from "../../lib/api/usersApi";
import { ApiError } from "../../lib/apiClient";
import { ipLabel } from "../../lib/format";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import StatusChip from "../ui/StatusChip";
import { SectionCard, timeAgo } from "../profile/shared";
import type { StaffCtx } from "./shared";

const icon = (s: UserSession) =>
  s.auth_method === "pin" ? <FaThLarge size={16} /> : s.device_kind === "mobile" ? <FaMobileAlt size={16} /> : s.device_kind === "tablet" ? <FaTabletAlt size={16} /> : <FaDesktop size={16} />;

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
    return <SectionCard title="Sessions" description="Where this person is signed in."><div style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>You do not have permission to see signed-in devices.</div></SectionCard>;
  }

  return (
    <SectionCard
      title="Where they are signed in"
      description="Phones, tablets, counters and browsers that are signed in right now."
      status={mayEnd && sessions.length > 0 ? <Button variant="danger-soft" size="sm" onClick={() => setConfirmAll(true)}>Sign out everywhere</Button> : undefined}
    >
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
      {error && <div className="alert alert-danger py-2" role="alert" style={{ fontSize: "0.84rem" }}>{error}</div>}
      {!loaded && <div style={{ color: "var(--text-secondary)", fontSize: "0.86rem" }}>Loading...</div>}
      {loaded && !error && sessions.length === 0 && <div className="text-center py-4" style={{ color: "var(--text-secondary)", fontSize: "0.86rem" }}>Not signed in anywhere right now.</div>}
      <div className="d-flex flex-column gap-2">
        {sessions.map((s) => (
          <div key={s.id} className="pos-surface-muted pos-row-hover p-3 d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div className="d-flex align-items-center gap-3">
              <span style={{ color: "var(--accent)" }} aria-hidden="true">{icon(s)}</span>
              <div>
                <div className="fw-semibold" style={{ fontSize: "0.88rem" }}>
                  {s.device_name || s.user_agent || "Unknown device"}
                  {s.auth_method === "pin" && <span className="ms-2"><StatusChip tone="info" dot={false}>Counter PIN</StatusChip></span>}
                </div>
                <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                  Active {timeAgo(s.last_active_at)} · {ipLabel(s.ip || s.ip_address)}
                </div>
              </div>
            </div>
            {mayEnd && (
              <Button variant="danger-soft" size="sm" onClick={() => void run(async () => { await usersApi.revokeUserSession(user.id, s.id); await load(); }, { success: "Signed out of that device." })}>
                Sign out
              </Button>
            )}
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
