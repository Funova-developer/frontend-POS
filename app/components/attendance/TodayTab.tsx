"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaCheck, FaCheckCircle, FaClock, FaExclamationTriangle, FaSearch, FaUserClock, FaUserTimes, FaUsers } from "react-icons/fa";
import type { AttendanceApi, Board, BoardPerson } from "../../lib/api/attendanceApi";
import { useAuth } from "../../context/AuthContext";
import { useAction } from "../../lib/useAction";
import { markableIds } from "../../lib/attendanceMark";
import { listAllUsers } from "../../lib/attendanceUsers";
import { flagText, minutesText, STATUS_TEXT, timeText } from "../../lib/attendanceText";
import Button from "../ui/Button";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import StatusChip from "../ui/StatusChip";
import { Stat } from "../cash/shared";
import AbsentDialog from "./AbsentDialog";
import BulkDialog from "./BulkDialog";
import MarkDialog from "./MarkDialog";
import { DayNav, errText, Note, PersonCell, StatusPill } from "./shared";

type Filter = "all" | "present" | "late" | "not_in" | "absent" | "away" | "fix";
const FILTER_TEXT: Record<Filter, string> = { all: "Everyone", present: "Came", late: "Late", not_in: "Not in yet", absent: "Absent", away: "Off or on leave", fix: "Needs fixing" };

const matches = (p: BoardPerson, f: Filter): boolean => {
  switch (f) {
    case "present": return p.status === "present" || p.status === "half_day" || p.status === "on_duty" || p.state === "working";
    case "late": return p.late_minutes > 0;
    case "not_in": return p.state === "not_in_yet";
    case "absent": return p.status === "absent";
    case "away": return p.status === "week_off" || p.status === "holiday" || (p.status?.startsWith("leave_") ?? false);
    case "fix": return p.status === "incomplete" || p.unmarked || p.state === "pending";
    default: return true;
  }
};

/** Who is in, who is late, who did not come: the screen a manager keeps open during the day. */
export default function TodayTab({ api, outletId, refreshKey, canMark, today, onChanged, onGo }: {
  api: AttendanceApi; outletId: string; refreshKey: number; canMark: boolean; today: string; onChanged: () => void; onGo: (tab: "punches") => void;
}) {
  const [date, setDate] = useState(today);
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState(false);
  const [absentFor, setAbsentFor] = useState<BoardPerson | null>(null);
  const { user } = useAuth();
  const { run } = useAction();
  const [visible, setVisible] = useState<Set<string> | null>(null);
  const needsUsers = !!board?.people.some((p) => p.user_id);
  // Who I may mark: people without a login, and login holders at my level or below (the people list hides everyone above me).
  useEffect(() => {
    if (!needsUsers) return;
    let live = true;
    void listAllUsers({ status: "active", outlet_id: outletId }).then((u) => { if (live) setVisible(new Set(u.map((x) => x.id))); }).catch(() => { if (live) setVisible(new Set()); });
    return () => { live = false; };
  }, [needsUsers, outletId, refreshKey]);

  const load = useCallback(async () => {
    try { setBoard(await api.board(date)); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, date]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  // The board of today refreshes by itself every minute, so a manager sees people arriving without pressing anything.
  useEffect(() => {
    if (date !== today) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => clearInterval(t);
  }, [date, today, load]);
  useEffect(() => { const t = setTimeout(() => setPicked(new Set()), 0); return () => clearTimeout(t); }, [date, refreshKey]);

  const people = useMemo(() => (board?.people ?? []).filter((p) => matches(p, filter) && (!q.trim() || `${p.name} ${p.code}`.toLowerCase().includes(q.trim().toLowerCase()))), [board, filter, q]);
  const canEdit = canMark && !!board?.can_edit && !board?.locked;
  const mine = useMemo(() => markableIds(board?.people ?? [], visible ?? new Set(), user?.id ?? null), [board, visible, user]);
  const selectable = people.filter((p) => p.employee_status === "active" && mine.has(p.employee_id));
  const quick = (p: BoardPerson, status: "present" | "half_day") => void run(() => api.mark(p.employee_id, date, { status, reason: "Marked by hand" }), { success: `${p.name}: ${status === "present" ? "Present" : "Half day"}`, onError: undefined }).then((r) => { if (r) { onChanged(); void load(); } });
  const allPicked = selectable.length > 0 && selectable.every((p) => picked.has(p.employee_id));
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  if (error && !board) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!board) return <LoadingState label="Opening the board..." />;
  const c = board.counts;
  const fix = board.people.filter((p) => matches(p, "fix")).length;

  return (
    <div className="d-flex flex-column gap-3">
      <DayNav date={date} today={today} onChange={setDate} />
      {board.holiday_name && <Note tone="info">Holiday today: {board.holiday_name}. Nobody needs to come.</Note>}
      {board.locked && <Note tone="warning">This month is locked. The days below can be seen but not changed (only the owner can open the month).</Note>}
      {board.unmatched_punches > 0 && (
        <Note tone="warning">
          <span className="d-inline-flex flex-wrap align-items-center gap-2"><FaExclamationTriangle aria-hidden="true" />{board.unmatched_punches} punch{board.unmatched_punches === 1 ? "" : "es"} came from a machine but no staff member has that machine number.
            <button type="button" className="btn btn-link p-0 align-baseline" onClick={() => onGo("punches")}>See them</button></span>
        </Note>
      )}

      <div className="row g-3">
        <div className="col-6 col-lg-3"><Stat icon={<FaCheckCircle />} label={board.is_today ? "Came today" : "Came"} value={c.present + c.half_day} hint={`of ${c.total} staff${c.inside_now ? ` · ${c.inside_now} inside now` : ""}`} tone="good" onClick={() => setFilter("present")} /></div>
        <div className="col-6 col-lg-3"><Stat icon={<FaClock />} label="Came late" value={c.late} hint={c.late ? "Past the grace time" : "Everyone on time"} tone={c.late ? "warning" : undefined} onClick={() => setFilter("late")} /></div>
        <div className="col-6 col-lg-3"><Stat icon={<FaUserClock />} label={board.is_today ? "Not in yet" : "Not marked"} value={c.not_in_yet} hint={board.is_today ? "Their shift may not have started" : "Nobody wrote these days"} tone={c.not_in_yet ? "warning" : undefined} onClick={() => setFilter("not_in")} /></div>
        <div className="col-6 col-lg-3"><Stat icon={<FaUserTimes />} label="Absent" value={c.absent} hint={`${c.week_off} week off · ${c.on_leave} on leave`} tone={c.absent ? "danger" : undefined} onClick={() => setFilter("absent")} /></div>
      </div>

      <div className="d-flex flex-wrap align-items-center gap-2">
        <div className="d-flex flex-wrap gap-2 flex-grow-1" role="group" aria-label="Show">
          {(Object.keys(FILTER_TEXT) as Filter[]).filter((f) => f !== "fix" || fix > 0).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} className={`pos-pill ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>{FILTER_TEXT[f]}{f === "fix" && ` (${fix})`}</button>
          ))}
        </div>
        <div className="position-relative" style={{ width: 220 }}>
          <FaSearch className="position-absolute text-secondary" style={{ left: 12, top: 13 }} size={12} aria-hidden="true" />
          <input type="search" className="fv-input w-100" style={{ paddingLeft: 32 }} placeholder="Find a person" aria-label="Find a person" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {canEdit && picked.size > 0 && (
        <div className="d-flex flex-wrap align-items-center gap-2 rounded-3 px-3 py-2" style={{ background: "var(--accent-soft)" }} role="region" aria-label="Chosen people">
          <strong>{picked.size} chosen</strong>
          <Button size="sm" onClick={() => setBulk(true)}>Mark them together</Button>
          <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>Clear</Button>
        </div>
      )}

      {c.total === 0 ? (
        <EmptyState title="No staff yet" description="Add the people who work at this outlet in the Staff tab. They are then marked here every day." />
      ) : people.length === 0 ? (
        <EmptyState title="Nobody here" description={q ? "No one matches your search." : "No one fits this filter."} action={<Button variant="secondary" onClick={() => { setFilter("all"); setQ(""); }}>Show everyone</Button>} />
      ) : (
        <div className="table-responsive">
          <table className="pos-table w-100">
            <thead><tr>
              {canEdit && <th style={{ width: 36 }}><input type="checkbox" className="form-check-input" aria-label="Choose everyone shown" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(selectable.map((p) => p.employee_id)))} /></th>}
              <th>Person</th><th>Status</th><th className="text-nowrap">Came</th><th className="text-nowrap">Left</th><th className="text-nowrap">Worked</th><th />
            </tr></thead>
            <tbody>
              {people.map((p) => {
                const inactive = p.employee_status !== "active";
                return (
                  <tr key={p.employee_id} onClick={() => setOpen(p.employee_id)} style={{ cursor: "pointer" }}>
                    {canEdit && <td onClick={(e) => e.stopPropagation()}>{!inactive && mine.has(p.employee_id) && <input type="checkbox" className="form-check-input" aria-label={`Choose ${p.name}`} checked={picked.has(p.employee_id)} onChange={() => toggle(p.employee_id)} />}</td>}
                    <td><PersonCell name={p.name} code={p.code} dim={inactive} tone={p.status ? STATUS_TEXT[p.status].tone : "neutral"} line={[p.designation, p.shift_name && p.shift_time ? `${p.shift_name} ${p.shift_time}` : p.shift_name, inactive ? "Switched off" : null].filter(Boolean).join(" · ") || undefined} /></td>
                    <td>
                      <div className="d-flex flex-wrap align-items-center gap-1"><StatusPill status={p.status} unmarked={p.unmarked} state={p.state} text={p.state === "working" ? "Working now" : undefined} />
                        {p.late_minutes > 0 && <StatusChip tone="warning" dot={false}>Late {minutesText(p.late_minutes)}</StatusChip>}
                        {p.is_manual && <StatusChip tone="info" dot={false}>By a manager</StatusChip>}
                      </div>
                      {p.flags.length > 0 && <div className="text-secondary" style={{ fontSize: "0.76rem" }}>{p.flags.map(flagText).join(" · ")}</div>}
                    </td>
                    <td className="text-nowrap" style={{ fontVariantNumeric: "tabular-nums" }}>{timeText(p.in_at)}</td>
                    <td className="text-nowrap" style={{ fontVariantNumeric: "tabular-nums" }}>{p.inside_now ? <StatusChip tone="success">Inside</StatusChip> : timeText(p.out_at)}</td>
                    <td className="text-nowrap" style={{ fontVariantNumeric: "tabular-nums" }}>{p.worked_minutes ? minutesText(p.worked_minutes) : "-"}</td>
                    <td className="text-end text-nowrap" onClick={(e) => e.stopPropagation()}>
                      {canEdit && !inactive && mine.has(p.employee_id) && (
                        <span className="d-inline-flex gap-1 me-2">
                          <Button size="sm" variant={p.status === "present" ? "primary" : "soft"} leftIcon={<FaCheck />} onClick={() => quick(p, "present")} aria-label={`Mark ${p.name} present`}>Present</Button>
                          <Button size="sm" variant={p.status === "half_day" ? "primary" : "soft"} onClick={() => quick(p, "half_day")} aria-label={`Mark ${p.name} half day`}>Half day</Button>
                          <Button size="sm" variant={p.status === "absent" ? "danger" : "soft"} onClick={() => setAbsentFor(p)} aria-label={`Mark ${p.name} absent`}>Absent</Button>
                        </span>
                      )}
                      {canEdit && !inactive && !mine.has(p.employee_id) && <span className="text-secondary me-2" style={{ fontSize: "0.76rem" }} title="Someone above you marks this person">Above your level</span>}
                      <Button size="sm" variant="ghost" onClick={() => setOpen(p.employee_id)}>{canEdit && mine.has(p.employee_id) ? "Details" : "Open"}</Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="text-secondary d-flex align-items-center gap-2" style={{ fontSize: "0.78rem" }}><FaUsers aria-hidden="true" />{board.is_today ? "Today's board refreshes by itself every minute." : "This is how that day was written."} Times are shown in your device&apos;s clock.</div>

      {open && <MarkDialog api={api} employeeId={open} date={date} canMark={canMark && mine.has(open)} onClose={() => setOpen(null)} onChanged={() => { onChanged(); void load(); }} />}
      {absentFor && <AbsentDialog api={api} person={absentFor} date={date} onClose={() => setAbsentFor(null)} onDone={() => { onChanged(); void load(); }} />}
      {bulk && <BulkDialog api={api} date={date} ids={[...picked]} names={board.people.filter((p) => picked.has(p.employee_id)).map((p) => p.name)} onClose={() => setBulk(false)} onDone={() => { setPicked(new Set()); onChanged(); void load(); }} />}
    </div>
  );
}
