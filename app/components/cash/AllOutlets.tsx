"use client";

import { useCallback, useEffect, useState } from "react";
import { FaStore } from "react-icons/fa";
import { type AllOutlets, cashOutlets } from "../../lib/api/cashApi";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";
import { errText, Money } from "./shared";

/** For the owner and the general manager: the cash of every outlet on one screen. Pick a line to open that outlet. */
export default function AllOutletsPanel({ currentId, onPick }: { currentId: string; onPick: (id: string) => void }) {
  const [d, setD] = useState<AllOutlets | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  const load = useCallback(async () => { try { setD(await cashOutlets()); setError(null); } catch (e) { setError(errText(e)); } }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 8000);
    return () => clearInterval(id);
  }, [load]);

  if (!d) return error ? <div className="fv-banner fv-banner-warn" role="status">{error}</div> : null;
  return (
    <div className="pos-surface p-3 p-md-4">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        <div className="fw-bold d-flex align-items-center gap-2"><FaStore style={{ color: "var(--accent)" }} />All your outlets</div>
        <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? "Hide" : "Show"}</Button>
      </div>
      <div className="d-flex flex-wrap gap-4 mb-2">
        <div><div className="text-secondary" style={{ fontSize: "0.78rem" }}>In all safes</div><div className="fw-bold" style={{ fontSize: "1.3rem" }}><Money paise={d.total_main_paise} /></div></div>
        <div><div className="text-secondary" style={{ fontSize: "0.78rem" }}>In all counters</div><div className="fw-bold" style={{ fontSize: "1.3rem" }}><Money paise={d.total_in_drawers_paise} /></div></div>
        <div><div className="text-secondary" style={{ fontSize: "0.78rem" }}>In all petty boxes</div><div className="fw-bold" style={{ fontSize: "1.3rem" }}><Money paise={d.total_petty_paise} /></div></div>
        {d.total_on_the_way_paise > 0 && <div><div className="text-secondary" style={{ fontSize: "0.78rem" }}>On the way between outlets</div><div className="fw-bold" style={{ fontSize: "1.3rem" }}><Money paise={d.total_on_the_way_paise} /></div></div>}
      </div>
      {open && (
        <div className="table-responsive">
          <table className="pos-table w-100">
            <thead><tr><th>Outlet</th><th className="text-end">Safe</th><th className="text-end">Petty box</th><th className="text-end">Counters</th><th>Today</th><th /></tr></thead>
            <tbody>
              {d.outlets.map((o) => (
                <tr key={o.outlet_id} style={o.outlet_id === currentId ? { background: "var(--accent-soft)" } : undefined}>
                  <td className="fw-semibold">{o.name}{o.code && <span className="text-secondary fw-normal"> · {o.code}</span>}</td>
                  <td className="text-end"><Money paise={o.main_paise} /></td>
                  <td className="text-end"><Money paise={o.petty_paise} /></td>
                  <td className="text-end"><Money paise={o.in_drawers_paise} />{o.open_shifts > 0 && <div className="text-secondary" style={{ fontSize: "0.75rem" }}>{o.open_shifts} open</div>}</td>
                  <td className="d-flex flex-wrap gap-1">
                    <StatusChip tone={o.day_status === "closed" ? "neutral" : "success"}>{o.day_status === "closed" ? "Day closed" : "Day open"}</StatusChip>
                    {o.handovers_waiting > 0 && <StatusChip tone="info">{o.handovers_waiting} to count</StatusChip>}
                    {o.on_the_way_paise > 0 && <StatusChip tone="neutral">on the way</StatusChip>}
                  </td>
                  <td className="text-end">{o.outlet_id !== currentId && <Button size="sm" variant="soft" onClick={() => onPick(o.outlet_id)}>Open</Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
