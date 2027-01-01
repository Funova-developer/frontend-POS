"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaChevronLeft, FaChevronRight, FaDownload, FaLock, FaLockOpen } from "react-icons/fa";
import type { AttendanceApi, Cell, Register } from "../../lib/api/attendanceApi";
import { addMonths, dayNumber, daysText, minutesText, monthLabel, monthOf, registerStats, STATUS_TEXT, weekdayOf, DAY_SHORT } from "../../lib/attendanceText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import Select from "../ui/Select";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { Stat } from "../cash/shared";
import MarkDialog from "./MarkDialog";
import { errText, Note, PersonCell, saveBlob, Swatch, TONE } from "./shared";

const LEGEND = ["present", "half_day", "absent", "incomplete", "week_off", "holiday", "on_duty", "leave_paid", "leave_sick", "leave_casual", "leave_unpaid"] as const;

/** The whole month on one sheet: a row for each person, a box for each day. Click a box to see or change that day. */
export default function RegisterTab({ api, refreshKey, canMark, canLock, today, hidden, onChanged }: {
  api: AttendanceApi; refreshKey: number; canMark: boolean; canLock: boolean; today: string; hidden: ReadonlySet<string>; onChanged: () => void;
}) {
  const { busy, run } = useAction();
  const [month, setMonth] = useState(monthOf(today));
  const [scope, setScope] = useState<"all" | "active">("all");
  const [raw, setReg] = useState<Register | null>(null);
  const reg = useMemo<Register | null>(() => (raw && hidden.size ? { ...raw, people: raw.people.filter((p) => !hidden.has(p.employee_id)) } : raw), [raw, hidden]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; date: string } | null>(null);
  const [lock, setLock] = useState<"lock" | "reopen" | null>(null);
  const [lockError, setLockError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setReg(await api.register(month, scope)); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, month, scope]);
  useEffect(() => { const t = setTimeout(() => { setReg(null); void load(); }, 0); return () => clearTimeout(t); }, [load, refreshKey]);

  const stats = useMemo(() => registerStats(reg?.people ?? []), [reg]);
  const holidayOn = useMemo(() => new Map((reg?.holidays ?? []).map((h) => [h.date, h.name])), [reg]);
  const thisMonth = monthOf(today);

  const download = () => run(() => api.exportCsv(month), { errorTitle: "Could not download" }).then((r) => { if (r) saveBlob(r.blob, r.filename ?? `attendance-${month}.csv`); });
  const doLock = async (reason?: string) => {
    const r = await run(() => (lock === "lock" ? api.lockMonth(month, reason) : api.reopenMonth(month, reason ?? "")), { silent: true, onError: (m) => setLockError(m),
      success: lock === "lock" ? `${monthLabel(month)} is locked` : `${monthLabel(month)} is open again` });
    if (r) { setLock(null); setLockError(null); onChanged(); void load(); }
  };

  const cellLook = (c: Cell) => {
    if (!c.status) return { bg: "transparent", fg: "var(--text-secondary)", text: c.state === "upcoming" ? "" : "·", dashed: false };
    const t = TONE[STATUS_TEXT[c.status].tone];
    return { bg: t.bg, fg: t.fg, text: STATUS_TEXT[c.status].short, dashed: c.unmarked };
  };

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center gap-2">
        <div className="d-flex align-items-center gap-2">
          <button type="button" className="pos-pill" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><FaChevronLeft size={11} /></button>
          <div className="fw-bold px-2" style={{ minWidth: 150, textAlign: "center" }} aria-live="polite">{monthLabel(month)}</div>
          <button type="button" className="pos-pill" aria-label="Next month" disabled={month >= thisMonth} onClick={() => setMonth(addMonths(month, 1))}><FaChevronRight size={11} /></button>
          {month !== thisMonth && <button type="button" className="pos-pill" onClick={() => setMonth(thisMonth)}>This month</button>}
        </div>
        <div style={{ width: 210 }}><Select size="sm" value={scope} onValueChange={(v) => setScope(v as "all" | "active")} aria-label="Who to show" options={[{ value: "all", label: "Everyone who worked this month" }, { value: "active", label: "Only people working now" }]} /></div>
        <div className="ms-auto d-flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" leftIcon={<FaDownload />} loading={busy} onClick={() => void download()}>Spreadsheet</Button>
          {canLock && reg && !reg.locked && month < thisMonth && <Button size="sm" variant="soft" leftIcon={<FaLock />} onClick={() => { setLockError(null); setLock("lock"); }}>Lock the month</Button>}
          {canLock && reg?.locked && <Button size="sm" variant="warning-soft" leftIcon={<FaLockOpen />} onClick={() => { setLockError(null); setLock("reopen"); }}>Open the month again</Button>}
        </div>
      </div>

      {reg?.locked && <Note tone="warning"><FaLock className="me-2" aria-hidden="true" />{monthLabel(month)} is locked{reg.locked_by_name ? ` by ${reg.locked_by_name}` : ""}. The salary for it is fixed: days can be seen but not changed unless the owner opens the month.</Note>}

      {error && !reg ? <ErrorState message={error} onRetry={() => void load()} /> : !reg ? <LoadingState label="Opening the register..." /> : reg.people.length === 0 ? (
        <EmptyState title="Nobody worked this month" description="When staff are added and their days are marked or punched, they appear here." />
      ) : (
        <>
          <div className="row g-3">
            <div className="col-6 col-lg-3"><Stat icon={<span aria-hidden="true">P</span>} label="Days present" value={stats.present} hint={`${stats.half_day} half day${stats.half_day === 1 ? "" : "s"}`} tone="good" /></div>
            <div className="col-6 col-lg-3"><Stat icon={<span aria-hidden="true">A</span>} label="Days absent" value={stats.absent} hint={stats.unmarked ? `${stats.unmarked} only because nobody wrote them` : "All written"} tone={stats.absent ? "danger" : undefined} /></div>
            <div className="col-6 col-lg-3"><Stat icon={<span aria-hidden="true">L</span>} label="Times late" value={stats.late} hint="Past the grace time" tone={stats.late ? "warning" : undefined} /></div>
            <div className="col-6 col-lg-3"><Stat icon={<span aria-hidden="true">+</span>} label="Overtime" value={minutesText(stats.overtime)} hint={stats.incomplete ? `${stats.incomplete} day${stats.incomplete === 1 ? "" : "s"} with a missing out-punch` : "In total"} tone={stats.incomplete ? "warning" : undefined} /></div>
          </div>

          <div className="d-flex flex-wrap gap-3" aria-label="What the letters mean" role="group">
            {LEGEND.map((s) => <span key={s} className="d-inline-flex align-items-center gap-2" style={{ fontSize: "0.78rem" }}><Swatch status={s} size={22} />{STATUS_TEXT[s].title}</span>)}
          </div>

          <div className="table-responsive" style={{ maxHeight: "68vh" }}>
            <table className="w-100" style={{ borderCollapse: "separate", borderSpacing: 0, fontSize: "0.8rem" }}>
              <thead>
                <tr>
                  <th scope="col" style={{ position: "sticky", left: 0, top: 0, zIndex: 3, background: "var(--bg-table-head)", minWidth: 190, padding: "8px 12px", textAlign: "left" }}>Person</th>
                  {reg.days.map((d) => {
                    const off = weekdayOf(d) === 0; const hol = holidayOn.get(d); const isToday = d === reg.today;
                    return (
                      <th key={d} scope="col" title={hol ?? undefined} style={{ position: "sticky", top: 0, zIndex: 2, background: isToday ? "var(--accent)" : "var(--bg-table-head)", color: isToday ? "var(--accent-contrast)" : hol ? "var(--fv-blue)" : off ? "var(--text-secondary)" : undefined, padding: "4px 0", textAlign: "center", minWidth: 30, fontWeight: 600 }}>
                        <div>{dayNumber(d)}</div><div style={{ fontSize: "0.62rem", fontWeight: 500 }}>{DAY_SHORT[weekdayOf(d)].slice(0, 2)}</div>
                      </th>
                    );
                  })}
                  {[["P", "Present days"], ["H", "Half days"], ["A", "Absent days"], ["L", "Times late"], ["Pay", "Days to pay for"]].map(([h, t]) => (
                    <th key={h} scope="col" title={t} style={{ position: "sticky", top: 0, zIndex: 2, background: "var(--bg-table-head)", padding: "8px 8px", textAlign: "center", minWidth: 38 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {reg.people.map((p) => (
                  <tr key={p.employee_id}>
                    <th scope="row" style={{ position: "sticky", left: 0, zIndex: 1, background: "var(--bg-surface)", padding: "6px 12px", textAlign: "left", fontWeight: 400, borderBottom: "1px solid var(--border-color)" }}>
                      <PersonCell name={p.name} code={p.code} dim={p.employee_status !== "active"} line={!p.at_this_outlet ? "At another outlet now" : p.employee_status === "left" ? "Left" : p.employee_status === "disabled" ? "Switched off" : undefined} />
                    </th>
                    {p.cells.map((c, i) => {
                      const date = reg.days[i]; const look = cellLook(c);
                      const clickable = c.state !== "upcoming" && c.state !== "not_applicable";
                      const label = `${p.name}, ${date}: ${c.status ? STATUS_TEXT[c.status].title : "nothing written"}${c.worked ? `, worked ${minutesText(c.worked)}` : ""}`;
                      return (
                        <td key={date} style={{ padding: 2, borderBottom: "1px solid var(--border-color)", background: date === reg.today ? "var(--accent-soft)" : undefined, textAlign: "center" }}>
                          <button type="button" disabled={!clickable} aria-label={label} title={label} onClick={() => setOpen({ id: p.employee_id, date })}
                            style={{ width: 28, height: 28, borderRadius: 7, border: look.dashed ? `1.5px dashed ${look.fg}` : "1px solid transparent", background: look.bg, color: look.fg, fontWeight: 700, fontSize: look.text.length > 1 ? "0.62rem" : "0.74rem", cursor: clickable ? "pointer" : "default", padding: 0, position: "relative", opacity: clickable ? 1 : 0.35 }}>
                            {look.text}{c.manual && <span aria-hidden="true" style={{ position: "absolute", top: 2, right: 2, width: 5, height: 5, borderRadius: 999, background: "var(--accent)" }} />}
                          </button>
                        </td>
                      );
                    })}
                    {[p.totals.present, p.totals.half_day, p.totals.absent, p.totals.late_count].map((n, i) => <td key={i} className="text-center" style={{ borderBottom: "1px solid var(--border-color)", fontVariantNumeric: "tabular-nums" }}>{n}</td>)}
                    <td className="text-center fw-bold" style={{ borderBottom: "1px solid var(--border-color)", fontVariantNumeric: "tabular-nums" }}>{daysText(p.totals.payable_days)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-secondary" style={{ fontSize: "0.78rem" }}>A small dot on a box means a manager set that day by hand. A dashed box means nobody came and nobody wrote the day. &quot;Pay&quot; is the days a salary would be based on: half day counts half, week offs, holidays and paid leave count full. Salary itself is not worked out here.</div>
        </>
      )}

      {open && <MarkDialog api={api} employeeId={open.id} date={open.date} canMark={canMark} onClose={() => setOpen(null)} onChanged={() => { onChanged(); void load(); }} />}
      <ConfirmDialog open={lock === "lock"} title={`Lock ${monthLabel(month)}?`} description="Days nobody wrote are written down as absent, and nobody except the owner can change this month after that. Do this when salary is final." confirmLabel="Lock the month"
        requireReason reasonOptional reasonLabel="Note (optional)" submitting={busy} error={lockError} hint="The owner can open the month again, with a reason." onCancel={() => setLock(null)} onConfirm={(x) => void doLock(x.reason)} />
      <ConfirmDialog open={lock === "reopen"} title={`Open ${monthLabel(month)} again?`} description="Managers will be able to change days in this month again, within their usual limit. Say why it is being opened." confirmLabel="Open the month" requireReason
        submitting={busy} error={lockError} onCancel={() => setLock(null)} onConfirm={(x) => void doLock(x.reason)} />
    </div>
  );
}
