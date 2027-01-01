"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaBolt, FaCalendarCheck, FaClock, FaPercent, FaUmbrellaBeach, FaUserTimes } from "react-icons/fa";
import type { AttendanceApi, Overview } from "../../lib/api/attendanceApi";
import { addDays, minutesText } from "../../lib/attendanceText";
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
  const picker = <RangePicker today={today} value={range} onChange={(r) => { setData(null); setRange(r); }} />;
  if (error && !data) return <div className="d-flex flex-column gap-3">{picker}<ErrorState message={error} onRetry={() => void load()} /></div>;
  if (!data) return <div className="d-flex flex-column gap-3">{picker}<LoadingState label="Counting..." /></div>;
  const k = data.kpi;
  if (k.people_count === 0) return <div className="d-flex flex-column gap-3">{picker}<EmptyState title="No staff in this period" description="Add people in the Staff tab. Their days are counted here." /></div>;
  const diff = k.rate !== null && k.previous_rate !== null ? Math.round((k.rate - k.previous_rate) * 10) / 10 : null;
  const sp = data.split; const counted = sp.came + sp.half_day + sp.absent + sp.leave + sp.off;
  const best = [...data.people].filter((p) => p.rate !== null && !hidden.has(p.employee_id)).sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0) || a.name.localeCompare(b.name)).slice(0, 6);
  const span = `${short(range.from)} to ${short(range.to)}`;

  return (
    <div className="d-flex flex-column gap-3">
      {picker}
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
        <Card title="Days people miss" sub="Absent days added up for each weekday. The tallest bar is the day to plan for.">
          <WeekdayBars values={weekdays} />
        </Card>
      </div>

      {punching && (
      <Card title="Late most often" sub="Times someone came after the grace time">
        {data.late_leaders.filter((p) => !hidden.has(p.employee_id)).length === 0 ? <div className="text-secondary">Nobody was late in this period.</div> : (
          <div className="d-flex flex-column gap-2">
            {data.late_leaders.filter((p) => !hidden.has(p.employee_id)).map((p) => <div key={p.employee_id} className="d-flex align-items-center justify-content-between gap-3"><PersonCell name={p.name} tone="warning" /><strong className="at-num">{p.late_count} time{p.late_count === 1 ? "" : "s"}</strong></div>)}
          </div>
        )}
      </Card>
      )}
      <div className="at-tab-note">Week offs, holidays, leaves and days that have not come are left out of the rate. Compared with {short(addDays(range.from, -(data.days)))} to {short(addDays(range.from, -1))}.</div>
    </div>
  );
}
