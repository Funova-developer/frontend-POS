"use client";

import { useCallback, useEffect, useState } from "react";
import { FaBan, FaDesktop, FaPause, FaPlay, FaPlus, FaTrash } from "react-icons/fa";
import { orgApi } from "../lib/api/orgApi";
import { Outlet, PairingCode, PosDevice } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";

export default function DevicesView() {
  const [devices, setDevices] = useState<PosDevice[]>([]);
  const [pairingCodes, setPairingCodes] = useState<PairingCode[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [selectedOutletId, setSelectedOutletId] = useState("");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const notify = (type: "ok" | "err", text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 3500);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, pRes, oRes] = await Promise.allSettled([
        orgApi.listDevices(),
        orgApi.listPairingCodes(),
        orgApi.listOutlets(),
      ]);
      if (dRes.status === "fulfilled") setDevices(dRes.value);
      if (pRes.status === "fulfilled") setPairingCodes(pRes.value);
      if (oRes.status === "fulfilled") setOutlets(oRes.value);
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

  const handleGeneratePairing = async () => {
    try {
      await orgApi.createPairingCode({
        outlet_id: selectedOutletId || undefined,
      });
      notify("ok", "Pairing code generated.");
      await loadAll();
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Could not generate pairing code.");
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      {feedback && (
        <div
          className={`alert ${feedback.type === "ok" ? "alert-success" : "alert-danger"} py-2 px-3 mb-0`}
          style={{ fontSize: "0.84rem" }}
        >
          {feedback.text}
        </div>
      )}

      {/* Registered Devices */}
      <div className="pos-surface p-4">
        <h2 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
          <FaDesktop size={14} style={{ color: "var(--accent)" }} />
          <span>Registered POS Devices ({devices.length})</span>
        </h2>

        <div className="table-responsive">
          <table className="table pos-table align-middle mb-0" style={{ color: "var(--text-primary)" }}>
            <thead>
              <tr style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                <th>Device</th>
                <th>Outlet</th>
                <th>Status</th>
                <th>Last Seen</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody style={{ fontSize: "0.85rem" }}>
              {loading ? (
                <tr><td colSpan={5} className="text-center py-4">Loading devices...</td></tr>
              ) : devices.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-4">No registered devices.</td></tr>
              ) : (
                devices.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <div className="fw-semibold">{d.name}</div>
                      <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>
                        {d.ip_address || d.device_type || d.id.slice(0, 8)}
                      </div>
                    </td>
                    <td>{d.outlet_name || d.outlet_id || "—"}</td>
                    <td>
                      <span className="badge rounded-pill text-capitalize" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                        {d.status}
                      </span>
                    </td>
                    <td style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                      {d.last_seen_at ? new Date(d.last_seen_at).toLocaleString() : "—"}
                    </td>
                    <td className="text-end">
                      <div className="d-inline-flex gap-2">
                        {d.status === "suspended" ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await orgApi.resumeDevice(d.id);
                              notify("ok", "Device resumed.");
                              await loadAll();
                            }}
                            className="pos-btn-icon px-2 py-1 d-inline-flex align-items-center gap-1"
                            style={{ fontSize: "0.76rem" }}
                          >
                            <FaPlay size={10} /> Resume
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              await orgApi.suspendDevice(d.id);
                              notify("ok", "Device suspended.");
                              await loadAll();
                            }}
                            className="pos-btn-icon px-2 py-1 d-inline-flex align-items-center gap-1"
                            style={{ fontSize: "0.76rem" }}
                          >
                            <FaPause size={10} /> Suspend
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await orgApi.revokeDevice(d.id);
                            notify("ok", "Device revoked.");
                            await loadAll();
                          }}
                          className="pos-btn-icon px-2 py-1 text-danger d-inline-flex align-items-center gap-1"
                          style={{ fontSize: "0.76rem" }}
                        >
                          <FaBan size={10} /> Revoke
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pairing Codes */}
      <div className="pos-surface p-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <h2 className="h6 fw-bold mb-0">Device Pairing Codes</h2>
          <div className="d-flex gap-2">
            {outlets.length > 0 && (
              <select
                value={selectedOutletId}
                onChange={(e) => setSelectedOutletId(e.target.value)}
                className="pos-input px-3 py-1"
                style={{ fontSize: "0.82rem" }}
              >
                <option value="">Any Outlet</option>
                {outlets.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleGeneratePairing}
              className="pos-btn-primary px-3 py-1 d-flex align-items-center gap-1"
              style={{ fontSize: "0.82rem" }}
            >
              <FaPlus size={11} /> Generate Code
            </button>
          </div>
        </div>

        <div className="d-flex flex-column gap-2">
          {pairingCodes.length === 0 ? (
            <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
              No active pairing codes.
            </div>
          ) : (
            pairingCodes.map((pc) => (
              <div
                key={pc.id}
                className="pos-surface-muted p-3 d-flex justify-content-between align-items-center"
              >
                <div>
                  <code className="fs-6 fw-bold tabular-nums">{pc.code}</code>
                  <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                    {pc.expires_at ? `Expires: ${new Date(pc.expires_at).toLocaleString()}` : "Active"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await orgApi.deletePairingCode(pc.id);
                    await loadAll();
                  }}
                  className="btn btn-sm text-danger border-0"
                >
                  <FaTrash size={12} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
