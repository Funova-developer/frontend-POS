"use client";

import { useCallback, useEffect, useState } from "react";
import { type SyncApi, type SyncDevice, type SyncReport } from "../../lib/api/syncApi";
import { ApiError } from "../../lib/apiClient";
import { formatDateTime } from "../../lib/format";
import { formatRupees } from "../../lib/money";
import { durationText, lastDays } from "../../lib/syncText";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { Stat } from "../kitchen/shared";

/** What happened while terminals were offline, for a chosen range of days. */
export default function ReportTab({ api }: { api: SyncApi }) {
  const [range, setRange] = useState(() => lastDays(7));
  const [data, setData] = useState<SyncReport | null>(null);
  const [devices, setDevices] = useState<SyncDevice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const bad = !range.from || !range.to || range.from > range.to;

  useEffect(() => { let live = true; void api.devices().then((d) => { if (live) setDevices(d); }).catch(() => undefined); return () => { live = false; }; }, [api]);
  const load = useCallback(async () => {
    if (bad) return;
    try { setData(null); setData(await api.report({ from: range.from, to: range.to })); setError(null); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the report."); }
  }, [api, range, bad]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const name = (id: string) => devices.find((d) => d.device_id === id)?.name ?? "A terminal";
  const t = data?.totals;
  return (
    <div>
      <div className="d-flex flex-wrap gap-2 align-items-end mb-3">
        <label className="d-flex flex-column" style={{ fontSize: "0.8rem" }}>From<input type="date" className="fv-input" value={range.from} max={range.to || undefined} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></label>
        <label className="d-flex flex-column" style={{ fontSize: "0.8rem" }}>To<input type="date" className="fv-input" value={range.to} min={range.from || undefined} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></label>
        {[1, 7, 30].map((n) => <button key={n} type="button" className="pos-pill" onClick={() => setRange(lastDays(n))}>{n === 1 ? "Today" : `Last ${n} days`}</button>)}
      </div>
      {bad ? <div className="alert alert-warning py-2" role="alert">Pick a start day that is not after the end day.</div>
        : error ? <ErrorState message={error} onRetry={() => void load()} />
        : !data || !t ? <LoadingState label="Loading the report..." />
        : t.syncs === 0 ? <EmptyState title="No offline work in these days" description="When a terminal works without the internet and then reconnects, it is summed up here." /> : (
          <>
            <div className="d-flex flex-wrap gap-2 mb-3">
              <Stat label="Times terminals reconnected" value={t.syncs} /><Stat label="Orders opened offline" value={t.orders_opened} /><Stat label="Bills made offline" value={t.bills} />
              <Stat label="Sales offline" value={formatRupees(t.sales_paise)} /><Stat label="Money collected" value={formatRupees(t.collected_paise)} />
              <Stat label="Time offline" value={durationText(t.offline_seconds)} /><Stat label="Needed a manager" value={t.needing_attention} tone={t.needing_attention ? "warning" : "success"} />
              <Stat label="Bills that differed" value={t.variances} tone={t.variances ? "danger" : "success"} />
              {t.variances > 0 && <Stat label="Difference in all" value={formatRupees(Math.abs(t.variance_paise))} tone="danger" />}
            </div>
            <div className="table-responsive"><table className="pos-table">
              <thead><tr><th>Terminal</th><th>Back online</th><th>Was offline</th><th>Bills</th><th>Sales</th><th>Needed a manager</th></tr></thead>
              <tbody>{data.periods.map((p) => (
                <tr key={p.batch_id}>
                  <td className="fw-semibold">{name(p.device_id)}</td><td>{formatDateTime(p.received_at)}</td><td>{durationText(p.offline_seconds)}</td><td>{p.bills}</td><td>{formatRupees(p.sales_paise)}</td>
                  <td>{p.attention + p.rejected + p.blocked > 0 ? <b>{p.attention + p.rejected + p.blocked}</b> : "0"}{p.variances > 0 && <span className="text-danger"> · {p.variances} bill{p.variances === 1 ? "" : "s"} differed</span>}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </>
        )}
    </div>
  );
}
