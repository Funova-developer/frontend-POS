"use client";

import type { CSSProperties, ReactNode } from "react";

export type KpiTone = "good" | "warn" | "bad" | "info" | "plain";

/** A number card: tinted icon, big coloured number, a hint and (optionally) a progress bar. Becomes a button when it has onClick. */
export function Kpi({ icon, label, value, unit, hint, tone = "plain", bar, on, onClick }: {
  icon: ReactNode; label: string; value: ReactNode; unit?: string; hint?: ReactNode; tone?: KpiTone; bar?: number | null; on?: boolean; onClick?: () => void;
}) {
  const inner = (
    <>
      <div className="at-kpi-top"><span className="at-kpi-ico" aria-hidden="true">{icon}</span>{label}</div>
      <div className="at-kpi-num">{value}{unit && <small>{unit}</small>}</div>
      {hint && <div className="at-kpi-hint">{hint}</div>}
      {bar !== undefined && bar !== null && <div className="at-bar" role="presentation"><i style={{ width: `${Math.max(0, Math.min(100, bar))}%` }} /></div>}
    </>
  );
  const cls = `at-kpi at-${tone}${on ? " on" : ""}`;
  return onClick ? <button type="button" className={cls} aria-pressed={!!on} onClick={onClick}>{inner}</button> : <div className={cls}>{inner}</div>;
}

export function Card({ title, sub, children, right }: { title: string; sub?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="at-card">
      <div className="d-flex justify-content-between align-items-start gap-2"><div><h3>{title}</h3>{sub && <div className="at-sub">{sub}</div>}</div>{right}</div>
      {children}
    </section>
  );
}

export const Legend = ({ items }: { items: Array<{ label: string; color: string; value?: ReactNode }> }) => (
  <div className="at-legend">{items.map((i) => <span key={i.label}><i className="at-dot" style={{ "--k": i.color } as CSSProperties} />{i.label}{i.value !== undefined && <strong className="ms-1 text-body">{i.value}</strong>}</span>)}</div>
);

/** A line for each day: the share of people who came. Days that have not come (or have nobody counted) break the line. */
export function LineChart({ points, label }: { points: Array<{ label: string; value: number | null }>; label: string }) {
  const W = 640; const H = 220; const L = 34; const R = 10; const T = 12; const B = 26;
  const n = points.length; const x = (i: number) => L + (n <= 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1)); const y = (v: number) => T + (1 - v / 100) * (H - T - B);
  let d = ""; let pen = false;
  points.forEach((p, i) => { if (p.value === null) { pen = false; return; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)} `; pen = true; });
  const step = Math.max(1, Math.ceil(n / 8));
  return (
    <svg className="at-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {[0, 25, 50, 75, 100].map((g) => <g key={g}><line x1={L} x2={W - R} y1={y(g)} y2={y(g)} stroke="var(--border-color)" strokeDasharray={g === 0 ? undefined : "3 4"} /><text x={L - 6} y={y(g) + 4} textAnchor="end">{g}%</text></g>)}
      {d && <path d={d} fill="none" stroke="var(--fv-green-500)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />}
      {points.map((p, i) => p.value !== null && <circle key={i} cx={x(i)} cy={y(p.value)} r={n > 40 ? 1.8 : 3.2} fill="var(--bg-surface)" stroke="var(--fv-green-500)" strokeWidth={2}><title>{`${p.label}: ${p.value}%`}</title></circle>)}
      {points.map((p, i) => i % step === 0 && <text key={`l${i}`} x={x(i)} y={H - 6} textAnchor="middle">{p.label}</text>)}
    </svg>
  );
}

/** A ring split by what happened; the total sits in the middle. */
export function Donut({ parts, centre, sub }: { parts: Array<{ label: string; value: number; color: string }>; centre: string; sub: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0); const R = 56; const C = 2 * Math.PI * R; let acc = 0;
  return (
    <svg className="at-chart" style={{ maxWidth: 190, margin: "0 auto" }} viewBox="0 0 160 160" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(", ")}>
      <circle cx="80" cy="80" r={R} fill="none" stroke="var(--bg-surface-muted)" strokeWidth="18" />
      {total > 0 && parts.filter((p) => p.value > 0).map((p) => {
        const len = (p.value / total) * C; const el = <circle key={p.label} cx="80" cy="80" r={R} fill="none" stroke={p.color} strokeWidth="18" strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`} strokeDashoffset={-acc} transform="rotate(-90 80 80)"><title>{`${p.label}: ${p.value}`}</title></circle>;
        acc += len; return el;
      })}
      <text x="80" y="78" textAnchor="middle" style={{ fontSize: 22, fontWeight: 700, fill: "var(--text-primary)" }}>{centre}</text>
      <text x="80" y="96" textAnchor="middle" style={{ fontSize: 10 }}>{sub}</text>
    </svg>
  );
}

/** One thin bar for each item: a name, a bar, a value. */
export function BarRows({ rows, tone = "plain", max }: { rows: Array<{ label: string; value: number; text?: string }>; tone?: KpiTone; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className={`at-${tone}`}>
      {rows.map((r) => <div className="at-pbar" key={r.label}><span className="text-truncate">{r.label}</span><div className="at-bar" role="presentation"><i style={{ width: `${Math.min(100, (r.value / top) * 100)}%` }} /></div><strong className="text-end at-num">{r.text ?? r.value}</strong></div>)}
    </div>
  );
}

/** Seven upright bars, one for each weekday (Monday first); the tallest is the day people miss most. */
export function WeekdayBars({ values }: { values: number[] }) {
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]; const top = Math.max(1, ...values); const H = 120;
  return (
    <svg className="at-chart" style={{ maxWidth: 420, margin: "0 auto" }} viewBox="0 0 320 160" role="img" aria-label={names.map((n, i) => `${n} ${values[i]}`).join(", ")}>
      {values.map((v, i) => { const h = (v / top) * H; const x = 14 + i * 43; return (
        <g key={names[i]}><rect x={x} y={8 + H - h} width="30" height={Math.max(h, v > 0 ? 3 : 0)} rx="6" fill={v === top && v > 0 ? "var(--fv-red)" : "var(--fv-amber)"} opacity={v === top && v > 0 ? 1 : 0.55}><title>{`${names[i]}: ${v} absent`}</title></rect>
          <text x={x + 15} y={H + 26} textAnchor="middle">{names[i]}</text><text x={x + 15} y={Math.max(12, 5 + H - h)} textAnchor="middle" style={{ fontWeight: 700, fill: "var(--text-primary)" }}>{v || ""}</text></g>
      ); })}
    </svg>
  );
}
