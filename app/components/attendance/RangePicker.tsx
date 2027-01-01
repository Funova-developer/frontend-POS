"use client";

import { useState } from "react";
import { addDays, monthLabel } from "../../lib/attendanceText";

export type Range = { from: string; to: string };
const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
const lastOfPrev = (d: string) => addDays(monthStart(d), -1);

/** Quick ranges (this month, last month, 7 or 30 days) and two dates of your own. At most 3 months, as the server says. */
export default function RangePicker({ today, value, onChange }: { today: string; value: Range; onChange: (r: Range) => void }) {
  const [custom, setCustom] = useState(false);
  const presets: Array<{ key: string; label: string; r: Range }> = [
    { key: "month", label: "This month", r: { from: monthStart(today), to: today } },
    { key: "last", label: monthLabel(lastOfPrev(today).slice(0, 7)), r: { from: monthStart(lastOfPrev(today)), to: lastOfPrev(today) } },
    { key: "7", label: "Last 7 days", r: { from: addDays(today, -6), to: today } },
    { key: "30", label: "Last 30 days", r: { from: addDays(today, -29), to: today } },
  ];
  const active = presets.find((p) => p.r.from === value.from && p.r.to === value.to)?.key;
  return (
    <div className="d-flex flex-wrap align-items-center gap-2" role="group" aria-label="Period">
      {presets.map((p) => <button key={p.key} type="button" aria-pressed={!custom && active === p.key} className={`pos-pill ${!custom && active === p.key ? "active" : ""}`} onClick={() => { setCustom(false); onChange(p.r); }}>{p.label}</button>)}
      <button type="button" aria-pressed={custom || !active} className={`pos-pill ${custom || !active ? "active" : ""}`} onClick={() => setCustom(true)}>Choose dates</button>
      {(custom || !active) && (
        <span className="d-inline-flex align-items-center gap-2">
          <input type="date" className="fv-input" aria-label="From" value={value.from} max={value.to} onChange={(e) => e.target.value && onChange({ from: e.target.value, to: value.to })} style={{ width: 150 }} />
          <span className="text-secondary">to</span>
          <input type="date" className="fv-input" aria-label="To" value={value.to} min={value.from} max={today} onChange={(e) => e.target.value && onChange({ from: value.from, to: e.target.value })} style={{ width: 150 }} />
        </span>
      )}
    </div>
  );
}
