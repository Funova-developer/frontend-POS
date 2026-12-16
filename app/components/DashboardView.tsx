"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FaArrowRight,
  FaDesktop,
  FaHistory,
  FaKey,
  FaPlus,
  FaShieldAlt,
  FaStore,
  FaSyncAlt,
  FaUserPlus,
  FaUsers,
} from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { NavPageId } from "../data/navData";
import { orgApi } from "../lib/api/orgApi";
import {
  AuditHistoryEntry,
  formatUserRoles,
  IdentityUser,
  Outlet,
} from "../lib/api/types";
import { usersApi } from "../lib/api/usersApi";

interface DashboardViewProps {
  onNavigate: (page: NavPageId) => void;
}

export default function DashboardView({ onNavigate }: DashboardViewProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<IdentityUser[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [devicesCount, setDevicesCount] = useState(0);
  const [sessionsCount, setSessionsCount] = useState(0);
  const [invitesCount, setInvitesCount] = useState(0);
  const [auditLogs, setAuditLogs] = useState<AuditHistoryEntry[]>([]);
  const [chartMode, setChartMode] = useState<"daily" | "weekly">("daily");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, oRes, dRes, sRes, iRes, aRes] = await Promise.allSettled([
        usersApi.listUsers({ limit: 50 }),
        orgApi.listOutlets(),
        orgApi.listDevices(),
        orgApi.listTenantSessions(),
        usersApi.listInvites({ status: "pending", limit: 100 }),
        orgApi.listAudit({ limit: 40 }),
      ]);

      if (uRes.status === "fulfilled") {
        const val = uRes.value;
        const list = Array.isArray(val) ? val : val.data || val.items || [];
        setUsers(list);
        setUsersTotal(
          Array.isArray(val)
            ? val.length
            : val.meta?.total ?? val.total ?? list.length
        );
      }
      if (oRes.status === "fulfilled") setOutlets(oRes.value);
      if (dRes.status === "fulfilled") setDevicesCount(dRes.value.length);
      if (sRes.status === "fulfilled") setSessionsCount(sRes.value.length);
      if (iRes.status === "fulfilled") {
        const val = iRes.value;
        const list = Array.isArray(val) ? val : val.data || val.items || [];
        setInvitesCount(
          Array.isArray(val)
            ? val.length
            : val.meta?.total ?? val.total ?? list.length
        );
      }
      if (aRes.status === "fulfilled") setAuditLogs(aRes.value);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => clearTimeout(id);
  }, [loadDashboard]);

  const chartBuckets = useMemo(() => {
    if (chartMode === "daily") {
      const labels = ["9 AM", "11 AM", "1 PM", "3 PM", "5 PM", "7 PM", "9 PM", "11 PM"];
      const counts = new Array(8).fill(0);
      auditLogs.forEach((log) => {
        const hr = new Date(log.created_at).getHours();
        const idx = Math.min(7, Math.max(0, Math.floor((hr - 8) / 2)));
        counts[idx] += 1;
      });
      const max = Math.max(1, ...counts);
      return labels.map((label, i) => ({
        label,
        count: counts[i],
        pct: Math.max(14, Math.round((counts[i] / max) * 100)),
      }));
    }
    const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const counts = new Array(7).fill(0);
    auditLogs.forEach((log) => {
      const day = new Date(log.created_at).getDay();
      const idx = day === 0 ? 6 : day - 1;
      counts[idx] += 1;
    });
    const max = Math.max(1, ...counts);
    return labels.map((label, i) => ({
      label,
      count: counts[i],
      pct: Math.max(14, Math.round((counts[i] / max) * 100)),
    }));
  }, [auditLogs, chartMode]);

  const roleBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    users.forEach((u) => {
      const label = formatUserRoles(u.roles) || "Unassigned";
      const primary = label.split(",")[0].trim();
      map.set(primary, (map.get(primary) || 0) + 1);
    });
    const total = Math.max(1, users.length);
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({
        name,
        count,
        pct: Math.round((count / total) * 100),
      }));
  }, [users]);

  const activeStaffCount = useMemo(
    () => users.filter((u) => u.status === "active").length,
    [users]
  );

  const kpis = [
    {
      label: "Total Staff",
      value: usersTotal,
      sub: `${activeStaffCount} active accounts`,
      icon: <FaUsers size={16} />,
      accent: "var(--accent)",
      page: "users" as NavPageId,
    },
    {
      label: "Outlets",
      value: outlets.length,
      sub: "Locations configured",
      icon: <FaStore size={16} />,
      accent: "#16a34a",
      page: "organization" as NavPageId,
    },
    {
      label: "POS Terminals",
      value: devicesCount,
      sub: `${sessionsCount} active session(s)`,
      icon: <FaDesktop size={16} />,
      accent: "var(--accent-amber)",
      page: "devices" as NavPageId,
    },
    {
      label: "Pending Invites",
      value: invitesCount,
      sub: `${auditLogs.length} recent audit events`,
      icon: <FaUserPlus size={16} />,
      accent: "#0d9488",
      page: "invites" as NavPageId,
    },
  ];

  return (
    <div className="d-flex flex-column gap-4">
      {/* Top Hero Welcome Strip */}
      <div
        className="pos-surface p-4 d-flex flex-wrap align-items-center justify-content-between gap-3"
        style={{
          background: "var(--bg-sidebar)",
          color: "#ffffff",
          borderColor: "var(--sidebar-border)",
        }}
      >
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <span
              className="badge rounded-pill px-2 py-1 fw-bold"
              style={{
                background: "rgba(245, 166, 35, 0.2)",
                color: "#f5a623",
                fontSize: "0.68rem",
                letterSpacing: "0.05em",
              }}
            >
              OPERATIONS LIVE
            </span>
            <span style={{ fontSize: "0.78rem", color: "var(--text-sidebar-muted)" }}>
              {outlets.length} outlets · {sessionsCount} live sessions
            </span>
          </div>
          <h1 className="h4 fw-bold mb-1">
            Welcome back, {user?.name?.split(" ")[0] || "Manager"}
          </h1>
          <div style={{ fontSize: "0.84rem", color: "var(--text-sidebar-muted)" }}>
            Monitor staff access, paired POS terminals, and real-time security audit events.
          </div>
        </div>

        <div className="d-flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="btn btn-sm px-3 py-2 d-inline-flex align-items-center gap-2 rounded-3"
            style={{
              background: "rgba(255,255,255,0.1)",
              color: "#ffffff",
              border: "1px solid rgba(255,255,255,0.2)",
              fontSize: "0.8rem",
            }}
          >
            <FaSyncAlt size={11} className={loading ? "fa-spin" : ""} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("users")}
            className="pos-btn-primary px-3 py-2 d-inline-flex align-items-center gap-2"
            style={{ fontSize: "0.82rem" }}
          >
            <FaPlus size={11} />
            <span>Add Staff</span>
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="row row-cols-1 row-cols-sm-2 row-cols-xl-4 g-3">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="col">
            <button
              type="button"
              onClick={() => onNavigate(kpi.page)}
              className="pos-surface pos-card-hover w-100 text-start p-3 p-md-4 h-100 d-flex flex-column justify-content-between"
              style={{
                cursor: "pointer",
                borderTop: `3px solid ${kpi.accent}`,
              }}
            >
              <div className="d-flex align-items-center justify-content-between mb-3">
                <span
                  className="fw-semibold"
                  style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}
                >
                  {kpi.label}
                </span>
                <span
                  className="d-flex align-items-center justify-content-center rounded-3"
                  style={{
                    width: 34,
                    height: 34,
                    background: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  {kpi.icon}
                </span>
              </div>
              <div>
                <div className="fs-3 fw-bold tabular-nums lh-1 mb-1">
                  {loading ? "…" : kpi.value}
                </div>
                <div
                  className="d-flex align-items-center justify-content-between"
                  style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}
                >
                  <span>{kpi.sub}</span>
                  <FaArrowRight size={10} style={{ color: "var(--accent)" }} />
                </div>
              </div>
            </button>
          </div>
        ))}
      </div>

      {/* Main Content Grid */}
      <div className="row g-4">
        {/* Left: Activity Chart + Audit Timeline */}
        <div className="col-12 col-xl-8 d-flex flex-column gap-4">
          <div className="pos-surface p-4">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
              <div>
                <div className="df-eyebrow mb-1">Activity Pulse</div>
                <h2 className="h6 fw-bold mb-0">Authentication &amp; Audit Events</h2>
              </div>
              <div className="df-seg-group">
                <button
                  type="button"
                  onClick={() => setChartMode("daily")}
                  className={`df-seg-btn ${chartMode === "daily" ? "active" : ""}`}
                >
                  Daily
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode("weekly")}
                  className={`df-seg-btn ${chartMode === "weekly" ? "active" : ""}`}
                >
                  Weekly
                </button>
              </div>
            </div>

            <div
              className="pos-surface-muted p-3 d-flex align-items-end justify-content-between gap-2 gap-md-3"
              style={{ height: 210 }}
            >
              {chartBuckets.map((b) => (
                <div
                  key={b.label}
                  className="d-flex flex-column align-items-center flex-grow-1 h-100 justify-content-end"
                >
                  {b.count > 0 && (
                    <span
                      className="tabular-nums fw-semibold mb-1"
                      style={{ fontSize: "0.7rem" }}
                    >
                      {b.count}
                    </span>
                  )}
                  <div
                    className="w-100 rounded-top-2 theme-transition"
                    style={{
                      maxWidth: 32,
                      height: `${b.pct}%`,
                      background:
                        b.count > 0 ? "var(--accent)" : "var(--border-color)",
                    }}
                    title={`${b.label}: ${b.count} events`}
                  />
                  <span
                    className="mt-2 text-nowrap"
                    style={{ fontSize: "0.7rem", color: "var(--text-secondary)" }}
                  >
                    {b.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Audit Activity */}
          <div className="pos-surface p-4">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="h6 fw-bold mb-0 d-flex align-items-center gap-2">
                <FaHistory size={13} style={{ color: "var(--accent)" }} />
                <span>Recent Security &amp; Staff Activity</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("security")}
                className="btn btn-link p-0 border-0 text-decoration-none fw-semibold"
                style={{ fontSize: "0.8rem", color: "var(--accent)" }}
              >
                View all →
              </button>
            </div>

            {auditLogs.length === 0 ? (
              <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                {loading ? "Loading activity..." : "No recent audit events."}
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table pos-table align-middle mb-0" style={{ color: "var(--text-primary)" }}>
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Actor</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody style={{ fontSize: "0.84rem" }}>
                    {auditLogs.slice(0, 6).map((log) => (
                      <tr key={log.id}>
                        <td>
                          <div className="fw-semibold">{log.action}</div>
                          <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
                            {log.category || "identity"}
                          </div>
                        </td>
                        <td>{log.actor_name || log.target_name || "System"}</td>
                        <td
                          className="tabular-nums"
                          style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}
                        >
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right: Role Mix + Outlets + Quick Actions */}
        <div className="col-12 col-xl-4 d-flex flex-column gap-4">
          <div className="pos-surface p-4">
            <div className="df-eyebrow mb-1">Team Breakdown</div>
            <h2 className="h6 fw-bold mb-3">Staff by Role</h2>
            <div className="d-flex flex-column gap-3">
              {roleBreakdown.length === 0 ? (
                <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                  No role assignments yet.
                </div>
              ) : (
                roleBreakdown.map((r) => (
                  <div key={r.name}>
                    <div
                      className="d-flex justify-content-between mb-1"
                      style={{ fontSize: "0.82rem" }}
                    >
                      <span className="fw-medium text-truncate">{r.name}</span>
                      <span className="fw-bold tabular-nums">
                        {r.count} ({r.pct}%)
                      </span>
                    </div>
                    <div
                      className="rounded-pill overflow-hidden"
                      style={{ height: 7, background: "var(--bg-surface-muted)" }}
                    >
                      <div
                        className="h-100 rounded-pill"
                        style={{ width: `${r.pct}%`, background: "var(--accent)" }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pos-surface p-4 flex-grow-1 d-flex flex-column justify-content-between gap-3">
            <div>
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div>
                  <div className="df-eyebrow mb-1">Locations</div>
                  <h2 className="h6 fw-bold mb-0">Active Outlets</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("organization")}
                  className="btn btn-link p-0 border-0 text-decoration-none fw-semibold"
                  style={{ fontSize: "0.8rem", color: "var(--accent)" }}
                >
                  Manage →
                </button>
              </div>
              <div className="d-flex flex-column gap-2">
                {outlets.slice(0, 4).map((o) => (
                  <div
                    key={o.id}
                    className="pos-surface-muted p-3 d-flex align-items-center justify-content-between gap-2"
                  >
                    <div className="text-truncate">
                      <div className="fw-semibold text-truncate" style={{ fontSize: "0.84rem" }}>
                        {o.name}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
                        {o.code || o.id.slice(0, 8)}
                      </div>
                    </div>
                    <span className="df-status-pill green flex-shrink-0">
                      {o.is_active === false ? "Inactive" : o.status || "Active"}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pos-surface-muted p-3 d-flex align-items-center justify-content-between gap-2">
              <div className="d-flex align-items-center gap-2">
                <FaShieldAlt size={16} style={{ color: "var(--accent)" }} />
                <div style={{ fontSize: "0.8rem" }}>
                  <div className="fw-semibold">Security &amp; Sessions</div>
                  <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
                    {sessionsCount} active · {devicesCount} devices
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("devices")}
                className="pos-btn-icon px-2 py-1 d-inline-flex align-items-center gap-1"
                style={{ fontSize: "0.75rem" }}
              >
                <FaKey size={10} /> Pair
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
