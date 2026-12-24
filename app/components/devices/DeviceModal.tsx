"use client";

import { useCallback, useEffect, useState } from "react";
import { FaBan, FaEraser, FaPause, FaPlay, FaSignOutAlt } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { formatDateTime, timeAgo } from "../../lib/format";
import { orgApi } from "../../lib/api/orgApi";
import { DeviceSessionRow, Outlet, PosDevice } from "../../lib/api/types";
import { ApiError } from "../../lib/apiClient";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import StatusChip from "../ui/StatusChip";
import { deviceState, kindLabel } from "./deviceText";

type Action = "pause" | "signout" | "reset" | "remove" | "move" | null;

const REMOVE_REASONS = ["Lost or stolen", "Replaced by a new one", "Not used any more", "Looks suspicious"];

export default function DeviceModal({ device, outlets, onClose, onChanged }: { device: PosDevice; outlets: Outlet[]; onClose: () => void; onChanged: () => Promise<void> }) {
  const { can } = useAuth();
  const toast = useToast();
  const [d, setD] = useState(device);
  const manage = can("device.manage", d.outlet_id ?? undefined);
  const live = d.status !== "revoked";
  const [name, setName] = useState(d.name);
  const [station, setStation] = useState(d.station ?? "");
  const [sessions, setSessions] = useState<DeviceSessionRow[] | null>(null);
  const [targetOutlet, setTargetOutlet] = useState(d.outlet_id ?? "");
  const [action, setAction] = useState<Action>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const movable = outlets.filter((o) => o.is_active !== false && can("device.manage", o.id));

  const loadSessions = useCallback(async () => {
    try {
      setSessions((await orgApi.listDeviceSessions(device.id)).data);
    } catch {
      setSessions([]);
    }
  }, [device.id]);
  useEffect(() => {
    const t = setTimeout(() => { if (device.status !== "revoked") void loadSessions(); else setSessions([]); }, 0);
    return () => clearTimeout(t);
  }, [device.status, loadSessions]);

  const run = async (fn: () => Promise<unknown>, ok: string, title = "Done") => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      const fresh = await orgApi.getDevice(d.id).catch(() => null);
      if (fresh) setD(fresh);
      await onChanged();
      void loadSessions();
      toast.success(ok, title);
      setAction(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That did not work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const st = deviceState(d);
  const dirty = name.trim() !== d.name || (station.trim() || null) !== (d.station ?? null);
  const fact = (k: string, v?: string | null) => v ? <div className="col-6 col-md-4"><div className="fv-hint">{k}</div><div className="small fw-semibold text-break">{v}</div></div> : null;

  return (
    <Modal open onClose={onClose} title={d.name} description={`${kindLabel(d.kind)} · ${d.outlet_name ?? "No outlet"}`} size="lg" dirty={dirty}>
      <div className="d-flex flex-column gap-3">
        <div className="d-flex flex-wrap gap-2 align-items-center">
          <StatusChip tone={st.tone}>{st.label}</StatusChip>
          {d.status === "suspended" && <span className="small text-secondary">Nobody can sign in on it while it is paused.</span>}
          {d.wipe_requested && d.status !== "revoked" && <span className="small text-secondary">It will erase its local data the next time it connects.</span>}
          {d.status === "revoked" && d.revoked_reason && <span className="small text-secondary">Removed: {d.revoked_reason}</span>}
        </div>

        <div className="row g-3">
          {fact("Last seen", d.last_seen_at ? `${timeAgo(d.last_seen_at)} (${formatDateTime(d.last_seen_at)})` : "Never connected")}
          {fact("App", d.app_version ? `Version ${d.app_version}` : null)}
          {fact("System", [d.platform, d.os_version].filter(Boolean).join(" "))}
          {fact("Paired", d.paired_at ? `${formatDateTime(d.paired_at)}${d.paired_by_name ? ` by ${d.paired_by_name}` : ""}` : null)}
          {fact("Network address", d.last_ip)}
          {fact("Serial", d.series_no != null ? String(d.series_no) : null)}
        </div>

        {live && (
          <div>
            <div className="fv-label">Signed in now</div>
            {sessions === null ? <div className="small text-secondary">Loading...</div> : sessions.length === 0 ? <div className="small text-secondary">Nobody is signed in on this device.</div> : (
              <ul className="list-unstyled mb-0 d-flex flex-column gap-1">
                {sessions.map((s) => <li key={s.id} className="small d-flex justify-content-between gap-2"><span className="fw-semibold">{s.user_name}</span><span className="text-secondary">since {timeAgo(s.signed_in_at)}{s.last_used_at ? `, active ${timeAgo(s.last_used_at)}` : ""}</span></li>)}
              </ul>
            )}
          </div>
        )}

        {live && manage && (
          <>
            <div className="row g-3">
              <div className="col-12 col-md-6">
                <label className="fv-label" htmlFor="dm-name">Name</label>
                <input id="dm-name" className="fv-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
              </div>
              {d.kind === "kds" && (
                <div className="col-12 col-md-6">
                  <label className="fv-label" htmlFor="dm-station">Kitchen station</label>
                  <input id="dm-station" className="fv-input" value={station} maxLength={40} onChange={(e) => setStation(e.target.value)} />
                </div>
              )}
            </div>
            {dirty && (
              <div><Button loading={busy && action === null} disabled={name.trim().length < 2}
                onClick={() => void run(() => orgApi.updateDevice(d.id, { name: name.trim(), station: d.kind === "kds" ? (station.trim() || null) : undefined }), "Saved.", "Device updated")}>Save changes</Button></div>
            )}
            {movable.length > 1 && (
              <div className="row g-2 align-items-end">
                <div className="col-12 col-md-6">
                  <label className="fv-label">Move to another outlet</label>
                  <Select value={targetOutlet} onValueChange={setTargetOutlet} options={movable.map((o) => ({ value: o.id, label: o.name, description: o.property_name }))} />
                </div>
                <div className="col-auto"><Button variant="secondary" disabled={targetOutlet === d.outlet_id} onClick={() => setAction("move")}>Move</Button></div>
              </div>
            )}

            <div className="pos-surface-muted p-3 d-flex flex-wrap gap-2">
              {d.status === "active" && <Button variant="secondary" leftIcon={<FaPause size={11} />} onClick={() => setAction("pause")}>Pause</Button>}
              {d.status === "suspended" && <Button variant="success-soft" leftIcon={<FaPlay size={11} />} loading={busy} onClick={() => void run(() => orgApi.resumeDevice(d.id), "Staff can sign in again.", "Device resumed")}>Resume</Button>}
              <Button variant="secondary" leftIcon={<FaSignOutAlt size={11} />} onClick={() => setAction("signout")} disabled={!sessions?.length}>Sign everyone out</Button>
              <Button variant="secondary" leftIcon={<FaEraser size={11} />} onClick={() => setAction("reset")}>Reset</Button>
              <Button variant="danger-soft" leftIcon={<FaBan size={11} />} onClick={() => setAction("remove")}>Remove</Button>
            </div>
            <div className="fv-hint">Pause blocks sign-in until you resume. Reset erases the device&apos;s saved data and signs everyone out, but keeps it paired. Remove unpairs it for good.</div>
          </>
        )}
        {error && !action && <div className="fv-error" role="alert">{error}</div>}
      </div>

      <ConfirmDialog open={action === "pause"} title={`Pause ${d.name}?`} description="Everyone is signed out and nobody can sign in until you resume it." confirmLabel="Pause" requireReason reasonOptional hint="You can resume it any time." submitting={busy} error={error} onCancel={() => { setAction(null); setError(null); }}
        onConfirm={({ reason }) => void run(() => orgApi.suspendDevice(d.id, reason), "Pausing signed everyone out.", "Device paused")} />
      <ConfirmDialog open={action === "signout"} title="Sign everyone out?" description={`${sessions?.length ?? 0} signed-in ${sessions?.length === 1 ? "person is" : "people are"} signed out of ${d.name}. The device stays paired and they can sign in again.`} confirmLabel="Sign out" hint="Unsaved work on the screen may be lost." submitting={busy} error={error} onCancel={() => { setAction(null); setError(null); }}
        onConfirm={() => void run(() => orgApi.signOutDevice(d.id), "Everyone was signed out.", "Signed out")} />
      <ConfirmDialog open={action === "reset"} title={`Reset ${d.name}?`} description="It erases the data saved on the device and signs everyone out. Unsent offline orders on it will be lost. It stays paired." confirmLabel="Reset device" danger requireReason reasonOptional submitting={busy} error={error} onCancel={() => { setAction(null); setError(null); }}
        onConfirm={({ reason }) => void run(() => orgApi.resetDevice(d.id, reason), "It will reset when it next connects.", "Reset requested")} />
      <ConfirmDialog open={action === "remove"} title={`Remove ${d.name}?`} description="The device is unpaired, signed out and wiped the next time it connects. It has to be paired again to be used." confirmLabel="Remove device" danger requireReason reasonLabel="Why is it being removed?" reasonSuggestions={REMOVE_REASONS} requireConfirmText={d.name} submitting={busy} error={error} onCancel={() => { setAction(null); setError(null); }}
        onConfirm={({ reason }) => void run(async () => { await orgApi.revokeDevice(d.id, reason); onClose(); }, "The device was removed.", "Device removed")} />
      <ConfirmDialog open={action === "move"} title="Move to another outlet?" description={`${d.name} will belong to ${movable.find((o) => o.id === targetOutlet)?.name ?? "the new outlet"}. Everyone is signed out and the new outlet's people sign in on it.`} confirmLabel="Move" submitting={busy} error={error} onCancel={() => { setAction(null); setError(null); }}
        onConfirm={() => void run(() => orgApi.updateDevice(d.id, { outlet_id: targetOutlet }), "The device moved.", "Device moved")} />
    </Modal>
  );
}
