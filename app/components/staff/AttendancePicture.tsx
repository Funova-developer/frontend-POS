"use client";

import { FaCalendarCheck } from "react-icons/fa";
import type { LeaveBalance, PersonTotals, Register } from "../../lib/api/attendanceApi";
import { daysText, LEAVE_KIND_TEXT, LEAVE_KINDS, longDay, minutesText, STATUS_TEXT, timeText } from "../../lib/attendanceText";
import { attendanceRate, barHeight, KIND_COLOR, kindOf, weeksOf, type DayKind } from "../../lib/staffAttendance";
import "../../staff.css";
import "../../staffProfile.css";

const KIND_TITLE: Record<DayKind, string> = {
  present: "Present", half: "Half day", absent: "Absent", leave: "On leave", off: "Week off", holiday: "Holiday", problem: "Missing punch", none: "Not counted",
};
const LEGEND: DayKind[] = ["present", "half", "absent", "leave", "off", "holiday", "problem"];

/** One person's month in pictures: numbers, a calendar in colours, hours worked each day and the leave left. Used on the staff profile and on the attendance screens. */
export default function AttendancePicture({ person, register, balance, shiftName }: { person: PersonTotals & { cells: Register["people"][number]["cells"] }; register: Register; balance: LeaveBalance | null; shiftName: string | null }) {
  const t = person.totals;
  const leaveDays = t.leave_paid + t.leave_sick + t.leave_casual + t.leave_unpaid;
  const rate = attendanceRate(t);
  const days = register.days.map((d, i) => ({ date: d, cell: person.cells[i] }));
  const byDate = new Map(days.map((d) => [d.date, d.cell]));
  const maxWorked = Math.max(0, ...days.map((d) => d.cell?.worked ?? 0));
  const weeks = weeksOf(register.days);
  const tip = (date: string) => {
    const c = byDate.get(date);
    if (!c || !c.status) return `${longDay(date)}: nothing recorded`;
    const txt = STATUS_TEXT[c.status]?.title ?? c.status;
    const hours = c.worked > 0 ? `, ${minutesText(c.worked)} worked` : "";
    const times = c.in_at ? `, in ${timeText(c.in_at)}${c.out_at ? ` out ${timeText(c.out_at)}` : ""}` : "";
    return `${longDay(date)}: ${txt}${times}${hours}`;
  };

  return (
    <div className="d-flex flex-column gap-3">
      <div className="sp-kpis">
        <div className="sp-kpi" style={{ "--k": "#16a34a" } as React.CSSProperties}>
          <span className="sp-ring" style={{ "--p": `${rate ?? 0}` } as React.CSSProperties} aria-hidden><b>{rate === null ? "–" : `${rate}%`}</b></span>
          <span><span className="n">Attendance</span><span className="l">of the days counted</span></span>
        </div>
        <Kpi color="#16a34a" n={daysText(t.present + t.on_duty)} label="Days present" sub={t.half_day ? `+ ${daysText(t.half_day)} half ${t.half_day === 1 ? "day" : "days"}` : undefined} />
        <Kpi color="#dc2626" n={daysText(t.absent + t.unmarked_absent)} label="Days absent" sub={t.unmarked_absent ? `${t.unmarked_absent} not marked yet` : undefined} />
        <Kpi color="#2563eb" n={daysText(leaveDays)} label="Days on leave" />
        <Kpi color="#d97706" n={String(t.late_count)} label="Times late" sub={t.late_minutes ? `${minutesText(t.late_minutes)} in all` : undefined} />
        <Kpi color="#7c3aed" n={minutesText(t.worked_minutes)} label="Hours worked" sub={t.overtime_minutes ? `${minutesText(t.overtime_minutes)} overtime` : undefined} />
      </div>

      <div className="sp-att-grid">
        <section className="sp-card" aria-label="Calendar">
          <header className="sp-card-head"><h3>Month at a glance</h3><span className="sp-muted">{shiftName ?? "No shift"}</span></header>
          <div className="sp-cal" role="grid" aria-label="Days of the month">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d} className="sp-cal-h" role="columnheader">{d}</span>)}
            {weeks.flat().map((date, i) => {
              if (!date) return <span key={`b${i}`} className="sp-cal-blank" />;
              const c = byDate.get(date);
              const kind = kindOf(c?.status);
              const today = date === register.today;
              return (
                <span key={date} role="gridcell" className={`sp-cal-day ${today ? "today" : ""} ${kind === "none" ? "none" : ""}`} style={{ "--k": KIND_COLOR[kind] } as React.CSSProperties} title={tip(date)} aria-label={tip(date)}>
                  {Number(date.slice(8, 10))}
                  {c?.flags?.length ? <i className="sp-cal-flag" aria-hidden /> : null}
                </span>
              );
            })}
          </div>
          <div className="sp-legend">
            {LEGEND.map((k) => <span key={k}><i style={{ background: KIND_COLOR[k] }} />{KIND_TITLE[k]}</span>)}
          </div>
        </section>

        <section className="sp-card" aria-label="Hours worked each day">
          <header className="sp-card-head"><h3>Hours worked each day</h3><span className="sp-muted">Tallest day: {minutesText(maxWorked)}</span></header>
          <div className="sp-bars" role="img" aria-label="Bar for every day of the month, as tall as the hours worked">
            {days.map(({ date, cell }) => {
              const kind = kindOf(cell?.status);
              const h = barHeight(cell?.worked ?? 0, maxWorked);
              return (
                <span key={date} className="sp-bar" title={tip(date)}>
                  <span className="sp-bar-track"><i style={{ height: `${h}%`, background: KIND_COLOR[kind] }} /></span>
                  <em>{Number(date.slice(8, 10))}</em>
                </span>
              );
            })}
          </div>
        </section>
      </div>

      <section className="sp-card" aria-label="Leave">
        <header className="sp-card-head"><h3>Leave this year</h3><span className="sp-muted">{balance ? balance.year : ""}</span></header>
        {!balance ? (
          <div className="sp-muted">Leave balance is not available.</div>
        ) : (
          <div className="sp-leave">
            {LEAVE_KINDS.map((k) => {
              const b = balance.kinds.find((x) => x.kind === k);
              if (!b) return null;
              const total = b.allowance ?? Math.max(1, b.used + b.pending);
              return (
                <div key={k} className="sp-leave-row">
                  <span className="name">{LEAVE_KIND_TEXT[k].title}</span>
                  <span className="track" aria-hidden>
                    <i className="used" style={{ width: `${Math.min(100, (b.used / total) * 100)}%` }} />
                    <i className="pend" style={{ width: `${Math.min(100 - Math.min(100, (b.used / total) * 100), (b.pending / total) * 100)}%` }} />
                  </span>
                  <span className="num">{daysText(b.used)}{b.allowance !== null ? ` of ${daysText(b.allowance)}` : ""} used{b.pending ? `, ${daysText(b.pending)} waiting` : ""}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function Kpi({ color, n, label, sub }: { color: string; n: string; label: string; sub?: string }) {
  return (
    <div className="sp-kpi" style={{ "--k": color } as React.CSSProperties}>
      <span className="sp-kpi-ico" aria-hidden><FaCalendarCheck size={13} /></span>
      <span><span className="n">{n}</span><span className="l">{label}</span>{sub && <span className="s">{sub}</span>}</span>
    </div>
  );
}
