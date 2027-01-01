"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaBolt, FaCalendarCheck, FaClock, FaMoneyBillWave, FaUserTimes } from "react-icons/fa";
import type { Advance, AttendanceApi, PayLine, PayRun, PayProfile, PunchRow, Register, StaffDetail } from "../../lib/api/attendanceApi";
import { addMonths, dateTimeText, DAY_SHORT, flagText, longDay, minutesText, monthLabel, PAY_TYPE_TEXT, SOURCE_TEXT, STATUS_TEXT, timeText, weekdayOf } from "../../lib/attendanceText";
import { formatRupees } from "../../lib/money";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { Card, Kpi, Legend } from "./AttKit";
import { errText, Note, StatusPill, TONE } from "./shared";
import type { DayStatus } from "../../lib/api/attendanceApi";

const LEGEND: DayStatus[] = ["present", "half_day", "absent", "week_off", "holiday", "leave_paid", "incomplete"];
const EVENT_TEXT: Record<string, string> = {
  created: "Added", edited: "Details changed", disabled: "Switched off", enabled: "Switched on", left: "Marked as left", rejoined: "Took him back", transferred: "Moved to another outlet", pin_set: "PIN set", erased: "Personal details erased",
};

/** One person's month: the numbers, a calendar with every day, and the days that need a look. */
export function StaffMonth({ api, person, today }: { api: AttendanceApi; person: StaffDetail; today: string }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [reg, setReg] = useState<Register | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => { try { setReg(await api.register(month, "all")); setError(null); } catch (e) { setError(errText(e)); } }, [api, month]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  const me = reg?.people.find((p) => p.employee_id === person.id) ?? null;
  const offset = reg ? weekdayOf(reg.days[0]) : 0;
  const joined = person.joining_date.slice(0, 7);
  const attention = useMemo(() => (me && reg ? reg.days.map((d, i) => ({ d, c: me.cells[i] })).filter(({ c }) => c && (c.flags.length > 0 || c.unmarked || c.status === "incomplete")) : []), [me, reg]);

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex align-items-center gap-2">
        <button type="button" className="pos-pill" aria-label="Previous month" disabled={month <= joined} onClick={() => { setReg(null); setMonth(addMonths(month, -1)); }}>‹</button>
        <div className="fw-bold" style={{ minWidth: 150, textAlign: "center" }}>{monthLabel(month)}</div>
        <button type="button" className="pos-pill" aria-label="Next month" disabled={month >= today.slice(0, 7)} onClick={() => { setReg(null); setMonth(addMonths(month, 1)); }}>›</button>
      </div>
      {error && !reg ? <ErrorState message={error} onRetry={() => void load()} /> : !reg ? <LoadingState label="Opening the month..." /> : !me ? <Note>He has no days in {monthLabel(month)}.</Note> : (
        <>
          <div className="row g-3">
            <div className="col-6 col-md-3"><Kpi icon={<FaCalendarCheck />} tone="good" label="Came" value={me.totals.present + me.totals.on_duty} unit={me.totals.half_day ? ` + ${me.totals.half_day} half` : undefined} hint={`of ${me.totals.days_counted} days`} /></div>
            <div className="col-6 col-md-3"><Kpi icon={<FaUserTimes />} tone={me.totals.absent ? "bad" : "plain"} label="Absent" value={me.totals.absent} hint={`${me.totals.leave_paid + me.totals.leave_sick + me.totals.leave_casual + me.totals.leave_unpaid} on leave`} /></div>
            <div className="col-6 col-md-3"><Kpi icon={<FaClock />} tone={me.totals.late_count ? "warn" : "good"} label="Late" value={me.totals.late_count} hint={me.totals.late_minutes ? `${minutesText(me.totals.late_minutes)} in all` : "Always on time"} /></div>
            <div className="col-6 col-md-3"><Kpi icon={<FaBolt />} tone="info" label="Days that count" value={me.totals.payable_days} hint={me.totals.overtime_minutes ? `Overtime ${minutesText(me.totals.overtime_minutes)}` : "For salary"} /></div>
          </div>
          <Card title="Every day" sub="Tap nothing here: this is to look at. Change a day from the Today or Month tab.">
            <div className="at-cal" role="grid" aria-label={`Days of ${monthLabel(month)}`}>
              {DAY_SHORT.map((d) => <div key={d} className="at-cal-h">{d}</div>)}
              {Array.from({ length: offset }, (_, i) => <div key={`o${i}`} />)}
              {reg.days.map((d, i) => {
                const c = me.cells[i]; const status = c?.status ?? null; const t = status ? TONE[STATUS_TEXT[status].tone] : null;
                const future = d > today;
                const title = `${longDay(d)}: ${status ? STATUS_TEXT[status].title : future ? "Not yet" : "Not marked"}${c?.in_at ? `, in ${timeText(c.in_at)}` : ""}${c?.out_at ? `, out ${timeText(c.out_at)}` : ""}`;
                return <div key={d} role="gridcell" title={title} aria-label={title} className={`at-cal-d${future ? " future" : ""}`} style={t ? { background: t.bg, color: t.fg, borderColor: `${t.edge}55` } : undefined}><small>{Number(d.slice(8))}</small><b>{status ? STATUS_TEXT[status].short : future ? "" : "?"}</b></div>;
              })}
            </div>
            <div className="mt-3"><Legend items={LEGEND.map((s) => ({ label: STATUS_TEXT[s].title, color: TONE[STATUS_TEXT[s].tone].edge }))} /></div>
          </Card>
          {attention.length > 0 && (
            <Card title="Days to look at" sub="Late, leaving early, a missing punch, or a day nobody marked.">
              <ul className="list-unstyled mb-0 d-flex flex-column gap-2" style={{ fontSize: "0.88rem" }}>
                {attention.map(({ d, c }) => (
                  <li key={d} className="d-flex flex-wrap align-items-center gap-2"><strong style={{ minWidth: 150 }}>{longDay(d)}</strong><StatusPill status={c.status} unmarked={c.unmarked} state={c.state} />
                    <span className="text-secondary">{[...(c.in_at ? [`in ${timeText(c.in_at)}`] : []), ...(c.out_at ? [`out ${timeText(c.out_at)}`] : []), ...c.flags.map(flagText)].join(" · ")}</span></li>
                ))}
              </ul>
            </Card>
          )}
          {reg.locked && <Note tone="info">This month is locked{reg.locked_by_name ? ` by ${reg.locked_by_name}` : ""}.</Note>}
        </>
      )}
    </div>
  );
}

/** How he is paid, what he owes, and what each month paid him. Only for people who may see payroll. */
export function StaffPay({ api, person }: { api: AttendanceApi; person: StaffDetail }) {
  const [state, setState] = useState<{ pay: PayProfile | null; advances: Advance[]; slips: Array<{ run: PayRun; line: PayLine }> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const [profiles, advances, runs] = await Promise.all([api.payProfiles(), api.advances({ employee_id: person.id }), api.payRuns()]);
        const paid = runs.filter((r) => r.status === "paid").slice(0, 6);
        const slips = (await Promise.all(paid.map((run) => api.payslip(run.id, person.id).then((s) => ({ run, line: s.line })).catch(() => null)))).filter((x): x is { run: PayRun; line: PayLine } => x !== null);
        if (live) setState({ pay: profiles.find((p) => p.employee_id === person.id) ?? null, advances, slips });
      } catch (e) { if (live) setError(errText(e)); }
    })();
    return () => { live = false; };
  }, [api, person.id]);
  if (error) return <ErrorState message={error} />;
  if (!state) return <LoadingState label="Opening pay..." />;
  const { pay, advances, slips } = state;
  const owed = advances.filter((a) => a.status === "open").reduce((x, a) => x + a.balance_paise, 0);
  return (
    <div className="d-flex flex-column gap-3">
      <div className="row g-3">
        <div className="col-12 col-md-6"><Kpi icon={<FaMoneyBillWave />} tone={pay?.pay_type ? "good" : "warn"} label="How he is paid" value={pay?.pay_type && pay.rate_paise !== null ? formatRupees(pay.rate_paise) : "Not set"} unit={pay?.pay_type ? ` ${PAY_TYPE_TEXT[pay.pay_type].unit}` : undefined} hint={pay?.pay_type ? PAY_TYPE_TEXT[pay.pay_type].title : "Set it in Payroll, Who gets how much"} /></div>
        <div className="col-12 col-md-6"><Kpi icon={<FaMoneyBillWave />} tone={owed ? "warn" : "plain"} label="He still owes" value={formatRupees(owed)} hint={owed ? "Advances being taken back" : "No advance running"} /></div>
      </div>
      <Card title="Paid months" sub="What each paid payroll gave him.">
        {slips.length === 0 ? <div className="text-secondary" style={{ fontSize: "0.88rem" }}>No month is paid yet.</div> : (
          <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
            {slips.map(({ run, line }) => <li key={run.id} className="d-flex justify-content-between"><span>{monthLabel(run.month)}<small className="text-secondary ms-2">{line.payable_days} of {line.days_in_month} days</small></span><strong className="at-num">{formatRupees(line.net_paise)}</strong></li>)}
          </ul>
        )}
      </Card>
      {advances.length > 0 && (
        <Card title="Advances" sub="Every advance he took.">
          <ul className="list-unstyled mb-0 d-flex flex-column gap-2" style={{ fontSize: "0.88rem" }}>
            {advances.map((a) => <li key={a.id} className="d-flex justify-content-between flex-wrap gap-2"><span>{longDay(a.given_on)}{a.note ? <small className="text-secondary ms-2">{a.note}</small> : null}</span><span><strong className="at-num">{formatRupees(a.amount_paise)}</strong><small className="text-secondary ms-2">{a.status === "open" ? `${formatRupees(a.balance_paise)} left` : a.closed_reason ?? "finished"}</small></span></li>)}
          </ul>
        </Card>
      )}
    </div>
  );
}

/** Everything that happened to this person: changes to his record, and his latest punches. */
export function StaffHistory({ api, person }: { api: AttendanceApi; person: StaffDetail }) {
  const [punches, setPunches] = useState<PunchRow[] | null>(null);
  useEffect(() => { let live = true; void api.punches({ employee_id: person.id, limit: 30 }).then((r) => { if (live) setPunches(r.data); }).catch(() => { if (live) setPunches([]); }); return () => { live = false; }; }, [api, person.id]);
  return (
    <div className="d-flex flex-column gap-3">
      <Card title="Changes to his record" sub="Who did what, and why.">
        <ol className="at-time">
          {person.history.map((h, i) => <li key={i}><strong>{EVENT_TEXT[h.action] ?? h.action}</strong><span className="text-secondary"> · {h.by_name ?? "The system"} · {dateTimeText(h.at)}</span>{h.reason && <div className="text-secondary" style={{ fontSize: "0.84rem" }}>{h.reason}</div>}</li>)}
        </ol>
      </Card>
      <Card title="Latest punches" sub="The last 30. Every punch is kept, even a removed one.">
        {!punches ? <LoadingState label="Opening punches..." /> : punches.length === 0 ? <div className="text-secondary" style={{ fontSize: "0.88rem" }}>No punch yet.</div> : (
          <ol className="at-time">
            {punches.map((p) => (
              <li key={p.id} style={{ opacity: p.ignored ? 0.6 : 1 }}>
                <strong>{p.direction === "in" ? "In" : p.direction === "out" ? "Out" : "Punch"}</strong><span className="text-secondary"> · {dateTimeText(p.at)} · {SOURCE_TEXT[p.source].title}{p.created_by_name ? ` by ${p.created_by_name}` : ""}</span>
                {p.ignored && <div style={{ fontSize: "0.82rem", color: "var(--fv-red)" }}>Removed{p.ignored_by_name ? ` by ${p.ignored_by_name}` : ""}{p.ignored_reason ? `: ${p.ignored_reason}` : ""}</div>}
                {p.note && <div className="text-secondary" style={{ fontSize: "0.82rem" }}>{p.note}</div>}
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
