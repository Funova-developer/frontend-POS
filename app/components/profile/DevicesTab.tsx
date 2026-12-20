"use client";

import { useState } from "react";
import { FaDesktop, FaMobileAlt, FaTabletAlt, FaThLarge } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import { authApi } from "../../lib/api/authApi";
import { SessionPolicySummary, UserSession } from "../../lib/api/types";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import StatusChip from "../ui/StatusChip";
import { errorText, fullDate, SectionCard, timeAgo } from "./shared";

function kindIcon(s: UserSession) {
  if (s.auth_method === "pin") return <FaThLarge size={16} />;
  if (s.device_kind === "mobile") return <FaMobileAlt size={16} />;
  if (s.device_kind === "tablet") return <FaTabletAlt size={16} />;
  return <FaDesktop size={16} />;
}

function hoursText(mins?: number) {
  if (!mins) return null;
  if (mins < 60) return `${mins} minutes`;
  const h = mins / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(1)} hour${h === 1 ? "" : "s"}`;
}

export default function DevicesTab({
  sessions,
  policy,
  loaded,
  onReload,
  onSignOutThisDevice,
}: {
  sessions: UserSession[];
  policy: SessionPolicySummary | null;
  loaded: boolean;
  onReload: () => Promise<void> | void;
  onSignOutThisDevice: () => void;
}) {
  const toast = useToast();
  const [target, setTarget] = useState<UserSession | "others" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const others = sessions.filter((s) => !s.is_current);
  const current = sessions.find((s) => s.is_current);
  const sorted = [...sessions].sort((a, b) => Number(Boolean(b.is_current)) - Number(Boolean(a.is_current)));

  const confirm = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      if (target === "others") {
        await authApi.revokeOtherSessions();
        toast.success("All your other devices were signed out.");
      } else if (target.is_current) {
        setTarget(null);
        onSignOutThisDevice();
        return;
      } else {
        await authApi.revokeSession(target.id);
        toast.success(`${target.device_name || "That device"} was signed out.`);
      }
      setTarget(null);
      await onReload();
    } catch (err) {
      setError(errorText(err, "Could not sign out. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const idle = hoursText(policy?.idle_timeout_minutes);
  const name = target && target !== "others" ? target.device_name || "this device" : "";

  return (
    <>
      <SectionCard
        title="Where you are signed in"
        description={
          idle
            ? `Devices are signed out by themselves after ${idle} without use.${policy?.max_devices ? ` You can be signed in on up to ${policy.max_devices} at once.` : ""}`
            : "Every device where your account is signed in right now."
        }
        icon={<FaDesktop size={14} />}
        status={
          others.length > 0 ? (
            <Button variant="danger-soft" size="sm" onClick={() => setTarget("others")}>
              Sign out all other devices ({others.length})
            </Button>
          ) : undefined
        }
      >
        {!loaded ? (
          <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>Loading your devices…</div>
        ) : sorted.length === 0 ? (
          <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>No signed-in devices found.</div>
        ) : (
          <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
            {sorted.map((s) => (
              <li
                key={s.id}
                className="pos-surface-muted pos-row-hover p-3 d-flex flex-wrap align-items-center justify-content-between gap-3"
                style={s.is_current ? { outline: "1px solid var(--accent)" } : undefined}
              >
                <div className="d-flex align-items-start gap-3">
                  <span
                    className="d-inline-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
                    style={{ width: 38, height: 38, background: "var(--bg-surface)", color: "var(--accent)" }}
                    aria-hidden="true"
                  >
                    {kindIcon(s)}
                  </span>
                  <div>
                    <div className="d-flex flex-wrap align-items-center gap-2">
                      <span className="fw-semibold">{s.device_name || "Unknown device"}</span>
                      {s.is_current && <StatusChip tone="success">This device</StatusChip>}
                      {s.auth_method === "pin" && <StatusChip tone="info">Counter PIN</StatusChip>}
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                      Active {timeAgo(s.last_active_at)} · Signed in {fullDate(s.created_at)}
                      {(s.ip || s.ip_address) && <> · {s.ip || s.ip_address}</>}
                    </div>
                  </div>
                </div>
                <Button variant={s.is_current ? "secondary" : "danger-soft"} size="sm" onClick={() => setTarget(s)}>
                  {s.is_current ? "Sign out this device" : "Sign out"}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {loaded && !current && sorted.length > 0 && (
          <p className="mt-3 mb-0" style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
            This device is not in the list yet. Refresh the page if it should be.
          </p>
        )}
      </SectionCard>

      <ConfirmDialog
        open={Boolean(target)}
        title={target === "others" ? "Sign out all other devices?" : target?.is_current ? "Sign out of this device?" : `Sign out ${name}?`}
        description={
          target === "others"
            ? `${others.length} other ${others.length === 1 ? "device" : "devices"} will be signed out right away, counters included. This device stays signed in.`
            : target?.is_current
              ? "You will be taken to the sign-in page."
              : `${name} will be signed out right away. Whoever uses it will have to sign in again.`
        }
        confirmLabel={target === "others" ? "Sign out others" : "Sign out"}
        danger
        hint="They can sign in again at any time."
        error={error}
        submitting={busy}
        onCancel={() => {
          setTarget(null);
          setError(null);
        }}
        onConfirm={confirm}
      />
    </>
  );
}
