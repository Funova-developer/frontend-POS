"use client";

import { describeVerify, humanLines } from "../lib/format";

import { useCallback, useEffect, useState } from "react";
import { FaCheckCircle, FaDownload, FaHistory, FaLock } from "react-icons/fa";
import { useToast } from "../context/ToastContext";
import { platformUsersApi } from "../lib/api/platformUsersApi";
import { AuditHistoryEntry, ExportFormat } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import PageHeader from "./PageHeader";

export default function PlatformAuditView() {
  const toast = useToast();
  const [logs, setLogs] = useState<AuditHistoryEntry[]>([]);
  const [status, setStatus] = useState<Record<string, unknown> | null>(null);
  const [verifyRes, setVerifyRes] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [lRes, sRes] = await Promise.allSettled([
        platformUsersApi.listPlatformAudit({ limit: 50 }),
        platformUsersApi.getPlatformAuditStatus(),
      ]);
      if (lRes.status === "fulfilled") {
        setLogs(Array.isArray(lRes.value) ? lRes.value : lRes.value.data || lRes.value.items || []);
      }
      if (sRes.status === "fulfilled") setStatus(sRes.value);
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

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        badge="Platform Console"
        title="Platform Audit & Legal Hold"
        subtitle="Inspect cross-tenant audit ledger, verify hash chain integrity, and manage legal holds."
        icon={<FaHistory size={11} />}
      />

      <div className="pos-surface p-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <h2 className="h6 fw-bold mb-0">Platform Audit Log</h2>
          <div className="d-flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  const r = await platformUsersApi.verifyPlatformAudit();
                  setVerifyRes(describeVerify(r).headline);
                  toast.success("Platform audit chain verified");
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : "Verify failed.");
                }
              }}
              className="pos-btn-icon px-3 py-1 d-flex align-items-center gap-1"
              style={{ fontSize: "0.8rem" }}
            >
              <FaCheckCircle size={12} /> Verify Chain
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await platformUsersApi.setLegalHold({
                    enabled: true,
                    reason: "Compliance review",
                  });
                  toast.success("Legal hold updated");
                  await loadAll();
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : "Failed to update legal hold.");
                }
              }}
              className="pos-btn-icon px-3 py-1 d-flex align-items-center gap-1"
              style={{ fontSize: "0.8rem" }}
            >
              <FaLock size={11} /> Enable Legal Hold
            </button>
            {(["csv", "json"] as ExportFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => void platformUsersApi.exportPlatformAudit(fmt)}
                className="pos-btn-icon px-3 py-1 text-uppercase d-flex align-items-center gap-1"
                style={{ fontSize: "0.78rem" }}
              >
                <FaDownload size={11} /> {fmt}
              </button>
            ))}
          </div>
        </div>

        {status && (
          <div className="pos-surface-muted p-2 px-3 mb-3 small">
            <strong>Status</strong>
            <ul className="mb-0 mt-1 ps-3">
              {humanLines(status).map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        )}
        {verifyRes && (
          <div className="pos-surface-muted p-2 px-3 mb-3 small">
            <strong>Audit check:</strong> {verifyRes}
          </div>
        )}

        <div className="table-responsive">
          <table className="table pos-table align-middle mb-0">
            <thead>
              <tr style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                <th>Action</th>
                <th>Category</th>
                <th>Actor</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody style={{ fontSize: "0.84rem" }}>
              {loading ? (
                <tr><td colSpan={4} className="text-center py-4">Loading...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={4} className="text-center py-4">No platform audit entries.</td></tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="fw-semibold">{l.action}</td>
                    <td><code>{l.category || "—"}</code></td>
                    <td>{l.actor_name || l.target_name || "—"}</td>
                    <td className="small text-secondary">
                      {new Date(l.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
