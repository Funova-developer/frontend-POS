"use client";

import { useCallback, useState } from "react";
import { type SyncApi, type SyncCommand } from "../../lib/api/syncApi";
import { ApiError } from "../../lib/apiClient";
import { formatDateTime, timeAgo } from "../../lib/format";
import { canResolve, typeLabel } from "../../lib/syncText";
import Button from "../ui/Button";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { usePolling } from "../qr/shared";
import CommandModal, { StatusPill } from "./CommandView";

/** Everything a terminal sent that the cloud could not apply by itself. */
export default function AttentionTab({ api, canManage, onCount }: { api: SyncApi; canManage: boolean; onCount: (n: number) => void }) {
  const [items, setItems] = useState<SyncCommand[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<SyncCommand | null>(null);
  const load = useCallback(async () => {
    try { const r = await api.attention(); setItems([...r.items].sort((a, b) => Number(a.status === "blocked") - Number(b.status === "blocked") || a.seq - b.seq)); onCount(r.items.length); setError(null); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the list."); }
  }, [api, onCount]);
  usePolling(load, 15000);
  if (error && !items) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!items) return <LoadingState label="Loading..." />;
  if (items.length === 0) return <EmptyState title="Nothing is waiting for you" description="Everything the terminals sent was applied. Anything that is not goes here." />;
  return (
    <>
      <div className="table-responsive"><table className="pos-table">
        <thead><tr><th>What</th><th>Who and when</th><th>Why it waits</th><th /></tr></thead>
        <tbody>{items.map((c) => (
          <tr key={c.id}>
            <td><div className="fw-semibold">{typeLabel(c.type)}</div><StatusPill status={c.status} /></td>
            <td>{c.actor_name ?? "Someone"}<div className="text-secondary" style={{ fontSize: "0.76rem" }} title={formatDateTime(c.client_time)}>{timeAgo(c.client_time)}</div></td>
            <td style={{ maxWidth: 420 }}>{c.message ?? "Needs a look."}</td>
            <td className="text-end"><Button size="sm" variant={canManage && canResolve(c.status) ? "primary" : "secondary"} onClick={() => setOpen(c)}>{canManage && canResolve(c.status) ? "Decide" : "See"}</Button></td>
          </tr>
        ))}</tbody>
      </table></div>
      {open && <CommandModal api={api} command={open} canManage={canManage} onClose={() => setOpen(null)} onChanged={() => void load()} />}
    </>
  );
}
