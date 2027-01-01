"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FaCheckCircle, FaClock, FaEllipsisH, FaExclamationTriangle, FaMugHot, FaSearch, FaUserClock, FaUserTimes, FaUsers } from "react-icons/fa";
import type { AttendanceApi, Board, BoardPerson } from "../../lib/api/attendanceApi";
import { useAuth } from "../../context/AuthContext";
import { useAction } from "../../lib/useAction";
import { markableIds } from "../../lib/attendanceMark";
import { boardCounts } from "../../lib/attendanceRank";
import { listAllUsers } from "../../lib/attendanceUsers";
import { flagText, minutesText, STATUS_TEXT, timeText } from "../../lib/attendanceText";
import Button from "../ui/Button";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import StatusChip from "../ui/StatusChip";
import { Kpi } from "./AttKit";
import AbsentDialog from "./AbsentDialog";
import GuideCard from "./GuideCard";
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
export default function TodayTab({ api, outletId, refreshKey, canMark, canManage, today, punching = true, hidden, onChanged, onGo }: {
  api: AttendanceApi; outletId: string; refreshKey: number; canMark: boolean; canManage: boolean; today: string; punching?: boolean; hidden: ReadonlySet<string>; onChanged: () => void; onGo: (tab: "team" | "setup" | "insights") => void;
}) {
  const [date, setDate] = useState(today);
  const [raw, setBoard] = useState<Board | null>(null);
  // People above this person are left out, and the counts are worked out again from who is left.
  const board = useMemo<Board | null>(() => { if (!raw || hidden.size === 0) return raw; const people = raw.people.filter((p) => !hidden.has(p.employee_id)); return { ...raw, people, counts: boardCounts(people) }; }, [raw, hidden]);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState(false);
  const [ask, setAsk] = useState<{ p: BoardPerson; status: "present" | "half_day" | "absent" } | null>(null);
  const { user } = useAuth();
  const router = useRouter();
  const goProfile = (id: string) => router.push(`/attendance/staff/${id}?outlet=${outletId}`);
  const filterText = (f: Filter) => (f === "not_in" && !punching ? "Not marked yet" : FILTER_TEXT[f]);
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
  // The first mark of a day is one tap, whatever it is, and needs no reason. Changing a day that already says something asks why.
  const tap = (p: BoardPerson, status: "present" | "half_day" | "absent") => {
    if (p.status === status && !p.unmarked) return;
    const first = !p.status || p.unmarked;
    if (first) { void run(() => api.mark(p.employee_id, date, { status, reason: "Marked by hand" }), { success: `${p.name}: ${STATUS_TEXT[status].title}` }).then((r) => { if (r) { onChanged(); void load(); } }); return; }
    setAsk({ p, status });
  };
  const allPicked = selectable.length > 0 && selectable.every((p) => picked.has(p.employee_id));
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  if (error && !board) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!board) return <LoadingState label="Opening the board..." />;
  const c = board.counts;
  if (c.total === 0) return <GuideCard canManage={canManage} onTeam={() => onGo("team")} onSetup={() => onGo("setup")} />;
  const fix = board.people.filter((p) => matches(p, "fix")).length;

  return (
    <div className="d-flex flex-column gap-3">
      <DayNav date={date} today={today} onChange={setDate} />
      {board.holiday_name && <Note tone="info">Holiday today: {board.holiday_name}. Nobody needs to come.</Note>}
      {board.locked && <Note tone="warning">This month is locked. The days below can be seen but not changed (only the owner can open the month).</Note>}
      {punching && board.unmatched_punches > 0 && (
        <Note tone="warning">
          <span className="d-inline-flex flex-wrap align-items-center gap-2"><FaExclamationTriangle aria-hidden="true" />{board.unmatched_punches} punch{board.unmatched_punches === 1 ? "" : "es"} came from a machine but no staff member has that machine number.
            <button type="button" className="btn btn-link p-0 align-baseline" onClick={() => onGo("insights")}>See them</button></span>
        </Note>
      )}

      <div className="at-kpis">
        <Kpi icon={<FaCheckCircle />} tone="good" label={board.is_today ? "Came today" : "Came"} value={c.present + c.half_day} hint={`of ${c.total} staff${c.inside_now ? ` · ${c.inside_now} inside now` : ""}`} bar={c.total ? ((c.present + c.half_day) / c.total) * 100 : 0} on={filter === "present"} onClick={() => setFilter(filter === "present" ? "all" : "present")} />
        {punching && <Kpi icon={<FaClock />} tone={c.late ? "warn" : "good"} label="Came late" value={c.late} hint={c.late ? "Past the grace time" : "Everyone on time"} on={filter === "late"} onClick={() => setFilter(filter === "late" ? "all" : "late")} />}
        <Kpi icon={<FaUserClock />} tone={c.not_in_yet ? "info" : "good"} label={punching && board.is_today ? "Not in yet" : "Not marked yet"} value={c.not_in_yet} hint={c.not_in_yet ? (punching && board.is_today ? "Their shift may not have started" : "Waiting for you") : "Everyone is marked"} on={filter === "not_in"} onClick={() => setFilter(filter === "not_in" ? "all" : "not_in")} />
        <Kpi icon={<FaUserTimes />} tone={c.absent ? "bad" : "plain"} label="Absent" value={c.absent} hint={c.absent ? "Marked absent" : "Nobody absent"} on={filter === "absent"} onClick={() => setFilter(filter === "absent" ? "all" : "absent")} />
        <Kpi icon={<FaMugHot />} tone="plain" label="Off or on leave" value={c.week_off + c.on_leave} hint={`${c.week_off} week off · ${c.on_leave} on leave`} on={filter === "away"} onClick={() => setFilter(filter === "away" ? "all" : "away")} />
      </div>

      <div className="d-flex flex-wrap align-items-center gap-2">
        <div className="d-flex flex-wrap gap-2 flex-grow-1" role="group" aria-label="Show">
          {(Object.keys(FILTER_TEXT) as Filter[]).filter((f) => (f !== "fix" || fix > 0) && (f !== "late" || punching)).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} className={`pos-pill ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>{filterText(f)}{f === "fix" && ` (${fix})`}</button>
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
        <EmptyState title="No staff yet" description="Add the people who work at this outlet in the Team tab. They are then marked here every day." />
      ) : people.length === 0 ? (
        <EmptyState title="Nobody here" description={q ? "No one matches your search." : "No one fits this filter."} action={<Button variant="secondary" onClick={() => { setFilter("all"); setQ(""); }}>Show everyone</Button>} />
      ) : (
        <div className={`at-tlist${punching ? "" : " manual"}`} role="table" aria-label="Staff today">
          <div className={`at-trow head${canEdit ? "" : " nobox"}`} role="row">
            {canEdit && <span role="columnheader"><input type="checkbox" className="form-check-input" aria-label="Choose everyone shown" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(selectable.map((p) => p.employee_id)))} /></span>}
            <span role="columnheader">Person</span><span role="columnheader">Today</span>
            {punching && <><span className="at-punchcol" role="columnheader">Came</span><span className="at-punchcol" role="columnheader">Left</span><span className="at-punchcol" role="columnheader">Worked</span></>}
            <span className="text-end" role="columnheader">{canEdit ? "Mark the day" : ""}</span>
          </div>
          {people.map((p) => {
            const inactive = p.employee_status !== "active"; const mineRow = mine.has(p.employee_id); const you = !!p.user_id && p.user_id === user?.id;
            return (
              <div key={p.employee_id} className={`at-trow${canEdit ? "" : " nobox"}`} role="row" onClick={() => goProfile(p.employee_id)}>
                {canEdit && <span onClick={(e) => e.stopPropagation()}>{!inactive && mineRow && <input type="checkbox" className="form-check-input" aria-label={`Choose ${p.name}`} checked={picked.has(p.employee_id)} onChange={() => toggle(p.employee_id)} />}</span>}
                <Link className="at-plink" href={`/attendance/staff/${p.employee_id}?outlet=${outletId}`} onClick={(e) => e.stopPropagation()} title="Open his page">
                  <PersonCell name={p.name} code={p.code} dim={inactive} tone={p.status ? STATUS_TEXT[p.status].tone : "neutral"} line={[you ? "You" : null, p.designation, p.shift_name && p.shift_time ? `${p.shift_name} ${p.shift_time}` : p.shift_name, inactive ? "Switched off" : null].filter(Boolean).join(" · ")} />
                </Link>
                <div>
                  <div className="d-flex flex-wrap align-items-center gap-1"><StatusPill status={p.status} unmarked={p.unmarked} state={p.state} text={p.state === "working" ? "Working now" : undefined} />
                    {punching && p.late_minutes > 0 && <StatusChip tone="warning" dot={false}>Late {minutesText(p.late_minutes)}</StatusChip>}
                    {p.is_manual && <StatusChip tone="info" dot={false}>{you ? "By yourself" : "By a manager"}</StatusChip>}
                  </div>
                  {p.flags.length > 0 && <div className="text-secondary" style={{ fontSize: "0.76rem" }}>{p.flags.map(flagText).join(" · ")}</div>}
                </div>
                {punching && <>
                  <span className="at-num at-punchcol">{timeText(p.in_at)}</span>
                  <span className="at-num at-punchcol">{p.inside_now ? <StatusChip tone="success">Inside</StatusChip> : timeText(p.out_at)}</span>
                  <span className="at-num at-punchcol">{p.worked_minutes ? minutesText(p.worked_minutes) : "-"}</span>
                </>}
                <span className="at-tact" onClick={(e) => e.stopPropagation()}>
                  {canEdit && !inactive && mineRow && (
                    <span className="at-quick" role="group" aria-label={`Mark ${p.name}`}>
                      <button type="button" className={`at-qbtn p${p.status === "present" ? " on" : ""}`} onClick={() => tap(p, "present")}>Present</button>
                      <button type="button" className={`at-qbtn h${p.status === "half_day" ? " on" : ""}`} onClick={() => tap(p, "half_day")}>Half day</button>
                      <button type="button" className={`at-qbtn a${p.status === "absent" ? " on" : ""}`} onClick={() => tap(p, "absent")}>Absent</button>
                    </span>
                  )}
                  <button type="button" className="at-iconbtn" onClick={() => setOpen(p.employee_id)} aria-label={`Times, note and history of ${p.name} on this day`} title="Times, note and history of this day"><FaEllipsisH size={13} /></button>
                </span>
              </div>
            );
          })}
        </div>
      )}
      <div className="text-secondary d-flex align-items-center gap-2" style={{ fontSize: "0.78rem" }}><FaUsers aria-hidden="true" />{board.is_today ? "Today's board refreshes by itself every minute." : "This is how that day was written."} Times are shown in your device&apos;s clock.</div>

      {open && <MarkDialog api={api} employeeId={open} date={date} canMark={canMark && mine.has(open)} onClose={() => setOpen(null)} onChanged={() => { onChanged(); void load(); }} />}
      {ask && <AbsentDialog api={api} person={ask.p} status={ask.status} was={ask.p.status ? STATUS_TEXT[ask.p.status].title : undefined} date={date} onClose={() => setAsk(null)} onDone={() => { onChanged(); void load(); }} />}
      {bulk && <BulkDialog api={api} date={date} ids={[...picked]} names={board.people.filter((p) => picked.has(p.employee_id)).map((p) => p.name)} onClose={() => setBulk(false)} onDone={() => { setPicked(new Set()); onChanged(); void load(); }} />}
    </div>
  );
}
