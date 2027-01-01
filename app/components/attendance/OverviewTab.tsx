"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaBolt, FaCalendarCheck, FaCalendarDay, FaChartLine, FaClock, FaExclamationCircle, FaPercent, FaStar, FaUmbrellaBeach, FaUserTimes } from "react-icons/fa";
import type { AttendanceApi, Overview } from "../../lib/api/attendanceApi";
import { addDays, minutesText } from "../../lib/attendanceText";
import { insightLines } from "../../lib/attendanceInsights";
import { ErrorState, LoadingState, EmptyState } from "../ui/StateBoxes";
import { BarRows, Card, Donut, Kpi, Legend, LineChart, WeekdayBars } from "./AttKit";
import RangePicker, { type Range } from "./RangePicker";
import { errText, PersonCell } from "./shared";

const short = (d: string) => `${Number(d.slice(8))} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(d.slice(5, 7)) - 1]}`;

/** How the team is doing over a stretch of days: the rate, a line for each day, who is regular, who is late, which weekdays people miss. */
export default function OverviewTab({ api, refreshKey, today, punching = true, hidden }: { api: AttendanceApi; refreshKey: number; today: string; punching?: boolean; hidden: ReadonlySet<string> }) {
  const [range, setRange] = useState<Range>({ from: `${today.slice(0, 7)}-01`, to: today });
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setData(await api.overview(range.from, range.to)); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, range]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  const weekdays = useMemo(() => (data ? [1, 2, 3, 4, 5, 6, 0].map((d) => data.weekdays.find((w) => w.weekday === d)?.absent ?? 0) : []), [data]);
  const picker = <div className="at-tools"><div className="at-field"><span className="at-lbl">Period</span><RangePicker today={today} value={range} onChange={(r) => { setData(null); setRange(r); }} /></div></div>;
  if (error && !data) return <div className="d-flex flex-column gap-3">{picker}<ErrorState message={error} onRetry={() => void load()} /></div>;
  if (!data) return <div className="d-flex flex-column gap-3">{picker}<LoadingState label="Counting..." /></div>;
  const k = data.kpi;
  if (k.people_count === 0) return <div className="d-flex flex-column gap-3">{picker}<EmptyState title="No staff in this period" description="Add people in the Staff tab. Their days are counted here." /></div>;
  const diff = k.rate !== null && k.previous_rate !== null ? Math.round((k.rate - k.previous_rate) * 10) / 10 : null;
  const sp = data.split; const counted = sp.came + sp.half_day + sp.absent + sp.leave + sp.off;
  const best = [...data.people].filter((p) => p.rate !== null && !hidden.has(p.employee_id)).sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0) || a.name.localeCompare(b.name)).slice(0, 6);
  const span = `${short(range.from)} to ${short(range.to)}`;
  const shownPeople = data.people.filter((p) => !hidden.has(p.employee_id));
  const needs = shownPeople.filter((p) => p.rate !== null && p.absent_days > 0).sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0) || b.absent_days - a.absent_days || a.name.localeCompare(b.name)).slice(0, 5);
  const lines = insightLines(data, hidden, punching);
  const LINE_ICON = { good: <FaStar />, warn: <FaCalendarDay />, bad: <FaUserTimes />, info: <FaChartLine /> } as const;
  const lateShown = data.late_leaders.filter((p) => !hidden.has(p.employee_id));

  return (
    <div className="d-flex flex-column gap-3">
      {picker}
      {lines.length > 0 && (
        <section className="at-ins" aria-label="What stands out">
          {lines.map((l) => <div key={l.text} className={`at-ins-i at-${l.tone}`}><span className="at-kpi-ico" aria-hidden="true">{LINE_ICON[l.tone]}</span><p>{l.text}</p></div>)}
        </section>
      )}
      <div className="at-kpis">
        <Kpi icon={<FaPercent />} tone="good" label="Attendance rate" value={k.rate === null ? "-" : k.rate} unit={k.rate === null ? undefined : "%"} bar={k.rate}
          hint={diff === null ? "Nothing to compare yet" : diff === 0 ? "Same as the period before" : `${diff > 0 ? "Up" : "Down"} ${Math.abs(diff)} points from the period before`} />
        {punching ? (
          <>
            <Kpi icon={<FaClock />} tone="info" label="Average day worked" value={k.average_worked_minutes ? minutesText(k.average_worked_minutes) : "-"} hint="For people who came" />
            <Kpi icon={<FaBolt />} tone="warn" label="Late arrivals" value={k.late_count} hint={k.late_minutes ? `${minutesText(k.late_minutes)} in all` : "Everyone on time"} />
          </>
        ) : (
          <>
            <Kpi icon={<FaCalendarCheck />} tone="info" label="Days present" value={sp.came + sp.half_day} hint={sp.half_day ? `${sp.half_day} of them half days` : "Full days"} />
            <Kpi icon={<FaUmbrellaBeach />} tone="plain" label="Days on leave" value={sp.leave} hint={`${sp.off} week off or holiday`} />
          </>
        )}
        <Kpi icon={<FaUserTimes />} tone={k.absent_days ? "bad" : "good"} label="Absent days" value={k.absent_days} hint={punching && k.overtime_minutes ? `${minutesText(k.overtime_minutes)} overtime` : `${k.people_count} people counted`} />
      </div>

      <div className="at-grid2">
        <Card title="Attendance each day" sub={`Share of people who came. ${span}.`}>
          <LineChart label="Attendance rate for each day" points={data.daily.map((d) => ({ label: short(d.date), value: d.rate }))} />
        </Card>
        <Card title="How the days went" sub={`${counted} person-days`}>
          <Donut centre={k.rate === null ? "-" : `${k.rate}%`} sub="came" parts={[
            { label: "Came", value: sp.came, color: "var(--fv-green-500)" }, { label: "Half day", value: sp.half_day, color: "var(--fv-blue)" },
            { label: "Absent", value: sp.absent, color: "var(--fv-red)" }, { label: "Leave", value: sp.leave, color: "var(--fv-amber)" }, { label: "Off", value: sp.off, color: "var(--border-color)" }]} />
          <div className="mt-3"><Legend items={[
            { label: "Came", color: "var(--fv-green-500)", value: sp.came }, { label: "Half day", color: "var(--fv-blue)", value: sp.half_day }, { label: "Absent", color: "var(--fv-red)", value: sp.absent },
            { label: "Leave", color: "var(--fv-amber)", value: sp.leave }, { label: "Off", color: "var(--border-color)", value: sp.off }]} /></div>
        </Card>
      </div>

      <div className="at-grid2e">
        <Card title="Most regular" sub="Days they came out of the days they were meant to">
          <BarRows tone="good" max={100} rows={best.map((p) => ({ label: p.name, value: p.rate ?? 0, text: `${p.rate}%` }))} />
        </Card>
        <Card title="Worth a word" sub="People who missed the most days. Fewer is better.">
          {needs.length === 0 ? <div className="at-okline"><FaStar aria-hidden="true" /> Nobody missed a day in this period.</div> : (
            <BarRows tone="bad" max={Math.max(...needs.map((p) => p.absent_days))} rows={needs.map((p) => ({ label: p.name, value: p.absent_days, text: `${p.absent_days} absent` }))} />
          )}
        </Card>
      </div>

      <div className={punching ? "at-grid2e" : undefined}>
        <Card title="Days people miss" sub="Absent days added up for each weekday. The tallest bar is the day to plan for.">
          <WeekdayBars values={weekdays} />
        </Card>
        {punching && (
          <Card title="Late most often" sub="Times someone came after the grace time">
            {lateShown.length === 0 ? <div className="at-okline"><FaStar aria-hidden="true" /> Nobody was late in this period.</div> : (
              <div className="d-flex flex-column gap-2">
                {lateShown.map((p) => <div key={p.employee_id} className="d-flex align-items-center justify-content-between gap-3"><PersonCell name={p.name} tone="warning" /><strong className="at-num">{p.late_count} time{p.late_count === 1 ? "" : "s"}</strong></div>)}
              </div>
            )}
          </Card>
        )}
      </div>

      <details className="at-card at-more at-all">
        <summary><FaExclamationCircle aria-hidden="true" className="me-2" />Everyone in this period ({shownPeople.length})</summary>
        <div className="at-tbl mt-3 table-responsive">
          <table className="pos-table w-100">
            <thead><tr><th>Person</th><th style={{ minWidth: 140 }}>Attendance</th><th className="text-end">Came</th><th className="text-end">Absent</th>{punching && <th className="text-end">Late</th>}{punching && <th className="text-end">Overtime</th>}<th className="text-end">Days to pay</th></tr></thead>
            <tbody>
              {[...shownPeople].sort((a, b) => a.name.localeCompare(b.name)).map((p) => (
                <tr key={p.employee_id}>
                  <td><div className="fw-semibold">{p.name}</div><div className="text-secondary" style={{ fontSize: "0.76rem" }}>{p.designation ?? p.code}</div></td>
                  <td>{p.rate === null ? <span className="text-secondary">-</span> : <div className={`d-flex align-items-center gap-2 ${p.rate >= 90 ? "at-good" : p.rate >= 75 ? "at-warn" : "at-bad"}`}><div className="at-bar flex-grow-1 m-0" role="presentation"><i style={{ width: `${p.rate}%` }} /></div><strong className="at-num" style={{ minWidth: 42, textAlign: "right" }}>{p.rate}%</strong></div>}</td>
                  <td className="text-end at-num">{p.came_days}</td>
                  <td className="text-end at-num" style={{ color: p.absent_days ? "var(--fv-red)" : undefined, fontWeight: p.absent_days ? 700 : undefined }}>{p.absent_days}</td>
                  {punching && <td className="text-end at-num">{p.late_count}</td>}
                  {punching && <td className="text-end at-num">{p.overtime_minutes ? minutesText(p.overtime_minutes) : "-"}</td>}
                  <td className="text-end at-num fw-bold">{p.payable_days}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <div className="at-tab-note">Week offs, holidays, leaves and days that have not come are left out of the rate. Compared with {short(addDays(range.from, -(data.days)))} to {short(addDays(range.from, -1))}.</div>
    </div>
  );
}
