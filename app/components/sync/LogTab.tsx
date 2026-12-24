"use client";

import { useCallback, useEffect, useState } from "react";
import { type CommandStatus, type SyncApi, type SyncCommand } from "../../lib/api/syncApi";
import { ApiError } from "../../lib/apiClient";
import { formatDateTime } from "../../lib/format";
import { commandTypes, STATUS_LOOK, typeLabel } from "../../lib/syncText";
import Button from "../ui/Button";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import CommandModal, { StatusPill } from "./CommandView";

const LIMIT = 25;

/** Everything the terminals sent, newest first, with a filter. */
export default function LogTab({ api, canManage }: { api: SyncApi; canManage: boolean }) {
  const [status, setStatus] = useState<CommandStatus | "">("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: SyncCommand[]; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<SyncCommand | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { const r = await api.commands({ ...(status ? { status } : {}), ...(type ? { type } : {}), page, limit: LIMIT }); setData({ items: r.items, total: r.total }); setError(null); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the log."); }
    finally { setLoading(false); }
  }, [api, status, type, page]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;
  return (
    <div>
      <div className="d-flex flex-wrap gap-2 mb-3">
        <select className="fv-input" style={{ maxWidth: 220 }} aria-label="Result" value={status} onChange={(e) => { setStatus(e.target.value as CommandStatus | ""); setPage(1); }}>
          <option value="">Every result</option>
          {(Object.keys(STATUS_LOOK) as CommandStatus[]).map((s) => <option key={s} value={s}>{STATUS_LOOK[s].label}</option>)}
        </select>
        <select className="fv-input" style={{ maxWidth: 260 }} aria-label="What it was" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
          <option value="">Everything</option>
          {commandTypes.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
        </select>
      </div>
      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : !data ? <LoadingState label="Loading the log..." /> : data.items.length === 0 ? <EmptyState title="Nothing here" description="No terminal work matches this filter." /> : (
        <>
          <div className="table-responsive" style={{ opacity: loading ? 0.6 : 1 }}><table className="pos-table">
            <thead><tr><th>What</th><th>Who</th><th>When</th><th>Result</th><th /></tr></thead>
            <tbody>{data.items.map((c) => (
              <tr key={c.id}>
                <td className="fw-semibold">{typeLabel(c.type)}</td><td>{c.actor_name ?? "-"}</td><td>{formatDateTime(c.client_time)}</td><td><StatusPill status={c.status} /></td>
                <td className="text-end"><Button size="sm" variant="ghost" onClick={() => setOpen(c)}>Open</Button></td>
              </tr>
            ))}</tbody>
          </table></div>
          <div className="d-flex justify-content-between align-items-center mt-3">
            <span className="text-secondary" style={{ fontSize: "0.82rem" }}>{data.total} in all</span>
            <span className="d-flex align-items-center gap-2"><Button size="sm" variant="secondary" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>Newer</Button><span style={{ fontSize: "0.85rem" }}>Page {page} of {pages}</span><Button size="sm" variant="secondary" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)}>Older</Button></span>
          </div>
        </>
      )}
      {open && <CommandModal api={api} command={open} canManage={canManage} onClose={() => setOpen(null)} onChanged={() => void load()} />}
    </div>
  );
}
