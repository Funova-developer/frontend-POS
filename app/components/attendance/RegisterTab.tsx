"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { FaChevronLeft, FaChevronRight, FaFileCsv, FaFilePdf, FaLock, FaLockOpen, FaSearch } from "react-icons/fa";
import type { AttendanceApi, Cell, Register } from "../../lib/api/attendanceApi";
import { addMonths, dayNumber, daysText, minutesText, monthLabel, monthOf, registerStats, STATUS_TEXT, weekdayOf, DAY_SHORT } from "../../lib/attendanceText";
import { filterRegister, registerCsv, registerPrintHtml, registerRoles, usedStatuses, type RegPerson } from "../../lib/attendanceRegister";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import Select from "../ui/Select";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import MarkDialog from "./MarkDialog";
import { errText, Note, saveBlob, Swatch, TONE } from "./shared";

type Layout = "names" | "dates";
const LAYOUT_KEY = "att-register-layout";

/** The whole month on one sheet. "Names down" is a line for each person; "Dates down" is a line for each day. Tap a box to see or fix that day. */
export default function RegisterTab({ api, outletId, outletName, refreshKey, canMark, canLock, today, punching, hidden, onChanged }: {
  api: AttendanceApi; outletId: string; outletName: string; refreshKey: number; canMark: boolean; canLock: boolean; today: string; punching: boolean; hidden: ReadonlySet<string>; onChanged: () => void;
}) {
  const { busy, run } = useAction();
  const uid = useId();
  const [month, setMonth] = useState(monthOf(today));
  const [scope, setScope] = useState<"all" | "active">("all");
  const [layout, setLayout] = useState<Layout>("names");
  const [q, setQ] = useState(""); const [role, setRole] = useState("");
  const [raw, setReg] = useState<Register | null>(null);
  const reg = useMemo<Register | null>(() => (raw && hidden.size ? { ...raw, people: raw.people.filter((p) => !hidden.has(p.employee_id)) } : raw), [raw, hidden]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; date: string } | null>(null);
  const [lock, setLock] = useState<"lock" | "reopen" | null>(null);
  const [lockError, setLockError] = useState<string | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);

  useEffect(() => { const t = setTimeout(() => { try { const v = localStorage.getItem(LAYOUT_KEY); if (v === "names" || v === "dates") setLayout(v); } catch { /* private mode: keep the default */ } }, 0); return () => clearTimeout(t); }, []);
  const pickLayout = (l: Layout) => { setLayout(l); try { localStorage.setItem(LAYOUT_KEY, l); } catch { /* not kept, still works */ } };

  const load = useCallback(async () => {
    try { setReg(await api.register(month, scope)); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, month, scope]);
  useEffect(() => { const t = setTimeout(() => { setReg(null); void load(); }, 0); return () => clearTimeout(t); }, [load, refreshKey]);

  const roles = useMemo(() => registerRoles(reg?.people ?? []), [reg]);
  const roleNow = roles.includes(role) ? role : "";
  const shown = useMemo<RegPerson[]>(() => filterRegister(reg?.people ?? [], q, roleNow), [reg, q, roleNow]);
  const stats = useMemo(() => registerStats(shown), [shown]);
  const legend = useMemo(() => usedStatuses(shown), [shown]);
  const holidayOn = useMemo(() => new Map((reg?.holidays ?? []).map((h) => [h.date, h.name])), [reg]);
  const thisMonth = monthOf(today);
  const filtered = q.trim() !== "" || roleNow !== "";
  const showRow = month !== thisMonth || filtered || (canLock && !!reg && (reg.locked || month < thisMonth));

  const downloadCsv = () => {
    if (!reg) return;
    saveBlob(new Blob([`\uFEFF${registerCsv(reg, shown)}`], { type: "text/csv;charset=utf-8" }), `attendance-register-${month}.csv`);
  };
  const printPdf = () => {
    if (!reg) return;
    const w = window.open("", "_blank");
    if (!w) { setPrintError("Your browser blocked the print window. Allow pop-ups for this site and try again."); return; }
    setPrintError(null);
    w.document.write(registerPrintHtml({ outlet: outletName, month, days: reg.days, holidays: reg.holidays, people: shown }));
    w.document.close(); w.focus(); w.print();
  };
  const doLock = async (reason?: string) => {
    const r = await run(() => (lock === "lock" ? api.lockMonth(month, reason) : api.reopenMonth(month, reason ?? "")), { silent: true, onError: (m) => setLockError(m),
      success: lock === "lock" ? `${monthLabel(month)} is locked` : `${monthLabel(month)} is open again` });
    if (r) { setLock(null); setLockError(null); onChanged(); void load(); }
  };

  const profile = (p: RegPerson) => `/attendance/staff/${p.employee_id}?outlet=${outletId}`;
  const box = (p: RegPerson, c: Cell, date: string) => {
    const clickable = c.state !== "upcoming" && c.state !== "not_applicable";
    const t = c.status ? TONE[STATUS_TEXT[c.status].tone] : null;
    const text = c.status ? STATUS_TEXT[c.status].short : "·";
    const label = `${p.name}, ${date}: ${c.status ? STATUS_TEXT[c.status].title : "nothing written"}${c.worked ? `, worked ${minutesText(c.worked)}` : ""}`;
    return (
      <button type="button" disabled={!clickable} aria-label={label} title={label} onClick={() => setOpen({ id: p.employee_id, date })}
        className={`at-rc${c.state === "upcoming" ? " up" : ""}${c.unmarked ? " dash" : ""}${c.manual ? " hand" : ""}${text.length > 1 ? " two" : ""}`}
        style={t ? { background: t.bg, color: t.fg, ...(c.unmarked ? { borderColor: t.fg } : {}) } : undefined}>{text}</button>
    );
  };
  const dayCls = (d: string) => `${d === reg?.today ? " today" : ""}${weekdayOf(d) === 0 ? " sun" : ""}${holidayOn.has(d) ? " hol" : ""}`;
  const nameLink = (p: RegPerson) => <Link href={profile(p)} className="at-rname">{p.name}</Link>;
  const roleLine = (p: RegPerson) => (!p.at_this_outlet ? "At another outlet now" : p.employee_status === "left" ? "Left" : p.employee_status === "disabled" ? "Switched off" : p.designation ?? p.code);

  return (
    <div className="d-flex flex-column gap-3">
      <div className="at-tools">
        <div className="at-field">
          <span className="at-lbl">Month</span>
          <div className="at-monthnav">
            <button type="button" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><FaChevronLeft size={11} /></button>
            <span aria-live="polite">{monthLabel(month)}</span>
            <button type="button" aria-label="Next month" disabled={month >= thisMonth} onClick={() => setMonth(addMonths(month, 1))}><FaChevronRight size={11} /></button>
          </div>
        </div>
        <div className="at-field grow">
          <label className="at-lbl" htmlFor={`${uid}-q`}>Find employee</label>
          <div className="at-search"><FaSearch aria-hidden="true" size={13} /><input id={`${uid}-q`} className="fv-input" placeholder="Name or code" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
        <div className="at-field" style={{ minWidth: 170 }}>
          <span className="at-lbl">Role</span>
          <Select value={roleNow} onValueChange={setRole} aria-label="Role" options={[{ value: "", label: "All roles" }, ...roles.map((r) => ({ value: r, label: r }))]} />
        </div>
        <div className="at-field">
          <span className="at-lbl">Layout</span>
          <div className="at-seg" role="group" aria-label="Layout">
            <button type="button" aria-pressed={layout === "names"} onClick={() => pickLayout("names")}>Names down</button>
            <button type="button" aria-pressed={layout === "dates"} onClick={() => pickLayout("dates")}>Dates down</button>
          </div>
        </div>
        <div className="at-field">
          <span className="at-lbl">Show</span>
          <button type="button" aria-pressed={scope === "active"} className={`at-toggle${scope === "active" ? " on" : ""}`} onClick={() => setScope(scope === "active" ? "all" : "active")}>Only people working now</button>
        </div>
        <div className="at-field">
          <span className="at-lbl">Take away</span>
          <div className="d-flex gap-2">
            <Button variant="secondary" leftIcon={<FaFileCsv />} onClick={downloadCsv} disabled={!reg || shown.length === 0}>CSV</Button>
            <Button variant="secondary" leftIcon={<FaFilePdf />} onClick={printPdf} disabled={!reg || shown.length === 0}>PDF</Button>
          </div>
        </div>
      </div>

      {showRow && <div className="d-flex flex-wrap align-items-center gap-2">
        {month !== thisMonth && <button type="button" className="pos-pill" onClick={() => setMonth(thisMonth)}>Go to this month</button>}
        {filtered && <button type="button" className="pos-pill" onClick={() => { setQ(""); setRole(""); }}>Clear search</button>}
        <div className="ms-auto d-flex flex-wrap gap-2">
          {canLock && reg && !reg.locked && month < thisMonth && <Button size="sm" variant="soft" leftIcon={<FaLock />} onClick={() => { setLockError(null); setLock("lock"); }}>Lock the month</Button>}
          {canLock && reg?.locked && <Button size="sm" variant="warning-soft" leftIcon={<FaLockOpen />} onClick={() => { setLockError(null); setLock("reopen"); }}>Open the month again</Button>}
        </div>
      </div>}

      {reg?.locked && <Note tone="warning"><FaLock className="me-2" aria-hidden="true" />{monthLabel(month)} is locked{reg.locked_by_name ? ` by ${reg.locked_by_name}` : ""}. The salary for it is fixed: days can be seen but not changed unless the owner opens the month.</Note>}
      {printError && <Note tone="warning">{printError}</Note>}

      {error && !reg ? <ErrorState message={error} onRetry={() => void load()} /> : !reg ? <LoadingState label="Opening the register..." /> : reg.people.length === 0 ? (
        <EmptyState title="Nobody worked this month" description="When staff are added and their days are marked or punched, they appear here." />
      ) : shown.length === 0 ? (
        <EmptyState title="Nobody matches" description="Try another name or choose All roles." />
      ) : (
        <>
          <div className="at-rsum" aria-label="Totals of the people shown">
            <div><b>{shown.length}</b><span>{shown.length === 1 ? "person" : "people"}</span></div>
            <div className="g"><b>{stats.present}</b><span>days present{stats.half_day ? ` + ${stats.half_day} half` : ""}</span></div>
            <div className={stats.absent ? "r" : ""}><b>{stats.absent}</b><span>days absent{stats.unmarked ? `, ${stats.unmarked} unwritten` : ""}</span></div>
            {punching && <div className={stats.late ? "a" : ""}><b>{stats.late}</b><span>times late</span></div>}
            {punching && <div className={stats.incomplete ? "a" : ""}><b>{minutesText(stats.overtime)}</b><span>{stats.incomplete ? `overtime, ${stats.incomplete} missing out-punch` : "overtime"}</span></div>}
          </div>

          <div className="at-rwrap" tabIndex={0} aria-label={`Attendance register for ${monthLabel(month)}`}>
            {layout === "names" ? (
              <table className="at-reg names">
                <thead>
                  <tr>
                    <th scope="col" className="c-name">Employee</th>
                    {[["P", "Present days"], ["H", "Half days"], ["A", "Absent days"], ["Pay", "Days a salary is based on"]].map(([h, t], i) => <th key={h} scope="col" title={t} className={`c-sum s${i + 1}`}>{h}</th>)}
                    {reg.days.map((d) => <th key={d} scope="col" title={holidayOn.get(d)} className={`c-day${dayCls(d)}`}><span>{dayNumber(d)}</span><small>{DAY_SHORT[weekdayOf(d)].slice(0, 1)}</small></th>)}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((p) => (
                    <tr key={p.employee_id} className={p.employee_status !== "active" ? "dim" : undefined}>
                      <th scope="row" className="c-name">{nameLink(p)}<small>{roleLine(p)}</small></th>
                      <td className="c-sum s1">{p.totals.present}</td><td className="c-sum s2 h">{p.totals.half_day}</td><td className={`c-sum s3${p.totals.absent ? " a" : ""}`}>{p.totals.absent}</td><td className="c-sum s4"><b>{daysText(p.totals.payable_days)}</b></td>
                      {p.cells.map((c, i) => <td key={reg.days[i]} className={`c-cell${dayCls(reg.days[i])}`}>{box(p, c, reg.days[i])}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="at-reg dates">
                <thead>
                  <tr>
                    <th scope="col" className="c-date">Date</th>
                    {shown.map((p) => <th key={p.employee_id} scope="col" className={`c-person${p.employee_status !== "active" ? " dim" : ""}`}>{nameLink(p)}<small>{p.designation ?? p.code}</small></th>)}
                  </tr>
                </thead>
                <tbody>
                  {reg.days.map((d, i) => (
                    <tr key={d} className={dayCls(d).trim() || undefined}>
                      <th scope="row" className={`c-date${dayCls(d)}`} title={holidayOn.get(d)}><b>{dayNumber(d)}</b><small>{DAY_SHORT[weekdayOf(d)]}</small></th>
                      {shown.map((p) => <td key={p.employee_id} className="c-cell">{box(p, p.cells[i], d)}</td>)}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" className="c-date">Total</th>
                    {shown.map((p) => (
                      <td key={p.employee_id} className="c-tot" title={`${p.name}: ${p.totals.present} present, ${p.totals.half_day} half, ${p.totals.absent} absent, ${daysText(p.totals.payable_days)} to pay for`}>
                        <span>P <b>{p.totals.present}</b></span><span>H <b>{p.totals.half_day}</b></span><span className={p.totals.absent ? "a" : ""}>A <b>{p.totals.absent}</b></span><span>Pay <b>{daysText(p.totals.payable_days)}</b></span>
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            )}
          </div>

          <div className="d-flex flex-wrap gap-3 align-items-center" role="group" aria-label="What the letters mean">
            {legend.map((s) => <span key={s} className="d-inline-flex align-items-center gap-2" style={{ fontSize: "0.78rem" }}><Swatch status={s} size={22} />{STATUS_TEXT[s].title}</span>)}
          </div>
          <div className="text-secondary" style={{ fontSize: "0.78rem" }}>A dot on a box means a manager set that day by hand. A dashed box means nobody came and nobody wrote the day. H is a half day. Pay is the days a salary would be based on: a half day counts half; week offs, holidays and paid leave count full. CSV and PDF hold the people you see here.</div>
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
