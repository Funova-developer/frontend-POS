"use client";

import { useCallback, useEffect, useState } from "react";
import { FaCheckCircle, FaDownload, FaHistory, FaShieldAlt } from "react-icons/fa";
import { orgApi } from "../lib/api/orgApi";
import { AuditHistoryEntry, ExportFormat, UserSession } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";

export default function SecurityAndAuditView() {
  const [tab, setTab] = useState<"audit" | "sessions" | "policies">("audit");
  const [logs, setLogs] = useState<AuditHistoryEntry[]>([]);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [sessionPolicy, setSessionPolicy] = useState<Record<string, unknown> | null>(null);
  const [mfaPolicy, setMfaPolicy] = useState<Record<string, unknown> | null>(null);
  const [verifyResult, setVerifyResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, sRes, spRes, mpRes] = await Promise.allSettled([
        orgApi.listAudit({ limit: 30 }),
        orgApi.listTenantSessions(),
        orgApi.getSessionPolicy(),
        orgApi.getMfaPolicy(),
      ]);
      if (aRes.status === "fulfilled") setLogs(aRes.value);
      if (sRes.status === "fulfilled") setSessions(sRes.value);
      if (spRes.status === "fulfilled") setSessionPolicy(spRes.value);
      if (mpRes.status === "fulfilled") setMfaPolicy(mpRes.value);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(id);
  }, [loadAll]);

  const handleVerifyChain = async () => {
    try {
      const res = await orgApi.verifyAuditChain();
      setVerifyResult(JSON.stringify(res));
    } catch (err) {
      setVerifyResult(err instanceof ApiError ? err.message : "Verification failed.");
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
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
          <FaShieldAlt size={12} /> Security Policies
        </button>
      </div>

      {tab === "audit" && (
        <div className="pos-surface p-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <h2 className="h6 fw-bold mb-0">Tenant Audit Log</h2>
            <div className="d-flex gap-2">
              <button
                type="button"
                onClick={handleVerifyChain}
                className="pos-btn-icon px-3 py-1 d-flex align-items-center gap-1"
                style={{ fontSize: "0.8rem" }}
              >
                <FaCheckCircle size={12} /> Verify Chain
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
                        onClick={() => orgApi.exportAudit(fmt)}
                      >
                        {fmt}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {verifyResult && (
            <div className="pos-surface-muted p-2 px-3 mb-3" style={{ fontSize: "0.78rem" }}>
              <strong>Chain Verification:</strong> <code>{verifyResult}</code>
            </div>
          )}

          <div className="table-responsive">
            <table className="table pos-table align-middle mb-0" style={{ color: "var(--text-primary)" }}>
              <thead>
                <tr style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                  <th>Action</th>
                  <th>Category</th>
                  <th>Actor</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody style={{ fontSize: "0.84rem" }}>
                {loading ? (
                  <tr><td colSpan={4} className="text-center py-4">Loading audit logs...</td></tr>
                ) : logs.length === 0 ? (
                  <tr><td colSpan={4} className="text-center py-4">No audit entries.</td></tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l.id}>
                      <td className="fw-semibold">{l.action}</td>
                      <td><code>{l.category || "—"}</code></td>
                      <td>{l.actor_name || l.target_name || "—"}</td>
                      <td className="tabular-nums" style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                        {new Date(l.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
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
                    </div>
                    <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                      {s.ip_address || "—"} · {s.last_active_at || "Active"}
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
          <div className="col-12 col-lg-6">
            <div className="pos-surface p-4 h-100">
              <h2 className="h6 fw-bold mb-2">Session Policy</h2>
              <pre className="pos-surface-muted p-3 mb-0" style={{ fontSize: "0.76rem" }}>
                {JSON.stringify(sessionPolicy, null, 2)}
              </pre>
            </div>
          </div>
          <div className="col-12 col-lg-6">
            <div className="pos-surface p-4 h-100">
              <h2 className="h6 fw-bold mb-2">MFA Policy</h2>
              <pre className="pos-surface-muted p-3 mb-0" style={{ fontSize: "0.76rem" }}>
                {JSON.stringify(mfaPolicy, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
