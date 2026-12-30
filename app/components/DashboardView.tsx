"use client";

import { AuditTone, describeAudit } from "../lib/auditText";
import { timeAgo } from "../lib/format";
import { useCallback, useEffect, useState } from "react";
import {
  FaArrowRight,
  FaCheckCircle,
  FaDesktop,
  FaEnvelopeOpenText,
  FaExclamationTriangle,
  FaHistory,
  FaLock,
  FaShieldAlt,
  FaSyncAlt,
  FaUserCheck,
  FaUsers,
} from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { NavPageId } from "../data/navData";
import { ApiError } from "../lib/apiClient";
import { orgApi } from "../lib/api/orgApi";
import {
  AuditHistoryEntry,
  AuditStatusResponse,
  MfaPolicyResponse,
  PaginatedResponse,
} from "../lib/api/types";
import { usersApi } from "../lib/api/usersApi";
import {
  PosTerminalIllustration,
} from "./PosIllustrations";
import TodaySales from "./dashboard/TodaySales";

interface DashboardViewProps {
  onNavigate: (page: NavPageId) => void;
}

interface CardState<T> {
  loading: boolean;
  error: string | null;
  data: T | null;
}

interface PeopleCounts {
  active: number;
  disabled: number;
  locked: number;
}

interface TerminalSummary {
  online: number;
  totalActive: number;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function extractTotal<T>(res: PaginatedResponse<T> | T[]): number {
  if (Array.isArray(res)) return res.length;
  if (typeof res.meta?.total === "number") return res.meta.total;
  return (res.data || res.items || []).length;
}

const TONE_STYLE: Record<AuditTone, { bg: string; fg: string }> = {
  success: { bg: "var(--fv-green-100)", fg: "var(--fv-green-800)" },
  info: { bg: "var(--fv-blue-soft)", fg: "var(--fv-blue)" },
  warning: { bg: "var(--fv-amber-soft)", fg: "var(--fv-amber)" },
  danger: { bg: "var(--fv-red-soft)", fg: "var(--fv-red)" },
  neutral: { bg: "var(--bg-surface-muted)", fg: "var(--text-secondary)" },
};

function formatLocalDateTime(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCheckpoint(checkpoint: AuditStatusResponse["last_checkpoint"]): string {
  if (!checkpoint) return "None yet";
  if (typeof checkpoint === "string") return formatLocalDateTime(checkpoint);
  if (checkpoint.taken_at ?? checkpoint.created_at) return formatLocalDateTime((checkpoint.taken_at ?? checkpoint.created_at) as string);
  if (typeof checkpoint.seq === "number") return `Seq #${checkpoint.seq}`;
  return "Recorded";
}

function formatMfaPolicy(effective: MfaPolicyResponse["effective"]): string | null {
  if (!effective) return null;
  if (typeof effective === "string") return effective;
  const level = effective.required_for || "off";
  if (typeof effective.grace_days === "number" && effective.grace_days > 0) {
    return `${level} · ${effective.grace_days}d grace`;
  }
  return level;
}

function CardErrorBox({
  message,
  onRetry,
  dark = false,
}: {
  message: string;
  onRetry: () => void;
  dark?: boolean;
}) {
  return (
    <div
      className="p-3 rounded-3 d-flex flex-column gap-2 my-1"
      style={{
        background: dark ? "rgba(255,255,255,0.08)" : "var(--bg-surface-muted)",
      }}
    >
      <div
        className={`d-flex align-items-start gap-2 ${dark ? "text-warning" : "text-danger"}`}
        style={{ fontSize: "0.8rem" }}
      >
        <FaExclamationTriangle className="mt-1 flex-shrink-0" size={13} />
        <span>{message}</span>
      </div>
      <div>
        <button
          type="button"
          onClick={onRetry}
          className="pos-btn-icon px-3 py-1 d-inline-flex align-items-center gap-1"
          style={{ fontSize: "0.76rem" }}
        >
          <FaSyncAlt size={10} /> Retry
        </button>
      </div>
    </div>
  );
}

function CardLoadingBox({
  label = "Loading...",
  dark = false,
}: {
  label?: string;
  dark?: boolean;
}) {
  return (
    <div
      className="d-flex align-items-center gap-2 py-4"
      style={{
        fontSize: "0.83rem",
        color: dark ? "rgba(255,255,255,0.75)" : "var(--text-secondary)",
      }}
    >
      <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

function DonutProgress({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 40;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div className="position-relative d-inline-flex align-items-center justify-content-center flex-shrink-0">
      <svg width="104" height="104" viewBox="0 0 104 104">
        <defs>
          <linearGradient id="mfaDonutGrad" x1="0" y1="0" x2="104" y2="104" gradientUnits="userSpaceOnUse">
            <stop style={{ stopColor: "var(--hero-from)" }} />
            <stop offset="1" style={{ stopColor: "var(--hero-to)" }} />
          </linearGradient>
        </defs>
        <circle
          cx="52"
          cy="52"
          r={r}
          fill="none"
          stroke="var(--bg-surface-muted)"
          strokeWidth="10"
        />
        <circle
          cx="52"
          cy="52"
          r={r}
          fill="none"
          stroke="url(#mfaDonutGrad)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform="rotate(-90 52 52)"
          style={{ transition: "stroke-dashoffset 0.45s ease" }}
        />
      </svg>
      <span
        className="position-absolute fw-bold tabular-nums"
        style={{ fontSize: "1.1rem", color: "var(--text-primary)" }}
      >
        {clamped}%
      </span>
    </div>
  );
}

export default function DashboardView({ onNavigate }: DashboardViewProps) {
  const { user, canAnywhere, hasPerm } = useAuth();
  const checkPerm = typeof canAnywhere === "function" ? canAnywhere : hasPerm;

  const canPeople = checkPerm("user.view");
  const canDevices = checkPerm("device.view");
  const canAudit = checkPerm("audit.view");
  const hasAnyCard = canPeople || canDevices || canAudit;

  const [peopleCard, setPeopleCard] = useState<CardState<PeopleCounts>>({
    loading: false,
    error: null,
    data: null,
  });
  const [invitesCard, setInvitesCard] = useState<CardState<number>>({
    loading: false,
    error: null,
    data: null,
  });
  const [terminalsCard, setTerminalsCard] = useState<CardState<TerminalSummary>>({
    loading: false,
    error: null,
    data: null,
  });
  const [mfaCard, setMfaCard] = useState<CardState<MfaPolicyResponse>>({
    loading: false,
    error: null,
    data: null,
  });
  const [auditHealthCard, setAuditHealthCard] = useState<CardState<AuditStatusResponse>>({
    loading: false,
    error: null,
    data: null,
  });
  const [recentActivityCard, setRecentActivityCard] = useState<CardState<AuditHistoryEntry[]>>({
    loading: false,
    error: null,
    data: null,
  });

  const loadPeople = useCallback(async () => {
    setPeopleCard((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const [activeRes, disabledRes, lockedRes] = await Promise.all([
        usersApi.listUsers({ status: "active", limit: 1 }),
        usersApi.listUsers({ status: "disabled", limit: 1 }),
        usersApi.listUsers({ status: "locked", limit: 1 }),
      ]);
      setPeopleCard({
        loading: false,
        error: null,
        data: {
          active: extractTotal(activeRes),
          disabled: extractTotal(disabledRes),
          locked: extractTotal(lockedRes),
        },
      });
    } catch (err) {
      setPeopleCard((prev) => ({
        ...prev,
        loading: false,
        error: getErrorMessage(err, "Failed to load people counts."),
      }));
    }
  }, []);

  const loadInvites = useCallback(async () => {
    setInvitesCard((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const res = await usersApi.listInvites({ status: "pending", limit: 1 });
      setInvitesCard({
        loading: false,
        error: null,
        data: extractTotal(res),
      });
    } catch (err) {
      setInvitesCard((prev) => ({
        ...prev,
        loading: false,
        error: getErrorMessage(err, "Failed to load pending invitations."),
      }));
    }
  }, []);

  const loadTerminals = useCallback(async () => {
    setTerminalsCard((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const devices = await orgApi.listDevices({ status: "active", limit: 100 });
      const online = devices.filter((d) => d.online === true).length;
      setTerminalsCard({
        loading: false,
        error: null,
        data: {
          online,
          totalActive: devices.length,
        },
      });
    } catch (err) {
      setTerminalsCard((prev) => ({
        ...prev,
        loading: false,
        error: getErrorMessage(err, "Failed to load active terminals."),
      }));
    }
  }, []);

  const loadMfaCoverage = useCallback(async () => {
    setMfaCard((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const policy = await orgApi.getMfaPolicy();
      setMfaCard({
        loading: false,
        error: null,
        data: policy,
      });
    } catch (err) {
      setMfaCard((prev) => ({
        ...prev,
        loading: false,
        error: getErrorMessage(err, "Failed to load two-step coverage."),
      }));
    }
  }, []);

  const loadAuditHealth = useCallback(async () => {
    setAuditHealthCard((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const status = await orgApi.getAuditStatus();
      setAuditHealthCard({
        loading: false,
        error: null,
        data: status,
      });
    } catch (err) {
      setAuditHealthCard((prev) => ({
        ...prev,
        loading: false,
        error: getErrorMessage(err, "Failed to load audit chain status."),
      }));
    }
  }, []);

  const loadRecentActivity = useCallback(async () => {
    setRecentActivityCard((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const entries = await orgApi.listAudit({ limit: 8 });
      setRecentActivityCard({
        loading: false,
        error: null,
        data: entries,
      });
    } catch (err) {
      setRecentActivityCard((prev) => ({
        ...prev,
        loading: false,
        error: getErrorMessage(err, "Failed to load recent activity."),
      }));
    }
  }, []);

  useEffect(() => {
    if (canPeople) {
      loadPeople();
      loadInvites();
      loadMfaCoverage();
    }
  }, [canPeople, loadPeople, loadInvites, loadMfaCoverage]);

  useEffect(() => {
    if (canDevices) {
      loadTerminals();
    }
  }, [canDevices, loadTerminals]);

  useEffect(() => {
    if (canAudit) {
      loadAuditHealth();
      loadRecentActivity();
    }
  }, [canAudit, loadAuditHealth, loadRecentActivity]);

  const handleRefreshAll = () => {
    if (canPeople) {
      loadPeople();
      loadInvites();
      loadMfaCoverage();
    }
    if (canDevices) {
      loadTerminals();
    }
    if (canAudit) {
      loadAuditHealth();
      loadRecentActivity();
    }
  };

  const anyLoading =
    peopleCard.loading ||
    invitesCard.loading ||
    terminalsCard.loading ||
    mfaCard.loading ||
    auditHealthCard.loading ||
    recentActivityCard.loading;

  const mfaPolicyLabel = formatMfaPolicy(mfaCard.data?.effective);
  const coverageList = mfaCard.data?.coverage || [];
  const coveredList = coverageList.filter((item) => item.covered);
  const coveredEnabledCount = coveredList.filter((item) => item.mfa_enabled).length;
  const totalEnabledCount = coverageList.filter((item) => item.mfa_enabled).length;
  const mfaProgressPct =
    coveredList.length > 0 ? Math.round((coveredEnabledCount / coveredList.length) * 100) : 100;
  const auditCheckFailed = auditHealthCard.data?.last_check?.ok === false;
  const legalHoldOn = auditHealthCard.data?.legal_hold?.on === true;

  return (
    <div className="d-flex flex-column gap-4">
      {/* Purple Gradient Welcome Hero Banner */}
      <div
        className="rounded-4 p-4 p-md-4 position-relative overflow-hidden text-white"
        style={{
          background: "var(--hero-fill)",
          color: "var(--hero-text)",
          boxShadow: "0 12px 30px color-mix(in srgb, var(--hero-to) 35%, transparent)",
        }}
      >
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div style={{ maxWidth: 620 }}>
            <h2 className="fw-bold mb-1" style={{ fontSize: "1.65rem", letterSpacing: "-0.02em" }}>
              Welcome back, {user?.name || "Team Member"}!
            </h2>
            <p className="mb-3" style={{ fontSize: "0.92rem", color: "rgba(255,255,255,0.86)" }}>
              Here&apos;s what&apos;s happening with your organization today.
            </p>
            <div className="d-flex flex-wrap align-items-center gap-2">
              {hasAnyCard && (
                <button
                  type="button"
                  onClick={handleRefreshAll}
                  disabled={anyLoading}
                  className="btn btn-sm px-3 py-2 fw-semibold d-inline-flex align-items-center gap-2 border-0"
                  style={{
                    backgroundColor: "rgba(255,255,255,0.18)",
                    color: "#ffffff",
                    borderRadius: 10,
                    backdropFilter: "blur(6px)",
                  }}
                >
                  <FaSyncAlt size={11} className={anyLoading ? "fa-spin" : ""} />
                  <span>Refresh</span>
                </button>
              )}
              {canPeople && (
                <button
                  type="button"
                  onClick={() => onNavigate("users")}
                  className="btn btn-sm px-3 py-2 fw-semibold d-inline-flex align-items-center gap-2 border-0"
                  style={{
                    backgroundColor: "#ffffff",
                    color: "var(--hero-to)",
                    borderRadius: 10,
                  }}
                >
                  <FaUsers size={12} />
                  <span>Manage Staff</span>
                </button>
              )}
              {!hasAnyCard && (
                <button
                  type="button"
                  onClick={() => onNavigate("profile")}
                  className="btn btn-sm px-3 py-2 fw-semibold d-inline-flex align-items-center gap-2 border-0"
                  style={{
                    backgroundColor: "#ffffff",
                    color: "var(--hero-to)",
                    borderRadius: 10,
                  }}
                >
                  <FaUserCheck size={12} />
                  <span>Open My Profile</span>
                </button>
              )}
            </div>
          </div>

          <div className="d-none d-md-block flex-shrink-0">
            <PosTerminalIllustration size={128} />
          </div>
        </div>
      </div>

      {/* Empty permission state for minimal-role users */}
      {!hasAnyCard && (
        <div className="pos-surface p-4">
          <div className="d-flex flex-column flex-md-row align-items-start align-items-md-center justify-content-between gap-3">
            <div>
              <h5 className="fw-bold mb-1">Your Workspace is Ready</h5>
              <p className="mb-0" style={{ fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                You can review your profile details, update your PIN or password, and manage your signed-in devices from your account page.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("profile")}
              className="pos-btn-primary px-3 py-2 d-inline-flex align-items-center gap-2 flex-shrink-0"
            >
              <span>Go to My Profile</span>
              <FaArrowRight size={12} />
            </button>
          </div>
        </div>
      )}

      {canAnywhere("report.view") && <TodaySales />}

      {/* Row 1: 4-Column KPI Strip */}
      {hasAnyCard && (
        <div className="row g-3">
          {/* 1. Active Staff (user.view) */}
          {canPeople && (
            <div className="col-12 col-sm-6 col-xl-3">
              <div
                className="pos-surface pos-card-hover p-3 h-100 d-flex flex-column justify-content-between"
                style={{ cursor: "pointer" }}
                onClick={() => onNavigate("users")}
              >
                {peopleCard.loading ? (
                  <CardLoadingBox label="Loading staff..." />
                ) : peopleCard.error ? (
                  <CardErrorBox message={peopleCard.error} onRetry={loadPeople} />
                ) : (
                  <div className="d-flex align-items-center gap-3">
                    <div
                      className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                      style={{
                        width: 46,
                        height: 46,
                        backgroundColor: "var(--brand-soft)",
                        color: "var(--brand-ink)",
                      }}
                    >
                      <FaUsers size={19} />
                    </div>
                    <div className="min-w-0 flex-grow-1">
                      <div className="d-flex align-items-center justify-content-between gap-2">
                        <span className="fw-bold tabular-nums" style={{ fontSize: "1.7rem", lineHeight: 1.1 }}>
                          {peopleCard.data?.active ?? 0}
                        </span>
                        <span
                          className="badge rounded-pill px-2 py-1"
                          style={{
                            backgroundColor: "rgba(16, 185, 129, 0.12)",
                            color: "#059669",
                            fontSize: "0.68rem",
                          }}
                        >
                          Active
                        </span>
                      </div>
                      <div className="fw-medium" style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                        Active Staff
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
                        Disabled: {peopleCard.data?.disabled ?? 0} · Locked: {peopleCard.data?.locked ?? 0}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. Pending Invites (user.view) */}
          {canPeople && (
            <div className="col-12 col-sm-6 col-xl-3">
              <div
                className="pos-surface pos-card-hover p-3 h-100 d-flex flex-column justify-content-between"
                style={{ cursor: "pointer" }}
                onClick={() => onNavigate("invites")}
              >
                {invitesCard.loading ? (
                  <CardLoadingBox label="Loading invites..." />
                ) : invitesCard.error ? (
                  <CardErrorBox message={invitesCard.error} onRetry={loadInvites} />
                ) : (
                  <div className="d-flex align-items-center gap-3">
                    <div
                      className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                      style={{
                        width: 46,
                        height: 46,
                        backgroundColor: "rgba(245, 158, 11, 0.14)",
                        color: "#d97706",
                      }}
                    >
                      <FaEnvelopeOpenText size={18} />
                    </div>
                    <div className="min-w-0 flex-grow-1">
                      <div className="d-flex align-items-center justify-content-between gap-2">
                        <span className="fw-bold tabular-nums" style={{ fontSize: "1.7rem", lineHeight: 1.1 }}>
                          {invitesCard.data ?? 0}
                        </span>
                        <span
                          className="badge rounded-pill px-2 py-1"
                          style={{
                            backgroundColor: "rgba(245, 158, 11, 0.14)",
                            color: "#b45309",
                            fontSize: "0.68rem",
                          }}
                        >
                          Pending
                        </span>
                      </div>
                      <div className="fw-medium" style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                        Pending Invites
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
                        7-day invite links
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 3. Online POS (device.view) */}
          {canDevices && (
            <div className="col-12 col-sm-6 col-xl-3">
              <div
                className="pos-surface pos-card-hover p-3 h-100 d-flex flex-column justify-content-between"
                style={{ cursor: "pointer" }}
                onClick={() => onNavigate("devices")}
              >
                {terminalsCard.loading ? (
                  <CardLoadingBox label="Loading terminals..." />
                ) : terminalsCard.error ? (
                  <CardErrorBox message={terminalsCard.error} onRetry={loadTerminals} />
                ) : (
                  <div className="d-flex align-items-center gap-3">
                    <div
                      className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                      style={{
                        width: 46,
                        height: 46,
                        backgroundColor: "rgba(59, 130, 246, 0.12)",
                        color: "#2563eb",
                      }}
                    >
                      <FaDesktop size={18} />
                    </div>
                    <div className="min-w-0 flex-grow-1">
                      <div className="d-flex align-items-center justify-content-between gap-2">
                        <span className="fw-bold tabular-nums" style={{ fontSize: "1.7rem", lineHeight: 1.1 }}>
                          {terminalsCard.data?.online ?? 0}
                        </span>
                        <span
                          className="badge rounded-pill px-2 py-1"
                          style={{
                            backgroundColor: "rgba(59, 130, 246, 0.12)",
                            color: "#2563eb",
                            fontSize: "0.68rem",
                          }}
                        >
                          {terminalsCard.data?.totalActive ?? 0} active
                        </span>
                      </div>
                      <div className="fw-medium" style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                        Online POS
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
                        Paired counter terminals
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 4. Audit Log Sequence (audit.view) */}
          {canAudit && (
            <div className="col-12 col-sm-6 col-xl-3">
              <div
                className="pos-surface pos-card-hover p-3 h-100 d-flex flex-column justify-content-between"
                style={{ cursor: "pointer" }}
                onClick={() => onNavigate("security")}
              >
                {auditHealthCard.loading ? (
                  <CardLoadingBox label="Loading audit..." />
                ) : auditHealthCard.error ? (
                  <CardErrorBox message={auditHealthCard.error} onRetry={loadAuditHealth} />
                ) : (
                  <div className="d-flex align-items-center gap-3">
                    <div
                      className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                      style={{
                        width: 46,
                        height: 46,
                        backgroundColor: "rgba(16, 185, 129, 0.12)",
                        color: "#059669",
                      }}
                    >
                      <FaShieldAlt size={18} />
                    </div>
                    <div className="min-w-0 flex-grow-1">
                      <div className="d-flex align-items-center justify-content-between gap-2">
                        <span className="fw-bold tabular-nums" style={{ fontSize: "1.7rem", lineHeight: 1.1 }}>
                          #{auditHealthCard.data?.head_seq ?? auditHealthCard.data?.entries_in_live_log ?? 0}
                        </span>
                        <span
                          className="badge rounded-pill px-2 py-1"
                          style={{
                            backgroundColor: auditCheckFailed
                              ? "rgba(220, 53, 69, 0.12)"
                              : "rgba(16, 185, 129, 0.12)",
                            color: auditCheckFailed ? "#dc3545" : "#059669",
                            fontSize: "0.68rem",
                          }}
                        >
                          {auditCheckFailed ? "Alert" : "Chain OK"}
                        </span>
                      </div>
                      <div className="fw-medium" style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                        Audit Head Seq
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
                        Live entries: {auditHealthCard.data?.entries_in_live_log ?? 0}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Row 2: 3-Column Bento Grid matching reference image */}
      {hasAnyCard && (
        <div className="row g-3">
          {/* Card 1: Two-Step Coverage with Circular Donut Ring */}
          {canPeople && (
            <div className="col-12 col-lg-4">
              <div className="pos-surface pos-card-hover p-4 h-100 d-flex flex-column justify-content-between">
                <div>
                  <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                    <span style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }} className="fw-medium">
                      Two-Step Coverage
                    </span>
                    <div
                      className="rounded-3 d-flex align-items-center justify-content-center"
                      style={{
                        width: 28,
                        height: 28,
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      <FaLock size={12} />
                    </div>
                  </div>
                  <h5 className="fw-bold mb-3" style={{ fontSize: "1.05rem" }}>
                    {mfaPolicyLabel ? `Policy: ${mfaPolicyLabel}` : "2FA Policy Requirement"}
                  </h5>

                  {mfaCard.loading ? (
                    <CardLoadingBox label="Loading 2FA coverage..." />
                  ) : mfaCard.error ? (
                    <CardErrorBox message={mfaCard.error} onRetry={loadMfaCoverage} />
                  ) : (
                    <div className="d-flex align-items-center gap-3 my-2">
                      <DonutProgress percent={mfaProgressPct} />
                      <div>
                        <div className="fw-bold tabular-nums" style={{ fontSize: "1.05rem" }}>
                          {coveredEnabledCount} / {coveredList.length}
                        </div>
                        <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                          Required staff with 2FA enabled
                        </div>
                        <div className="mt-1" style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                          Total enrolled: {totalEnabledCount} of {coverageList.length}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-3 mt-3">
                  <button
                    type="button"
                    onClick={() => onNavigate("security")}
                    className="pos-btn-icon w-100 py-2 d-inline-flex align-items-center justify-content-center gap-2"
                    style={{ fontSize: "0.82rem" }}
                  >
                    <span>View Details</span>
                    <FaArrowRight size={10} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Card 2: Recent Activity Timeline Feed */}
          {canAudit && (
            <div className="col-12 col-lg-5">
              <div className="pos-surface pos-card-hover p-4 h-100 d-flex flex-column justify-content-between">
                <div>
                  <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
                    <h5 className="fw-bold mb-0 d-flex align-items-center gap-2" style={{ fontSize: "1.05rem" }}>
                      <FaHistory size={14} style={{ color: "var(--accent)" }} />
                      <span>Recent Activity</span>
                    </h5>
                    <button
                      type="button"
                      onClick={() => onNavigate("security")}
                      className="btn btn-link p-0 text-decoration-none fw-semibold d-inline-flex align-items-center gap-1"
                      style={{ color: "var(--accent)", fontSize: "0.8rem" }}
                    >
                      <span>See all</span>
                      <FaArrowRight size={10} />
                    </button>
                  </div>

                  {recentActivityCard.loading ? (
                    <CardLoadingBox label="Loading latest audit events..." />
                  ) : recentActivityCard.error ? (
                    <CardErrorBox message={recentActivityCard.error} onRetry={loadRecentActivity} />
                  ) : !recentActivityCard.data || recentActivityCard.data.length === 0 ? (
                    <div className="text-center py-4" style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                      No recent audit events recorded.
                    </div>
                  ) : (
                    <div className="d-flex flex-column gap-3">
                      {recentActivityCard.data.slice(0, 5).map((item) => {
                        const described = describeAudit(item);
                        const tone = TONE_STYLE[described.tone];
                        return (
                          <div key={item.id} className="d-flex align-items-start gap-3">
                            <div
                              className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 mt-1"
                              style={{
                                width: 32,
                                height: 32,
                                backgroundColor: tone.bg,
                                color: tone.fg,
                              }}
                            >
                              <FaCheckCircle size={13} />
                            </div>
                            <div className="min-w-0 flex-grow-1">
                              <div className="d-flex flex-wrap align-items-center justify-content-between gap-1">
                                <span className="fw-semibold" style={{ fontSize: "0.84rem" }}>
                                  {described.sentence}
                                </span>
                                <span
                                  className="tabular-nums flex-shrink-0"
                                  style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}
                                >
                                  {timeAgo(item.created_at)}
                                </span>
                              </div>
                              <div className="text-truncate" style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                                {described.details.length > 0 ? described.details.join(" · ") : described.label}
                                {described.where ? ` · ${described.where}` : ""}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Card 3: Audit log protection */}
          {canAudit && (
            <div className="col-12 col-lg-3">
              <div
                className="rounded-4 p-4 h-100 d-flex flex-column justify-content-between text-white position-relative overflow-hidden"
                style={{
                  background: auditCheckFailed
                    ? "linear-gradient(155deg, #450a0a 0%, #7f1d1d 100%)"
                    : "var(--hero-fill)",
                  boxShadow: "var(--shadow-md)",
                }}
              >
                <div>
                  <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                    <h5 className="fw-bold mb-0" style={{ fontSize: "1.05rem" }}>
                      Audit Integrity
                    </h5>
                    <span
                      className="badge rounded-pill px-2 py-1"
                      style={{
                        backgroundColor: auditCheckFailed
                          ? "rgba(248, 113, 113, 0.25)"
                          : "rgba(52, 211, 153, 0.2)",
                        color: auditCheckFailed ? "#fecaca" : "#6ee7b7",
                        fontSize: "0.68rem",
                      }}
                    >
                      {auditCheckFailed ? "Problem found" : auditHealthCard.data?.last_check ? "Checked" : "Protected"}
                    </span>
                  </div>

                  {auditHealthCard.loading ? (
                    <CardLoadingBox label="Checking chain..." dark />
                  ) : auditHealthCard.error ? (
                    <CardErrorBox message={auditHealthCard.error} onRetry={loadAuditHealth} dark />
                  ) : (
                    <>
                      <p className="mb-2" style={{ fontSize: "0.84rem", color: "rgba(255,255,255,0.86)", lineHeight: 1.5 }}>
                        Every important action is written to a protected log that cannot be changed without leaving a trace.
                      </p>
                      <ul className="list-unstyled mb-3 d-grid gap-1" style={{ fontSize: "0.8rem", color: "rgba(255,255,255,0.78)" }}>
                        <li>
                          Last check: <strong>{formatCheckpoint(auditHealthCard.data?.last_checkpoint)}</strong>
                        </li>
                        <li>
                          Records kept on hold: <strong>{legalHoldOn ? "Yes, nothing will be deleted" : "No"}</strong>
                        </li>
                      </ul>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate("security")}
                  className="btn w-100 py-2 fw-semibold d-inline-flex align-items-center justify-content-center gap-2 border-0 mt-2"
                  style={{
                    background: "var(--btn-primary-fill)",
                    color: "var(--btn-primary-text)",
                    borderRadius: 10,
                    fontSize: "0.84rem",
                  }}
                >
                  <span>Open audit log</span>
                  <FaArrowRight size={11} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
