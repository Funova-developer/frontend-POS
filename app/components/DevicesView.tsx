"use client";

import { useCallback, useEffect, useState } from "react";
import { FaBan, FaDesktop, FaPause, FaPlay, FaPlus, FaTrash } from "react-icons/fa";
import { useToast } from "../context/ToastContext";
import { orgApi } from "../lib/api/orgApi";
import PageHeader from "./PageHeader";
import PasswordInput from "./PasswordInput";
import { PosTerminalIllustration } from "./PosIllustrations";
import SecretDialog from "./ui/SecretDialog";
import { Outlet, PairingCode, PosDevice } from "../lib/api/types";
import { ApiError } from "../lib/apiClient";
import { hasErrors, validatePassword, validateRequired, ValidationErrors } from "../lib/validation";

type DeviceKind = "pos" | "waiter" | "kds" | "kiosk" | "manager" | "hub";

export default function DevicesView() {
  const toast = useToast();
  const [devices, setDevices] = useState<PosDevice[]>([]);
  const [pairingCodes, setPairingCodes] = useState<PairingCode[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [deviceName, setDeviceName] = useState("");
  const [deviceKind, setDeviceKind] = useState<DeviceKind>("pos");
  const [selectedOutletId, setSelectedOutletId] = useState("");
  const [pairingPassword, setPairingPassword] = useState("");
  const [createdCode, setCreatedCode] = useState<PairingCode | null>(null);
  const [approveCode, setApproveCode] = useState("");
  const [approveName, setApproveName] = useState("");
  const [approveKind, setApproveKind] = useState<DeviceKind>("pos");
  const [approveOutletId, setApproveOutletId] = useState("");
  const [approvePassword, setApprovePassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [formErrors, setFormErrors] = useState<ValidationErrors>({});

  const notify = (type: "ok" | "err", text: string) => {
    if (type === "ok") toast.success(text);
    else toast.error(text);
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
      if (oRes.status === "fulfilled") {
        setOutlets(oRes.value);
        if (oRes.value.length > 0) {
          setSelectedOutletId((prev) => prev || oRes.value[0].id);
          setApproveOutletId((prev) => prev || oRes.value[0].id);
        }
      }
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

  const handleGeneratePairing = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: ValidationErrors = {
      deviceName: validateRequired(deviceName, "Device name", 2),
      selectedOutletId: validateRequired(selectedOutletId, "Outlet"),
      pairingPassword: validatePassword(pairingPassword, { required: true, minLength: 1 }),
    };
    setFormErrors(errs);
    if (hasErrors(errs)) {
      notify("err", "Please fix the highlighted pairing fields.");
      return;
    }
    try {
      const generated = await orgApi.createPairingCode({
        name: deviceName.trim(),
        kind: deviceKind,
        outlet_id: selectedOutletId,
        password: pairingPassword,
      });
      setCreatedCode(generated);
      setDeviceName("");
      setPairingPassword("");
      setFormErrors({});
      notify("ok", "Pairing code generated.");
      await loadAll();
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Could not generate pairing code.");
    }
  };

  const handleApproveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveCode.trim() || !approveName.trim() || !approveOutletId || !approvePassword) {
      notify("err", "Code, terminal name, outlet, and your password are required.");
      return;
    }
    try {
      await orgApi.approvePairingRequest({
        code: approveCode.trim().toUpperCase(),
        name: approveName.trim(),
        kind: approveKind,
        outlet_id: approveOutletId,
        password: approvePassword,
      });
      setApproveCode("");
      setApproveName("");
      setApprovePassword("");
      notify("ok", "Terminal pairing request approved.");
      await loadAll();
    } catch (err) {
      notify("err", err instanceof ApiError ? err.message : "Could not approve pairing request.");
    }
  };

  const activeDevicesCount = devices.filter((d) => d.status === "active").length;
  const onlineDevicesCount = devices.filter((d) => d.online === true).length;

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        badge="Hardware & Terminals"
        title="POS Devices & Pairing"
        subtitle="Manage paired POS, waiter, KDS, and kiosk terminals and generate secure pairing codes."
        icon={<FaDesktop size={11} />}
      />

      <div className="row g-3">
        <div className="col-6 col-lg-3">
          <div className="pos-surface pos-card-hover p-3">
            <div className="small fw-semibold mb-1" style={{ color: "var(--text-secondary)" }}>
              Total Terminals
            </div>
            <div className="fw-bold tabular-nums" style={{ fontSize: "1.65rem" }}>
              {devices.length}
            </div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="pos-surface pos-card-hover p-3">
            <div className="small fw-semibold mb-1" style={{ color: "var(--text-secondary)" }}>
              Active Terminals
            </div>
            <div className="fw-bold tabular-nums" style={{ fontSize: "1.65rem", color: "#059669" }}>
              {activeDevicesCount}
            </div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="pos-surface pos-card-hover p-3">
            <div className="small fw-semibold mb-1" style={{ color: "var(--text-secondary)" }}>
              Online Now
            </div>
            <div className="fw-bold tabular-nums" style={{ fontSize: "1.65rem", color: "var(--accent)" }}>
              {onlineDevicesCount}
            </div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="pos-surface pos-card-hover p-3">
            <div className="small fw-semibold mb-1" style={{ color: "var(--text-secondary)" }}>
              Pairing Codes
            </div>
            <div className="fw-bold tabular-nums" style={{ fontSize: "1.65rem" }}>
              {pairingCodes.length}
            </div>
          </div>
        </div>
      </div>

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
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
          <div>
            <h2 className="h6 fw-bold mb-1">Device Pairing Codes</h2>
            <p className="mb-0" style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
              Generate a pairing code to connect a new POS, waiter, KDS, or kiosk terminal.
            </p>
          </div>
          <div className="d-none d-md-block">
            <PosTerminalIllustration size={76} />
          </div>
        </div>

        <form onSubmit={handleGeneratePairing} noValidate autoComplete="off" className="row g-2 mb-4">
          <div className="col-12 col-md-3">
            <input
              type="text"
              name="pos-device-name"
              autoComplete="off"
              placeholder="Counter 1"
              value={deviceName}
              onChange={(e) => {
                setDeviceName(e.target.value);
                if (formErrors.deviceName) setFormErrors((p) => ({ ...p, deviceName: undefined }));
              }}
              className={`pos-input w-100 px-3 py-2 ${formErrors.deviceName ? "is-invalid" : ""}`}
              style={{ fontSize: "0.82rem" }}
            />
            {formErrors.deviceName && <div className="pos-field-error">{formErrors.deviceName}</div>}
          </div>
          <div className="col-6 col-md-2">
            <select
              value={deviceKind}
              onChange={(e) => setDeviceKind(e.target.value as DeviceKind)}
              className="pos-input w-100 px-2 py-2"
              style={{ fontSize: "0.82rem" }}
            >
              {(["pos", "waiter", "kds", "kiosk", "manager", "hub"] as const).map((k) => (
                <option key={k} value={k}>
                  {k.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
          <div className="col-6 col-md-3">
            <select
              value={selectedOutletId}
              onChange={(e) => {
                setSelectedOutletId(e.target.value);
                if (formErrors.selectedOutletId) setFormErrors((p) => ({ ...p, selectedOutletId: undefined }));
              }}
              className={`pos-input w-100 px-2 py-2 ${formErrors.selectedOutletId ? "is-invalid" : ""}`}
              style={{ fontSize: "0.82rem" }}
            >
              <option value="">Select Outlet *</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
            {formErrors.selectedOutletId && <div className="pos-field-error">{formErrors.selectedOutletId}</div>}
          </div>
          <div className="col-12 col-md-2">
            <PasswordInput
              name="pairing-confirm-password"
              autoComplete="new-password"
              placeholder="Your password *"
              value={pairingPassword}
              onChange={(e) => {
                setPairingPassword(e.target.value);
                if (formErrors.pairingPassword) setFormErrors((p) => ({ ...p, pairingPassword: undefined }));
              }}
              isInvalid={Boolean(formErrors.pairingPassword)}
              style={{ fontSize: "0.82rem" }}
            />
            {formErrors.pairingPassword && <div className="pos-field-error">{formErrors.pairingPassword}</div>}
          </div>
          <div className="col-12 col-md-2">
            <button
              type="submit"
              className="pos-btn-primary w-100 py-2 d-flex align-items-center justify-content-center gap-1"
              style={{ fontSize: "0.82rem" }}
            >
              <FaPlus size={11} /> Generate
            </button>
          </div>
        </form>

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
                  <div className="d-flex align-items-center gap-2">
                    <code className="fs-6 fw-bold tabular-nums">{pc.code}</code>
                    {pc.kind && (
                      <span className="badge rounded-pill text-uppercase" style={{ background: "var(--accent-soft)", color: "var(--accent)", fontSize: "0.68rem" }}>
                        {pc.kind}
                      </span>
                    )}
                    {pc.name && (
                      <span className="fw-medium" style={{ fontSize: "0.8rem" }}>
                        {pc.name}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                    {pc.expires_at ? `Expires: ${new Date(pc.expires_at).toLocaleString()}` : "Active"}
                    {pc.qr_link && <> · <code>{pc.qr_link}</code></>}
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

      {/* Way 2: Approve Terminal Pairing Request */}
      <div className="pos-surface p-4">
        <h3 className="h6 fw-bold mb-1">Approve Terminal Request (Way 2)</h3>
        <p className="mb-3" style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
          If a terminal initiated pairing and displays a short request code, enter it here to authorize the device.
        </p>
        <form onSubmit={handleApproveRequest} className="row g-2 align-items-end">
          <div className="col-6 col-md-2">
            <input
              type="text"
              placeholder="Request Code *"
              value={approveCode}
              onChange={(e) => setApproveCode(e.target.value.toUpperCase())}
              className="pos-input w-100 px-3 py-2 text-uppercase"
              style={{ fontSize: "0.82rem" }}
            />
          </div>
          <div className="col-6 col-md-3">
            <input
              type="text"
              placeholder="Terminal Name *"
              value={approveName}
              onChange={(e) => setApproveName(e.target.value)}
              className="pos-input w-100 px-3 py-2"
              style={{ fontSize: "0.82rem" }}
            />
          </div>
          <div className="col-6 col-md-2">
            <select
              value={approveKind}
              onChange={(e) => setApproveKind(e.target.value as DeviceKind)}
              className="pos-input w-100 px-2 py-2"
              style={{ fontSize: "0.82rem" }}
            >
              <option value="pos">POS Counter</option>
              <option value="waiter">Waiter Handheld</option>
              <option value="kds">Kitchen (KDS)</option>
              <option value="kiosk">Self Kiosk</option>
              <option value="manager">Manager Tablet</option>
              <option value="hub">Print Hub</option>
            </select>
          </div>
          <div className="col-6 col-md-2">
            <select
              value={approveOutletId}
              onChange={(e) => setApproveOutletId(e.target.value)}
              className="pos-input w-100 px-2 py-2"
              style={{ fontSize: "0.82rem" }}
            >
              <option value="">Outlet *</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
          </div>
          <div className="col-6 col-md-2">
            <PasswordInput
              placeholder="Password *"
              value={approvePassword}
              onChange={(e) => setApprovePassword(e.target.value)}
              style={{ fontSize: "0.82rem" }}
            />
          </div>
          <div className="col-6 col-md-1">
            <button type="submit" className="pos-btn-primary w-100 py-2" style={{ fontSize: "0.8rem" }}>
              Approve
            </button>
          </div>
        </form>
      </div>

      <SecretDialog
        open={Boolean(createdCode)}
        title={`Pairing Code for ${createdCode?.name || "Terminal"}`}
        subtitle="Enter this code on the terminal or scan the QR code below. Valid for 15 minutes."
        secretLabel="Pairing Code"
        secretValue={createdCode?.code || ""}
        qrLink={createdCode?.qr_link}
        expiresAt={createdCode?.expires_at}
        onClose={() => setCreatedCode(null)}
      />
    </div>
  );
}
