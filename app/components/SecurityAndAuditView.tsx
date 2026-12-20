"use client";

import { useTabParam } from "../lib/useTabParam";

import Select from "./ui/Select";
import { describeAudit } from "../lib/auditText";
import { describeVerify, humanLines } from "../lib/format";
import StatusChip from "./ui/StatusChip";
import Modal from "./ui/Modal";
import { useCallback, useEffect, useState } from "react";
import {
  FaCheckCircle,
  FaDownload,
  FaHistory,
  FaLock,
  FaSearch,
  FaShieldAlt,
  FaTrash,
} from "react-icons/fa";
import { useToast } from "../context/ToastContext";
import { orgApi } from "../lib/api/orgApi";
import {
  AuditHistoryEntry,
  AuditStatusResponse,
  ExportFormat,
  MfaPolicyResponse,
  UserSession,
} from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import PageHeader from "./PageHeader";
import ConfirmDialog from "./ui/ConfirmDialog";

interface SecurityAndAuditViewProps {
  initialTab?: "audit" | "sessions" | "policies";
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === "object" ? (val as Record<string, unknown>) : {};
}

const SECURITY_TABS = ["audit", "sessions", "policies"] as const;

export default function SecurityAndAuditView({
  initialTab = "audit",
}: SecurityAndAuditViewProps) {
  const toast = useToast();
  const [tab, setTab] = useTabParam(SECURITY_TABS, initialTab);
  const [logs, setLogs] = useState<AuditHistoryEntry[]>([]);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [sessionPolicy, setSessionPolicy] = useState<Record<string, unknown> | null>(null);
  const [mfaPolicy, setMfaPolicy] = useState<MfaPolicyResponse | null>(null);
  const [devicePolicy, setDevicePolicy] = useState<Record<string, unknown> | null>(null);
  const [auditStatus, setAuditStatus] = useState<AuditStatusResponse | null>(null);
  const [verifyResult, setVerifyResult] = useState<{ ok: boolean; headline: string; problems: string[] } | null>(null);
  const [loading, setLoading] = useState(true);

  // Audit filters & proof modal
  const [auditAction, setAuditAction] = useState("");
  const [auditCategory, setAuditCategory] = useState("");
  const [selectedEntry, setSelectedEntry] = useState<AuditHistoryEntry | null>(null);
  const [retentionPreview, setRetentionPreview] = useState<Record<string, unknown> | null>(null);
  const [purgeConfirmOpen, setPurgeConfirmOpen] = useState(false);

  // Editable Session Rules
  const [maxDevices, setMaxDevices] = useState("5");
  const [idleTimeoutMins, setIdleTimeoutMins] = useState("30");
  const [absoluteHours, setAbsoluteHours] = useState("24");
  const [pinSessionHours, setPinSessionHours] = useState("12");

  // Editable 2FA Rules
  const [mfaRequiredFor, setMfaRequiredFor] = useState("none");
  const [mfaGraceDays, setMfaGraceDays] = useState("7");

  // Editable Terminal Rules
  const [pinMode, setPinMode] = useState("pin_only");
  const [pinLength, setPinLength] = useState("6");
  const [idleLockMinutes, setIdleLockMinutes] = useState("5");
  const [maxDevicesPerOutlet, setMaxDevicesPerOutlet] = useState("10");
  const [minAppVersion, setMinAppVersion] = useState("1.0.0");

  const [savingRule, setSavingRule] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, sRes, spRes, mpRes, dpRes, stRes] = await Promise.allSettled([
        orgApi.listAudit({
          limit: 40,
          action: auditAction.trim() || undefined,
          category: auditCategory.trim() || undefined,
        }),
        orgApi.listTenantSessions(),
        orgApi.getSessionPolicy(),
        orgApi.getMfaPolicy(),
        orgApi.getDevicePolicy(),
        orgApi.getAuditStatus(),
      ]);
      if (aRes.status === "fulfilled") setLogs(aRes.value);
      if (sRes.status === "fulfilled") setSessions(sRes.value);
      if (spRes.status === "fulfilled") {
        setSessionPolicy(spRes.value);
        const eff = asRecord(spRes.value.effective ?? spRes.value.chosen ?? spRes.value);
        if (eff.max_devices != null) setMaxDevices(String(eff.max_devices));
        if (eff.idle_timeout_minutes != null) setIdleTimeoutMins(String(eff.idle_timeout_minutes));
        if (eff.absolute_hours != null) setAbsoluteHours(String(eff.absolute_hours));
        if (eff.pin_session_hours != null) setPinSessionHours(String(eff.pin_session_hours));
      }
      if (mpRes.status === "fulfilled") {
        setMfaPolicy(mpRes.value);
        const eff = asRecord(mpRes.value.effective ?? mpRes.value.chosen ?? mpRes.value);
        if (typeof eff.required_for === "string") setMfaRequiredFor(eff.required_for);
        else if (typeof mpRes.value.effective === "string") setMfaRequiredFor(mpRes.value.effective);
        if (eff.grace_days != null) setMfaGraceDays(String(eff.grace_days));
      }
      if (dpRes.status === "fulfilled") {
        setDevicePolicy(dpRes.value);
        const eff = asRecord(dpRes.value.effective ?? dpRes.value);
        if (typeof eff.pin_mode === "string") setPinMode(eff.pin_mode);
        if (eff.pin_length != null) setPinLength(String(eff.pin_length));
        if (eff.idle_lock_minutes != null) setIdleLockMinutes(String(eff.idle_lock_minutes));
        if (eff.max_devices_per_outlet != null)
          setMaxDevicesPerOutlet(String(eff.max_devices_per_outlet));
        if (typeof eff.min_app_version === "string") setMinAppVersion(eff.min_app_version);
      }
      if (stRes.status === "fulfilled") setAuditStatus(stRes.value);
    } finally {
      setLoading(false);
    }
  }, [auditAction, auditCategory]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(id);
  }, [loadAll]);

  const handleVerifyChain = async () => {
    try {
      const res = await orgApi.verifyAuditChain();
      const verdict = describeVerify(res);
      setVerifyResult(verdict);
      if (verdict.ok) toast.success("Audit log is intact");
      else toast.warning(verdict.headline);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Verification failed.";
      setVerifyResult({ ok: false, headline: msg, problems: [] });
      toast.error(msg);
    }
  };

  const handleExportAudit = async (fmt: ExportFormat) => {
    try {
      const res = await orgApi.exportAudit(fmt, {
        action: auditAction.trim() || undefined,
        category: auditCategory.trim() || undefined,
      });
      if (res.truncated) {
        toast.success(
          "Audit export truncated",
          `Exported ${res.rows ?? "maximum"} entries. Narrow filters for more.`
        );
      } else {
        toast.success("Audit export downloaded", res.filename);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Export failed.");
    }
  };

  const handleRetentionPreview = async () => {
    try {
      const res = await orgApi.getAuditRetentionPreview();
      setRetentionPreview(res);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to load retention preview.");
    }
  };

  const handlePurgeRetention = async () => {
    try {
      await orgApi.purgeAuditRetention({ confirm_purge: true });
      setPurgeConfirmOpen(false);
      setRetentionPreview(null);
      toast.success("Expired audit entries purged");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Purge failed.");
    }
  };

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

  const handleSaveMfaRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRule("mfa");
    try {
      await orgApi.updateMfaPolicy({
        required_for: mfaRequiredFor,
        grace_days: Number(mfaGraceDays),
      });
      toast.success("Two-step rules saved");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update 2FA rules.");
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
  const mfaOwnerEditable = mfaPolicy?.owner_can_edit !== false;
  const deviceOwnerEditable = devicePolicy?.owner_can_edit !== false;

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        badge="Compliance & Governance"
        title="Security & Audit"
        subtitle="Inspect tamper-evident audit logs, active tenant sessions, and 2FA/session/terminal security rules."
        icon={<FaShieldAlt size={11} />}
      />

      <div className="d-flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("audit")}
          className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === "audit" ? "active" : ""}`}
        >
          <FaHistory size={12} /> Audit Logs
        </button>
        <button
          type="button"
          onClick={() => setTab("sessions")}
          className={`pos-pill ${tab === "sessions" ? "active" : ""}`}
        >
          Tenant Sessions ({sessions.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("policies")}
          className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === "policies" ? "active" : ""}`}
        >
          <FaShieldAlt size={12} /> Security Rules
        </button>
      </div>

      {tab === "audit" && (
        <div className="d-flex flex-column gap-3">
          {auditStatus && (
            <div className="row g-3">
              <div className="col-6 col-md-3">
                <div className="pos-surface p-3">
                  <div className="small text-secondary">Live Entries</div>
                  <div className="h5 fw-bold mb-0 tabular-nums">
                    {auditStatus.entries_in_live_log ?? logs.length}
                  </div>
                </div>
              </div>
              <div className="col-6 col-md-3">
                <div className="pos-surface p-3">
                  <div className="small text-secondary">Head Sequence</div>
                  <div className="h5 fw-bold mb-0 tabular-nums">
                    #{auditStatus.head_seq ?? "—"}
                  </div>
                </div>
              </div>
              <div className="col-6 col-md-3">
                <div className="pos-surface p-3">
                  <div className="small text-secondary">Integrity Check</div>
                  <div className="h6 fw-bold mb-0">
                    {auditStatus.last_check?.ok === true
                      ? "Verified"
                      : auditStatus.last_check?.ok === false
                      ? "Alert"
                      : "Pending"}
                  </div>
                </div>
              </div>
              <div className="col-6 col-md-3">
                <div className="pos-surface p-3">
                  <div className="small text-secondary">Legal Hold</div>
                  <div className="h6 fw-bold mb-0">
                    {auditStatus.legal_hold?.on ? "Active" : "Off"}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="pos-surface p-4">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <h2 className="h6 fw-bold mb-0">Tenant Audit Log</h2>
              <div className="d-flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleVerifyChain}
                  className="pos-btn-icon px-3 py-1 d-flex align-items-center gap-1"
                  style={{ fontSize: "0.8rem" }}
                >
                  <FaCheckCircle size={12} /> Verify Chain
                </button>
                <button
                  type="button"
                  onClick={handleRetentionPreview}
                  className="pos-btn-icon px-3 py-1 d-flex align-items-center gap-1"
                  style={{ fontSize: "0.8rem" }}
                >
                  <FaTrash size={11} /> Retention Preview
                </button>
                <div className="dropdown">
                  <button
                    type="button"
                    className="pos-btn-icon px-3 py-1 dropdown-toggle d-flex align-items-center gap-1"
                    data-bs-toggle="dropdown"
                    style={{ fontSize: "0.8rem" }}
                  >
                    <FaDownload size={11} /> Export
                  </button>
                  <ul className="dropdown-menu dropdown-menu-end">
                    {(["csv", "json", "ndjson"] as ExportFormat[]).map((fmt) => (
                      <li key={fmt}>
                        <button
                          type="button"
                          className="dropdown-item text-uppercase"
                          style={{ fontSize: "0.78rem" }}
                          onClick={() => void handleExportAudit(fmt)}
                        >
                          {fmt}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="row g-2 mb-3">
              <div className="col-sm-5">
                <div className="input-group input-group-sm">
                  <span className="input-group-text">
                    <FaSearch size={11} />
                  </span>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Filter by action key, e.g. auth.login"
                    value={auditAction}
                    onChange={(e) => setAuditAction(e.target.value)}
                  />
                </div>
              </div>
              <div className="col-sm-4">
                <Select size="sm"
                  
                  value={auditCategory}
                  onChange={(e) => setAuditCategory(e.target.value)}
                >
                  <option value="">All Categories</option>
                  <option value="account">Account</option>
                  <option value="access">Access</option>
                  <option value="security">Security</option>
                  <option value="sign_in">Sign-in</option>
                  <option value="devices">Devices</option>
                </Select>
              </div>
              <div className="col-sm-3">
                <button
                  type="button"
                  onClick={() => void loadAll()}
                  className="pos-btn-primary w-100 py-1"
                  style={{ fontSize: "0.8rem" }}
                >
                  Apply Filter
                </button>
              </div>
            </div>

            {verifyResult && (
              <div className="pos-surface-muted p-2 px-3 mb-3" style={{ fontSize: "0.78rem" }}>
                <strong>Audit check:</strong> {verifyResult.headline}
                {verifyResult.problems.length > 0 && (
                  <ul className="mb-0 mt-1 ps-3">
                    {verifyResult.problems.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {retentionPreview && (
              <div className="pos-surface-muted p-3 mb-3 d-flex flex-wrap justify-content-between align-items-center gap-2" style={{ fontSize: "0.8rem" }}>
                <div>
                  <strong>Clean-up preview</strong>
                  {humanLines(retentionPreview).length > 0 ? (
                    <ul className="mb-0 mt-1 ps-3">
                      {humanLines(retentionPreview).map((l) => (
                        <li key={l}>{l}</li>
                      ))}
                    </ul>
                  ) : (
                    <div>Nothing to remove right now.</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPurgeConfirmOpen(true)}
                  className="btn btn-sm btn-danger"
                >
                  Purge Expired Entries
                </button>
              </div>
            )}

            <div className="table-responsive">
              <table className="table pos-table align-middle mb-0" style={{ color: "var(--text-primary)" }}>
                <thead>
                  <tr style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                    <th>What happened</th>
                    <th>Type</th>
                    <th>Done by</th>
                    <th>From</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody style={{ fontSize: "0.84rem" }}>
                  {loading ? (
                    <tr><td colSpan={5} className="text-center py-4">Loading audit logs...</td></tr>
                  ) : logs.length === 0 ? (
                    <tr><td colSpan={5} className="text-center py-4">No audit entries.</td></tr>
                  ) : (
                    logs.map((l) => {
                      const d = describeAudit(l);
                      return (
                        <tr key={l.id} style={{ cursor: "pointer" }} onClick={() => setSelectedEntry(l)}>
                          <td>
                            <div className="fw-semibold">{d.sentence}</div>
                            {d.details.length > 0 && (
                              <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>{d.details.join(" · ")}</div>
                            )}
                          </td>
                          <td>
                            <StatusChip tone={d.tone === "neutral" ? "neutral" : d.tone}>{d.label}</StatusChip>
                          </td>
                          <td>{l.actor_name || "The system"}</td>
                          <td>{d.where || "-"}</td>
                          <td className="tabular-nums" style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                            {d.when}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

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
          {/* Session Rules */}
          <div className="col-12 col-lg-4">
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

          {/* 2FA Rules */}
          <div className="col-12 col-lg-4">
            <form onSubmit={handleSaveMfaRules} className="pos-surface p-4 h-100 d-flex flex-column gap-3">
              <div className="d-flex justify-content-between align-items-center">
                <h2 className="h6 fw-bold mb-0">Two-Step (2FA) Rules</h2>
                {!mfaOwnerEditable && (
                  <span className="badge text-bg-secondary d-inline-flex align-items-center gap-1">
                    <FaLock size={10} /> Locked by Platform
                  </span>
                )}
              </div>
              <div>
                <label className="form-label small fw-semibold">Required For</label>
                <Select
                  disabled={!mfaOwnerEditable}
                  value={mfaRequiredFor}
                  onChange={(e) => setMfaRequiredFor(e.target.value)}
                  className="w-100"
                >
                  {(mfaPolicy?.levels || ["none", "owners", "managers", "back_office", "all"]).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="form-label small fw-semibold">Grace Period (days)</label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  disabled={!mfaOwnerEditable}
                  value={mfaGraceDays}
                  onChange={(e) => setMfaGraceDays(e.target.value)}
                  className="pos-input w-100 px-3 py-2"
                />
              </div>
              {mfaPolicy?.coverage && mfaPolicy.coverage.length > 0 && (
                <div className="small text-secondary">
                  Coverage: {mfaPolicy.coverage.filter((c) => c.mfa_enabled).length} /{" "}
                  {mfaPolicy.coverage.filter((c) => c.covered).length} covered staff enrolled.
                </div>
              )}
              <button
                type="submit"
                disabled={!mfaOwnerEditable || savingRule === "mfa"}
                className="pos-btn-primary py-2 mt-auto"
              >
                {savingRule === "mfa" ? "Saving..." : "Save 2FA Rules"}
              </button>
            </form>
          </div>

          {/* Terminal Rules */}
          <div className="col-12 col-lg-4">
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

      {/* Entry Proof Modal */}
      <Modal
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        title="Activity details"
        description={selectedEntry ? describeAudit(selectedEntry).sentence : undefined}
        size="lg"
      >
        {selectedEntry && (
          <div className="d-flex flex-column gap-3">
            <div className="row g-3">
              <div className="col-sm-6">
                <div className="fv-hint">When</div>
                <div className="fw-semibold">{describeAudit(selectedEntry).when}</div>
              </div>
              <div className="col-sm-6">
                <div className="fv-hint">Done by</div>
                <div className="fw-semibold">{selectedEntry.actor_name || "The system"}</div>
              </div>
              <div className="col-sm-6">
                <div className="fv-hint">Type</div>
                <div className="fw-semibold">{describeAudit(selectedEntry).label}</div>
              </div>
              <div className="col-sm-6">
                <div className="fv-hint">From</div>
                <div className="fw-semibold">{describeAudit(selectedEntry).where || "-"}</div>
              </div>
            </div>
            {describeAudit(selectedEntry).details.length > 0 && (
              <div className="pos-surface-muted p-3">
                <div className="fv-hint mb-1">Details</div>
                <ul className="mb-0 ps-3" style={{ fontSize: "0.9rem", lineHeight: 1.7 }}>
                  {describeAudit(selectedEntry).details.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={purgeConfirmOpen}
        title="Purge Expired Audit Entries"
        description="This permanently removes audit log entries older than the retention window (unless under legal hold)."
        confirmLabel="Purge Entries"
        danger
        requireConfirmText="PURGE"
        onCancel={() => setPurgeConfirmOpen(false)}
        onConfirm={() => void handlePurgeRetention()}
      />
    </div>
  );
}
