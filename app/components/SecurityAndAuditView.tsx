"use client";

import { useCallback, useEffect, useState } from "react";
import { FaArchive, FaHistory, FaLock, FaShieldAlt } from "react-icons/fa";
import { useToast } from "../context/ToastContext";
import { orgApi } from "../lib/api/orgApi";
import { UserSession } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import { useTabParam } from "../lib/useTabParam";
import AuditKeepPanel from "./audit/AuditKeepPanel";
import AuditLogPanel from "./audit/AuditLogPanel";
import PageHeader from "./PageHeader";
import TwoStepRules from "./security/TwoStepRules";
import Select from "./ui/Select";

interface SecurityAndAuditViewProps {
  initialTab?: "audit" | "sessions" | "policies" | "keeping";
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === "object" ? (val as Record<string, unknown>) : {};
}

const SECURITY_TABS = ["audit", "sessions", "policies", "keeping"] as const;

export default function SecurityAndAuditView({ initialTab = "audit" }: SecurityAndAuditViewProps) {
  const toast = useToast();
  const [tab, setTab] = useTabParam(SECURITY_TABS, initialTab);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [sessionPolicy, setSessionPolicy] = useState<Record<string, unknown> | null>(null);
  const [devicePolicy, setDevicePolicy] = useState<Record<string, unknown> | null>(null);

  // Editable Session Rules
  const [maxDevices, setMaxDevices] = useState("5");
  const [idleTimeoutMins, setIdleTimeoutMins] = useState("30");
  const [absoluteHours, setAbsoluteHours] = useState("24");
  const [pinSessionHours, setPinSessionHours] = useState("12");

  // Editable Terminal Rules
  const [pinMode, setPinMode] = useState("pin_only");
  const [pinLength, setPinLength] = useState("6");
  const [idleLockMinutes, setIdleLockMinutes] = useState("5");
  const [maxDevicesPerOutlet, setMaxDevicesPerOutlet] = useState("10");
  const [minAppVersion, setMinAppVersion] = useState("1.0.0");

  const [savingRule, setSavingRule] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [sRes, spRes, dpRes] = await Promise.allSettled([
      orgApi.listTenantSessions(),
      orgApi.getSessionPolicy(),
      orgApi.getDevicePolicy(),
    ]);
    if (sRes.status === "fulfilled") setSessions(sRes.value);
    if (spRes.status === "fulfilled") {
      setSessionPolicy(spRes.value);
      const eff = asRecord(spRes.value.effective ?? spRes.value.chosen ?? spRes.value);
      if (eff.max_devices != null) setMaxDevices(String(eff.max_devices));
      if (eff.idle_timeout_minutes != null) setIdleTimeoutMins(String(eff.idle_timeout_minutes));
      if (eff.absolute_hours != null) setAbsoluteHours(String(eff.absolute_hours));
      if (eff.pin_session_hours != null) setPinSessionHours(String(eff.pin_session_hours));
    }
    if (dpRes.status === "fulfilled") {
      setDevicePolicy(dpRes.value);
      const eff = asRecord(dpRes.value.effective ?? dpRes.value);
      if (typeof eff.pin_mode === "string") setPinMode(eff.pin_mode);
      if (eff.pin_length != null) setPinLength(String(eff.pin_length));
      if (eff.idle_lock_minutes != null) setIdleLockMinutes(String(eff.idle_lock_minutes));
      if (eff.max_devices_per_outlet != null) setMaxDevicesPerOutlet(String(eff.max_devices_per_outlet));
      if (typeof eff.min_app_version === "string") setMinAppVersion(eff.min_app_version);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => { void loadAll(); }, 0);
    return () => clearTimeout(id);
  }, [loadAll]);

  const handleSaveSessionRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRule("session");
    try {
      await orgApi.updateSessionPolicy({
        max_devices: Number(maxDevices),
        idle_timeout_minutes: Number(idleTimeoutMins),
        absolute_hours: Number(absoluteHours),
        pin_session_hours: Number(pinSessionHours),
      });
      toast.success("Session rules saved");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update session rules.");
    } finally {
      setSavingRule(null);
    }
  };

  const handleSaveDeviceRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRule("device");
    try {
      await orgApi.updateDevicePolicy({
        pin_mode: pinMode,
        pin_length: Number(pinLength),
        idle_lock_minutes: Number(idleLockMinutes),
        max_devices_per_outlet: Number(maxDevicesPerOutlet),
        min_app_version: minAppVersion.trim() || "1.0.0",
      });
      toast.success("Terminal rules saved");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update terminal rules.");
    } finally {
      setSavingRule(null);
    }
  };

  const sessionOwnerEditable = sessionPolicy?.owner_can_edit !== false;
  const deviceOwnerEditable = devicePolicy?.owner_can_edit !== false;

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        badge="Compliance & Governance"
        title="Security & Audit"
        subtitle="See everything that happened in your business, who is signed in, and the security rules."
        icon={<FaShieldAlt size={11} />}
      />

      <div className="d-flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab("audit")} className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === "audit" ? "active" : ""}`}>
          <FaHistory size={12} /> Activity log
        </button>
        <button type="button" onClick={() => setTab("keeping")} className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === "keeping" ? "active" : ""}`}>
          <FaArchive size={12} /> Keeping the log
        </button>
        <button type="button" onClick={() => setTab("sessions")} className={`pos-pill ${tab === "sessions" ? "active" : ""}`}>
          Signed-in devices ({sessions.length})
        </button>
        <button type="button" onClick={() => setTab("policies")} className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === "policies" ? "active" : ""}`}>
          <FaShieldAlt size={12} /> Security rules
        </button>
      </div>

      {tab === "audit" && <AuditLogPanel />}
      {tab === "keeping" && <AuditKeepPanel />}

      {tab === "sessions" && (
        <div className="pos-surface p-4">
          <h2 className="h6 fw-bold mb-3">All Active Tenant Sessions</h2>
          <div className="d-flex flex-column gap-2">
            {sessions.length === 0 ? (
              <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>No active sessions.</div>
            ) : (
              sessions.map((s) => (
                <div key={s.id} className="pos-surface-muted p-3 d-flex justify-content-between align-items-center">
                  <div>
                    <div className="fw-semibold" style={{ fontSize: "0.85rem" }}>
                      {s.device_name || s.user_agent || s.id}
                      {s.device_kind ? ` (${s.device_kind})` : ""}
                    </div>
                    <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                      {s.ip || s.ip_address || "—"}
                      {s.auth_method ? ` · ${s.auth_method}` : ""} ·{" "}
                      {s.last_active_at ? new Date(s.last_active_at).toLocaleString() : "Active"}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "policies" && (
        <div className="row g-4">
          <div className="col-12"><TwoStepRules /></div>

          {/* Session Rules */}
          <div className="col-12 col-lg-6">
            <form onSubmit={handleSaveSessionRules} className="pos-surface p-4 h-100 d-flex flex-column gap-3">
              <div className="d-flex justify-content-between align-items-center">
                <h2 className="h6 fw-bold mb-0">Session Rules</h2>
                {!sessionOwnerEditable && (
                  <span className="badge text-bg-secondary d-inline-flex align-items-center gap-1">
                    <FaLock size={10} /> Locked by Platform
                  </span>
                )}
              </div>
              <div>
                <label className="form-label small fw-semibold">Max Devices per User</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  disabled={!sessionOwnerEditable}
                  value={maxDevices}
                  onChange={(e) => setMaxDevices(e.target.value)}
                  className="pos-input w-100 px-3 py-2"
                />
              </div>
              <div>
                <label className="form-label small fw-semibold">Idle Timeout (minutes)</label>
                <input
                  type="number"
                  min={1}
                  disabled={!sessionOwnerEditable}
                  value={idleTimeoutMins}
                  onChange={(e) => setIdleTimeoutMins(e.target.value)}
                  className="pos-input w-100 px-3 py-2"
                />
              </div>
              <div>
                <label className="form-label small fw-semibold">Absolute Lifetime (hours)</label>
                <input
                  type="number"
                  min={1}
                  disabled={!sessionOwnerEditable}
                  value={absoluteHours}
                  onChange={(e) => setAbsoluteHours(e.target.value)}
                  className="pos-input w-100 px-3 py-2"
                />
              </div>
              <div>
                <label className="form-label small fw-semibold">PIN Session Lifetime (hours)</label>
                <input
                  type="number"
                  min={1}
                  disabled={!sessionOwnerEditable}
                  value={pinSessionHours}
                  onChange={(e) => setPinSessionHours(e.target.value)}
                  className="pos-input w-100 px-3 py-2"
                />
              </div>
              <button
                type="submit"
                disabled={!sessionOwnerEditable || savingRule === "session"}
                className="pos-btn-primary py-2 mt-auto"
              >
                {savingRule === "session" ? "Saving..." : "Save Session Rules"}
              </button>
            </form>
          </div>

          {/* Terminal Rules */}
          <div className="col-12 col-lg-6">
            <form onSubmit={handleSaveDeviceRules} className="pos-surface p-4 h-100 d-flex flex-column gap-3">
              <div className="d-flex justify-content-between align-items-center">
                <h2 className="h6 fw-bold mb-0">Terminal Rules</h2>
                {!deviceOwnerEditable && (
                  <span className="badge text-bg-secondary d-inline-flex align-items-center gap-1">
                    <FaLock size={10} /> Locked by Platform
                  </span>
                )}
              </div>
              <div>
                <label className="form-label small fw-semibold">PIN Sign-In Mode</label>
                <Select
                  disabled={!deviceOwnerEditable}
                  value={pinMode}
                  onChange={(e) => setPinMode(e.target.value)}
                  className="w-100"
                >
                  <option value="pin_only">PIN Only (shared counter)</option>
                  <option value="name_pin">Name + PIN</option>
                </Select>
              </div>
              <div className="row g-2">
                <div className="col-6">
                  <label className="form-label small fw-semibold">PIN Length</label>
                  <input
                    type="number"
                    min={4}
                    max={8}
                    disabled={!deviceOwnerEditable}
                    value={pinLength}
                    onChange={(e) => setPinLength(e.target.value)}
                    className="pos-input w-100 px-3 py-2"
                  />
                </div>
                <div className="col-6">
                  <label className="form-label small fw-semibold">Idle Lock (min)</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    disabled={!deviceOwnerEditable}
                    value={idleLockMinutes}
                    onChange={(e) => setIdleLockMinutes(e.target.value)}
                    className="pos-input w-100 px-3 py-2"
                  />
                </div>
              </div>
              <div className="row g-2">
                <div className="col-6">
                  <label className="form-label small fw-semibold">Max / Outlet</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    disabled={!deviceOwnerEditable}
                    value={maxDevicesPerOutlet}
                    onChange={(e) => setMaxDevicesPerOutlet(e.target.value)}
                    className="pos-input w-100 px-3 py-2"
                  />
                </div>
                <div className="col-6">
                  <label className="form-label small fw-semibold">Min App Version</label>
                  <input
                    type="text"
                    disabled={!deviceOwnerEditable}
                    value={minAppVersion}
                    onChange={(e) => setMinAppVersion(e.target.value)}
                    className="pos-input w-100 px-3 py-2"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={!deviceOwnerEditable || savingRule === "device"}
                className="pos-btn-primary py-2 mt-auto"
              >
                {savingRule === "device" ? "Saving..." : "Save Terminal Rules"}
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
