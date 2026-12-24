"use client";

import { useCallback, useState } from "react";
import { type KdsApi, type KdsStation } from "../../lib/api/kdsApi";
import { ApiError } from "../../lib/apiClient";
import { LOAD_LOOK, minutesText } from "../../lib/kitchenText";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { usePolling } from "../qr/shared";

const MODE: Record<KdsStation["kds_mode"], string> = { print: "Prints a paper slip", kds: "Kitchen screen only", both: "Screen and paper slip" };

/** How busy each cooking station is and how long a new dish will take there. */
export default function StationsTab({ api }: { api: KdsApi }) {
  const [rows, setRows] = useState<KdsStation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setRows((await api.stations()).data); setError(null); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the stations."); }
  }, [api]);
  usePolling(load, 10000);
  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Loading the stations..." />;
  if (rows.length === 0) return <EmptyState title="No kitchen stations yet" description="Stations such as Tandoor or Bar are set up with the printers. Add them there first." />;
  return (
    <div className="row g-3">
      {rows.map((s) => {
        const look = LOAD_LOOK[s.load];
        return (
          <div className="col-12 col-md-6 col-xl-4" key={s.code}>
            <article className="pos-surface p-3 h-100">
              <div className="d-flex justify-content-between align-items-start gap-2">
                <div><div className="fw-bold">{s.name}</div><div className="text-secondary" style={{ fontSize: "0.78rem" }}>{MODE[s.kds_mode]}</div></div>
                <StatusChip tone={look.tone}>{look.label}</StatusChip>
              </div>
              <div className="d-flex gap-3 mt-3 flex-wrap" style={{ fontSize: "0.88rem" }}>
                <span><b>{s.waiting}</b> waiting</span><span><b>{s.cooking}</b> cooking</span><span><b>{s.ready}</b> ready</span>
                {s.late > 0 && <span className="text-danger fw-semibold">{s.late} late</span>}
              </div>
              <div className="text-secondary mt-2" style={{ fontSize: "0.8rem" }}>
                A new dish takes about {minutesText(s.eta_minutes)} here. {s.avg_prep_minutes === null ? "Not enough finished dishes yet to know the usual time." : `Usual time ${minutesText(s.avg_prep_minutes)}${s.p90_prep_minutes !== null ? `, slow ones ${minutesText(s.p90_prep_minutes)}` : ""}.`}
              </div>
              <div className="mt-2" style={{ fontSize: "0.8rem" }}>{s.screens_online > 0 ? `${s.screens_online} screen${s.screens_online === 1 ? "" : "s"} showing this station` : s.kds_mode === "print" ? "No screen needed" : <span className="text-danger">No screen is on for this station, so nobody sees its dishes</span>}</div>
            </article>
          </div>
        );
      })}
    </div>
  );
}
