"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaMoneyBillWave } from "react-icons/fa";
import type { Advance, AttendanceApi, LeaveBalance, PayLine, PayRun, PayProfile, PunchRow, Register, StaffDetail } from "../../lib/api/attendanceApi";
import { addMonths, dateTimeText, flagText, longDay, monthLabel, PAY_TYPE_TEXT, SOURCE_TEXT, timeText } from "../../lib/attendanceText";
import { formatRupees } from "../../lib/money";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import AttendancePicture from "../staff/AttendancePicture";
import { Card, Kpi } from "./AttKit";
import { errText, Note, StatusPill } from "./shared";

const EVENT_TEXT: Record<string, string> = {
  created: "Added", edited: "Details changed", disabled: "Switched off", enabled: "Switched on", left: "Marked as left", rejoined: "Took him back", transferred: "Moved to another outlet", pin_set: "PIN set", erased: "Personal details erased",
};

/** One person's month, in the same pictures as the staff profile: rate, days, a calendar, hours each day and leave left. */
export function StaffMonth({ api, person, today }: { api: AttendanceApi; person: StaffDetail; today: string }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [data, setData] = useState<{ reg: Register; balance: LeaveBalance | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { const [reg, balance] = await Promise.all([api.register(month, "all"), api.balance(person.id).catch(() => null)]); setData({ reg, balance }); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, month, person.id]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  const reg = data?.reg ?? null;
  const me = reg?.people.find((p) => p.employee_id === person.id) ?? null;
  const joined = person.joining_date.slice(0, 7);
  const attention = useMemo(() => (me && reg ? reg.days.map((d, i) => ({ d, c: me.cells[i] })).filter(({ c }) => c && (c.flags.length > 0 || c.unmarked || c.status === "incomplete")) : []), [me, reg]);

  return (
    <div className="d-flex flex-column gap-3">
      <div className="sp-month" role="group" aria-label="Month" style={{ alignSelf: "flex-start" }}>
        <button type="button" aria-label="Previous month" disabled={month <= joined} onClick={() => { setData(null); setMonth(addMonths(month, -1)); }}>‹</button>
        <strong>{monthLabel(month)}</strong>
        <button type="button" aria-label="Next month" disabled={month >= today.slice(0, 7)} onClick={() => { setData(null); setMonth(addMonths(month, 1)); }}>›</button>
      </div>
      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : !data || !reg ? <LoadingState label="Opening the month..." /> : !me ? <Note>He has no days in {monthLabel(month)}.</Note> : (
        <>
          <AttendancePicture person={me} register={reg} balance={data.balance} shiftName={person.shift_name} />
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
