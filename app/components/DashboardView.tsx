"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FaDesktop,
  FaHistory,
  FaKey,
  FaStore,
  FaUserPlus,
  FaUsers,
} from "react-icons/fa";
import { orgApi } from "../lib/api/orgApi";
import { AuditHistoryEntry, Outlet } from "../lib/api/types";
import { usersApi } from "../lib/api/usersApi";
import { NavPageId } from "../data/navData";

interface DashboardViewProps {
  onNavigate: (page: NavPageId) => void;
}

export default function DashboardView({ onNavigate }: DashboardViewProps) {
  const [loading, setLoading] = useState(true);
  const [usersCount, setUsersCount] = useState(0);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [devicesCount, setDevicesCount] = useState(0);
  const [sessionsCount, setSessionsCount] = useState(0);
  const [invitesCount, setInvitesCount] = useState(0);
  const [auditLogs, setAuditLogs] = useState<AuditHistoryEntry[]>([]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, oRes, dRes, sRes, iRes, aRes] = await Promise.allSettled([
        usersApi.listUsers({ limit: 100 }),
        orgApi.listOutlets(),
        orgApi.listDevices(),
        orgApi.listTenantSessions(),
        usersApi.listInvites({ status: "pending", limit: 100 }),
        orgApi.listAudit({ limit: 8 }),
      ]);

      if (uRes.status === "fulfilled") {
        const val = uRes.value;
        const list = Array.isArray(val) ? val : val.data || val.items || [];
        setUsersCount(
          Array.isArray(val) ? val.length : val.meta?.total ?? val.total ?? list.length
        );
      }
      if (oRes.status === "fulfilled") setOutlets(oRes.value);
      if (dRes.status === "fulfilled") setDevicesCount(dRes.value.length);
      if (sRes.status === "fulfilled") setSessionsCount(sRes.value.length);
      if (iRes.status === "fulfilled") {
        const val = iRes.value;
        const list = Array.isArray(val) ? val : val.data || val.items || [];
        setInvitesCount(
          Array.isArray(val) ? val.length : val.meta?.total ?? val.total ?? list.length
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

  const kpis = [
    {
      label: "Staff Users",
      value: usersCount,
      icon: <FaUsers size={15} />,
      page: "users" as NavPageId,
    },
    {
      label: "Outlets",
      value: outlets.length,
      icon: <FaStore size={15} />,
      page: "organization" as NavPageId,
    },
    {
      label: "POS Devices",
      value: devicesCount,
      icon: <FaDesktop size={15} />,
      page: "devices" as NavPageId,
    },
    {
      label: "Active Sessions",
      value: sessionsCount,
      icon: <FaKey size={15} />,
      page: "security" as NavPageId,
    },
    {
      label: "Pending Invites",
      value: invitesCount,
      icon: <FaUserPlus size={15} />,
      page: "invites" as NavPageId,
    },
  ];

  return (
    <div className="d-flex flex-column gap-4">
      {/* Live KPI Cards */}
      <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-3 row-cols-xl-5 g-3">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="col">
            <button
              type="button"
              onClick={() => onNavigate(kpi.page)}
              className="pos-surface pos-card-hover w-100 text-start p-3 h-100"
              style={{ cursor: "pointer" }}
            >
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                  {kpi.label}
                </span>
                <span
                  className="d-flex align-items-center justify-content-center rounded-3"
                  style={{
                    width: 30,
                    height: 30,
                    background: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  {kpi.icon}
                </span>
              </div>
              <div className="fs-4 fw-bold tabular-nums">
                {loading ? "…" : kpi.value}
              </div>
            </button>
          </div>
        ))}
      </div>

      {/* Live Outlets + Recent Audit Events */}
      <div className="row g-4">
        <div className="col-12 col-lg-5">
          <div className="pos-surface p-4 h-100">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="h6 fw-bold mb-0">Outlets</h2>
              <button
                type="button"
                onClick={() => onNavigate("organization")}
                className="btn btn-link p-0 border-0 text-decoration-none"
                style={{ fontSize: "0.8rem", color: "var(--accent)" }}
              >
                Manage →
              </button>
            </div>
            {outlets.length === 0 ? (
              <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                {loading ? "Loading outlets..." : "No outlets found."}
              </div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {outlets.slice(0, 6).map((o) => (
                  <div
                    key={o.id}
                    className="pos-surface-muted px-3 py-2 d-flex justify-content-between align-items-center"
                    style={{ fontSize: "0.84rem" }}
                  >
                    <div>
                      <div className="fw-semibold">{o.name}</div>
                      <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>
                        {o.code || o.id.slice(0, 8)}
                      </div>
                    </div>
                    <span
                      className="badge rounded-pill text-capitalize"
                      style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                    >
                      {o.status || "active"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="col-12 col-lg-7">
          <div className="pos-surface p-4 h-100">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="h6 fw-bold mb-0 d-flex align-items-center gap-2">
                <FaHistory size={13} style={{ color: "var(--accent)" }} />
                <span>Recent Audit Events</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("security")}
                className="btn btn-link p-0 border-0 text-decoration-none"
                style={{ fontSize: "0.8rem", color: "var(--accent)" }}
              >
                View all →
              </button>
            </div>

            {auditLogs.length === 0 ? (
              <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                {loading ? "Loading audit feed..." : "No recent audit events."}
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table pos-table align-middle mb-0" style={{ color: "var(--text-primary)" }}>
                  <thead>
                    <tr style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                      <th>Action</th>
                      <th>Actor</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody style={{ fontSize: "0.83rem" }}>
                    {auditLogs.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <div className="fw-semibold">{a.action}</div>
                          <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
                            {a.category || "identity"}
                          </div>
                        </td>
                        <td>{a.actor_name || a.target_name || "System"}</td>
                        <td className="tabular-nums" style={{ color: "var(--text-secondary)", fontSize: "0.76rem" }}>
                          {new Date(a.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
