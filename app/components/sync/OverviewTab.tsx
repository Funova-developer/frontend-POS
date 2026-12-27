"use client";

import { useCallback, useState } from "react";
import { FaBan, FaCheckCircle } from "react-icons/fa";
import { type SyncApi, type SyncDevice, type SyncStatus } from "../../lib/api/syncApi";
import { ApiError } from "../../lib/apiClient";
import { useToast } from "../../context/ToastContext";
import { formatDateTime, timeAgo } from "../../lib/format";
import { clockText, deviceState, durationText, warningText } from "../../lib/syncText";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { usePolling } from "../qr/shared";
import { AskModal } from "../qr/shared";
import { Stat, useNow } from "../kitchen/shared";

/** One look: are the terminals fine, is anything waiting, and which terminal needs care. */
export default function OverviewTab({ api, canManage, onOpenAttention }: { api: SyncApi; canManage: boolean; onOpenAttention: () => void }) {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [devices, setDevices] = useState<SyncDevice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [blocking, setBlocking] = useState<SyncDevice | null>(null);
  const [busy, setBusy] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const toast = useToast();
  const now = useNow();
  const load = useCallback(async () => {
    try { const [s, d] = await Promise.all([api.status(), api.devices()]); setStatus(s); setDevices(d); setError(null); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the sync status."); }
  }, [api]);
  usePolling(load, 15000);

  const change = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await fn(); toast.success(done, "Done"); setBlocking(null); setAskError(null); await load(); }
    catch (e) { const m = e instanceof ApiError ? e.message : "Could not do that. Try again."; setAskError(m); toast.error(m, "Not done"); }
    finally { setBusy(false); }
  };

  if (error && !status) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!status || !devices) return <LoadingState label="Loading the sync status..." />;
  const needs = status.needs_attention.attention + status.needs_attention.rejected + status.needs_attention.blocked;
  return (
    <div>
      {!status.enabled && <div className="alert alert-warning py-2" role="status" style={{ fontSize: "0.88rem" }}>Offline work is switched off for this outlet. Terminals must stay online to sell. You can switch it on under Rules.</div>}
      <div className="d-flex flex-wrap gap-2 mb-3">
        <Stat label="Terminals online" value={`${status.devices.online} of ${status.devices.total}`} tone={status.devices.offline > 0 ? "warning" : "success"} />
        <Stat label="Work not yet sent" value={status.pending_on_terminals} tone={status.pending_on_terminals > 0 ? "warning" : undefined} />
        <Stat label="Needs a manager" value={needs} tone={needs > 0 ? "danger" : "success"} />
        <Stat label="LAN hubs online" value={status.hubs.total ? `${status.hubs.online} of ${status.hubs.total}` : "None"} />
      </div>
      {needs > 0 && <div className="alert alert-danger d-flex flex-wrap justify-content-between align-items-center gap-2 py-2" role="alert"><span>{needs} piece{needs === 1 ? "" : "s"} of work from the terminals could not be applied and wait for a manager.</span><Button size="sm" variant="danger" onClick={onOpenAttention}>Review them</Button></div>}
      {status.warnings.length > 0 && (
        <div className="mb-3"><h2 className="h6 fw-bold">Things to look at</h2>
          <ul className="list-unstyled mb-0" style={{ fontSize: "0.88rem" }}>{status.warnings.map((w, i) => {
            const d = devices.find((x) => x.device_id === w.device_id);
            return <li key={i} className="py-1">• <b>{d?.name ?? "A terminal"}</b>: {warningText(w.code)}</li>;
          })}</ul>
        </div>
      )}
      <h2 className="h6 fw-bold">Terminals</h2>
      {devices.length === 0 ? <EmptyState title="No terminal has connected yet" description="A terminal shows up here after it signs in and syncs once." /> : (
        <div className="table-responsive"><table className="pos-table">
          <thead><tr><th>Terminal</th><th>State</th><th>Last seen</th><th>Not yet sent</th><th>Clock</th><th>Backup</th>{canManage && <th />}</tr></thead>
          <tbody>{devices.map((d) => {
            const st = deviceState(d);
            return (
              <tr key={d.device_id}>
                <td><div className="fw-semibold">{d.name ?? "Unnamed terminal"}</div><div className="text-secondary" style={{ fontSize: "0.76rem" }}>{[d.kind, d.platform, d.app_version].filter(Boolean).join(" · ") || "-"}</div></td>
                <td><StatusChip tone={st.tone}>{st.label}</StatusChip>{d.status === "blocked" && d.block_reason && <div className="text-secondary" style={{ fontSize: "0.74rem" }}>{d.block_reason}</div>}{d.offline_since && !d.online && <div className="text-secondary" style={{ fontSize: "0.74rem" }}>for {durationText((now - new Date(d.offline_since).getTime()) / 1000)}</div>}</td>
                <td title={formatDateTime(d.last_seen_at)}>{timeAgo(d.last_seen_at)}</td>
                <td>{d.pending_count > 0 ? <b>{d.pending_count}</b> : "0"}{d.oldest_pending_at && <div className="text-secondary" style={{ fontSize: "0.74rem" }}>oldest {timeAgo(d.oldest_pending_at)}</div>}</td>
                <td>{d.clock_off ? <span className="text-danger fw-semibold">{clockText(d.clock_offset_ms)}</span> : "Correct"}</td>
                <td>{d.backup_overdue ? <span className="text-danger fw-semibold">Overdue</span> : d.last_backup_at ? timeAgo(d.last_backup_at) : "Not yet"}</td>
                {canManage && <td className="text-end">{d.status === "blocked"
                  ? <Button size="sm" variant="success-soft" leftIcon={<FaCheckCircle />} onClick={() => void change(() => api.unblockDevice(d.device_id), `${d.name ?? "The terminal"} can work again.`)}>Allow again</Button>
                  : <Button size="sm" variant="danger-soft" leftIcon={<FaBan />} onClick={() => { setAskError(null); setBlocking(d); }}>Stop</Button>}</td>}
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
      <AskModal open={!!blocking} title={`Stop ${blocking?.name ?? "this terminal"}?`} description="Use this for a lost or stolen terminal. It can no longer send or receive work until you allow it again. Work it already holds stays on it." label="Why?" required suggestions={["Lost", "Stolen", "Left the business"]} confirmLabel="Stop this terminal" danger busy={busy} error={askError}
        onCancel={() => { setBlocking(null); setAskError(null); }} onConfirm={(t) => blocking && void change(() => api.blockDevice(blocking.device_id, t.trim()), `${blocking.name ?? "The terminal"} is stopped.`)} />
    </div>
  );
}
