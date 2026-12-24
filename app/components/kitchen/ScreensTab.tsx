"use client";

import { useCallback, useState } from "react";
import { FaTrash } from "react-icons/fa";
import { type KdsApi, type KdsScreen } from "../../lib/api/kdsApi";
import { ApiError } from "../../lib/apiClient";
import { useToast } from "../../context/ToastContext";
import { formatDateTime, timeAgo } from "../../lib/format";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { usePolling } from "../qr/shared";

/** The kitchen screens that are connected, and whether each one is on right now. */
export default function ScreensTab({ api, canManage }: { api: KdsApi; canManage: boolean }) {
  const [rows, setRows] = useState<KdsScreen[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [forget, setForget] = useState<KdsScreen | null>(null);
  const { run, busy } = useAction();
  const toast = useToast();
  const load = useCallback(async () => {
    try { setRows((await api.screens()).data); setError(null); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the screens."); }
  }, [api]);
  usePolling(load, 10000);
  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Loading the screens..." />;
  if (rows.length === 0) return <EmptyState title="No kitchen screen is connected" description="Open the kitchen screen on a tablet or a TV in the kitchen. It shows up here by itself within a minute." />;
  return (
    <>
      <div className="table-responsive"><table className="pos-table">
        <thead><tr><th>Screen</th><th>Shows</th><th>State</th><th>Last seen</th><th>Version</th>{canManage && <th />}</tr></thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.screen_id}>
              <td className="fw-semibold">{s.name}</td>
              <td>{s.kind === "expo" ? "The pass (all stations)" : s.stations.length ? s.stations.join(", ") : "All stations"}</td>
              <td><StatusChip tone={s.online ? "success" : "warning"}>{s.online ? "On" : "Off"}</StatusChip></td>
              <td title={formatDateTime(s.last_seen_at)}>{timeAgo(s.last_seen_at)}</td>
              <td className="text-secondary">{s.app_version ?? "-"}</td>
              {canManage && <td className="text-end"><Button size="sm" variant="ghost" iconOnly leftIcon={<FaTrash />} aria-label={`Forget ${s.name}`} onClick={() => setForget(s)} /></td>}
            </tr>
          ))}
        </tbody>
      </table></div>
      <ConfirmDialog open={!!forget} title={`Forget ${forget?.name ?? "this screen"}?`} description="It is only taken off this list. If it is still on, it appears again by itself." confirmLabel="Forget" danger submitting={busy}
        onCancel={() => setForget(null)}
        onConfirm={async () => {
          if (!forget) return;
          const ok = await run(() => api.forgetScreen(forget.screen_id), { success: "Screen removed from the list.", successTitle: "Done", silent: true, onError: (m) => toast.error(m, "Not removed") });
          if (ok !== undefined) { setForget(null); await load(); }
        }} />
    </>
  );
}
