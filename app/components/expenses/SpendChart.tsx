"use client";

import { useMemo, useState } from "react";
import { FaChartBar, FaChartLine } from "react-icons/fa";
import { addDays, daysBetween, longDate } from "../../lib/calendar";
import { formatRupees } from "../../lib/money";
import { Seg } from "../cash/CountCard";
import { cardStyle, COLOR } from "../cash/ui";

type Day = { date: string; amount_paise: number; count: number };

const compact = (paise: number) => {
  const r = paise / 100;
  return r >= 100000 ? `₹${(r / 100000).toFixed(r % 100000 ? 1 : 0)}L` : r >= 1000 ? `₹${(r / 1000).toFixed(r % 1000 ? 1 : 0)}k` : `₹${Math.round(r)}`;
};
const niceMax = (v: number) => { if (v <= 0) return 100; const p = 10 ** Math.floor(Math.log10(v)); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };

/** Spend day by day, as bars or as a line. Days with nothing are drawn as zero so the shape is honest. Hover or tap a day to read it. */
export default function SpendChart({ days, title = "Spend over time", bare }: { days: Day[]; title?: string; bare?: boolean }) {
  const [mode, setMode] = useState<"bars" | "line">("bars");
  const [hover, setHover] = useState<number | null>(null);
  const series = useMemo(() => {
    if (!days.length) return [] as Day[];
    const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
    const span = daysBetween(sorted[0].date, sorted[sorted.length - 1].date) + 1;
    if (span > 92) return sorted;
    const by = new Map(sorted.map((d) => [d.date, d]));
    return Array.from({ length: span }, (_, i) => { const date = addDays(sorted[0].date, i); return by.get(date) ?? { date, amount_paise: 0, count: 0 }; });
  }, [days]);
  const top = series.reduce((m, d) => Math.max(m, d.amount_paise), 0);
  const max = niceMax(top);
  const W = 640, H = 230, L = 52, R = 10, T = 14, B = 28;
  const iw = W - L - R, ih = H - T - B;
  const x = (i: number) => L + (series.length <= 1 ? iw / 2 : (i / (series.length - 1)) * iw);
  const slot = iw / Math.max(1, series.length);
  const y = (v: number) => T + ih - (v / max) * ih;
  const best = series.findIndex((d) => d.amount_paise === top);
  const shown = hover ?? (best >= 0 ? best : null);
  const d = shown !== null ? series[shown] : null;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const line = series.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.amount_paise).toFixed(1)}`).join(" ");
  const labelAt = series.length > 1 ? [0, Math.floor((series.length - 1) / 2), series.length - 1] : [0];

  return (
    <div style={bare ? { padding: "18px 20px 10px" } : { ...cardStyle, padding: "20px 24px", minWidth: 0 }}>
      <div className="d-flex flex-wrap align-items-start justify-content-between gap-2" style={{ marginBottom: 10 }}>
        <div>
          <div style={{ fontSize: 17, fontWeight: 700 }}>{title}</div>
          <div style={{ fontSize: 13.5, color: COLOR.mute, minHeight: 20 }}>{d ? <>{longDate(d.date)} · <strong style={{ color: COLOR.ink }}>{formatRupees(d.amount_paise)}</strong> · {d.count} {d.count === 1 ? "entry" : "entries"}{hover === null && d.amount_paise > 0 ? " · highest day" : ""}</> : "Nothing was spent in this period"}</div>
        </div>
        <Seg label="Chart type" value={mode} onChange={setMode} options={[{ value: "bars", label: <span className="d-inline-flex align-items-center gap-2"><FaChartBar size={12} />Bars</span> }, { value: "line", label: <span className="d-inline-flex align-items-center gap-2"><FaChartLine size={12} />Line</span> }]} />
      </div>
      {series.length === 0 ? <div style={{ padding: "40px 0", textAlign: "center", color: COLOR.mute }}>No expenses to draw.</div> : (
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Spending over ${series.length} days, the highest day was ${formatRupees(top)}`} onMouseLeave={() => setHover(null)} style={{ display: "block" }}>
          <defs><linearGradient id="spendArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--accent)" stopOpacity="0.32" /><stop offset="100%" stopColor="var(--accent)" stopOpacity="0" /></linearGradient></defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--border-color)" strokeDasharray={t === 0 ? undefined : "3 5"} />
              <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--text-secondary)">{compact(t)}</text>
            </g>
          ))}
          {mode === "bars" ? series.map((p, i) => {
            const w = Math.max(3, Math.min(34, slot * 0.62)); const h = Math.max(p.amount_paise > 0 ? 3 : 0, (p.amount_paise / max) * ih);
            return (
              <g key={p.date} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
                <rect x={L + i * slot} y={T} width={slot} height={ih} fill="transparent" />
                <rect x={L + i * slot + (slot - w) / 2} y={T + ih - h} width={w} height={h} rx={Math.min(6, w / 2)} fill="var(--accent)" opacity={shown === null || shown === i ? 1 : 0.45} />
              </g>
            );
          }) : (
            <>
              <path d={`${line} L${x(series.length - 1)},${T + ih} L${x(0)},${T + ih} Z`} fill="url(#spendArea)" />
              <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              {series.map((p, i) => (
                <g key={p.date} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
                  <rect x={x(i) - slot / 2} y={T} width={slot} height={ih} fill="transparent" />
                  {(series.length <= 31 || i === shown) && <circle cx={x(i)} cy={y(p.amount_paise)} r={i === shown ? 5 : 3} fill={i === shown ? "var(--accent)" : "var(--bg-surface)"} stroke="var(--accent)" strokeWidth="2" />}
                </g>
              ))}
            </>
          )}
          {labelAt.map((i) => <text key={i} x={mode === "bars" ? L + i * slot + slot / 2 : x(i)} y={H - 8} textAnchor={i === 0 && series.length > 1 ? "start" : i === series.length - 1 && series.length > 1 ? "end" : "middle"} fontSize="11" fill="var(--text-secondary)">{longDate(series[i].date).replace(/^\w+, /, "").replace(/ \d{4}$/, "")}</text>)}
        </svg>
      )}
    </div>
  );
}
