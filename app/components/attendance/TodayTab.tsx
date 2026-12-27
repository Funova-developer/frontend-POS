"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaCheckCircle, FaClock, FaExclamationTriangle, FaSearch, FaUserClock, FaUserTimes, FaUsers } from "react-icons/fa";
import type { AttendanceApi, Board, BoardPerson } from "../../lib/api/attendanceApi";
import { flagText, minutesText, STATUS_TEXT, timeText } from "../../lib/attendanceText";
import Button from "../ui/Button";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import StatusChip from "../ui/StatusChip";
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
export default function TodayTab({ api, refreshKey, canMark, today, onChanged, onGo }: {
  api: AttendanceApi; refreshKey: number; canMark: boolean; today: string; onChanged: () => void; onGo: (tab: "punches") => void;
}) {
  const [date, setDate] = useState(today);
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState(false);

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
  const selectable = people.filter((p) => p.employee_status === "active");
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
        <div className="col-6 col-lg-3">
          <button type="button" onClick={() => setFilter("present")} className="fv-kpi-card fv-kpi-green p-3 h-100 w-100 text-start d-flex align-items-center gap-3">
            <div className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 42, height: 42, backgroundColor: "var(--fv-green-100)", color: "var(--fv-green-800)" }}>
              <FaCheckCircle size={16} />
            </div>
            <div className="min-w-0">
              <div className="small fw-medium" style={{ color: "var(--text-secondary)" }}>{board.is_today ? "Came today" : "Came"}</div>
              <div className="h4 fw-bold mb-0 tabular-nums">{c.present + c.half_day}</div>
              <div className="text-truncate" style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>{`of ${c.total} staff${c.inside_now ? ` · ${c.inside_now} inside now` : ""}`}</div>
            </div>
          </button>
        </div>

        <div className="col-6 col-lg-3">
          <button type="button" onClick={() => setFilter("late")} className="fv-kpi-card fv-kpi-amber p-3 h-100 w-100 text-start d-flex align-items-center gap-3">
            <div className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 42, height: 42, backgroundColor: "var(--fv-amber-soft)", color: "var(--fv-amber)" }}>
              <FaClock size={16} />
            </div>
            <div className="min-w-0">
              <div className="small fw-medium" style={{ color: "var(--text-secondary)" }}>Came late</div>
              <div className="h4 fw-bold mb-0 tabular-nums">{c.late}</div>
              <div className="text-truncate" style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>{c.late ? "Past the grace time" : "Everyone on time"}</div>
            </div>
          </button>
        </div>

        <div className="col-6 col-lg-3">
          <button type="button" onClick={() => setFilter("not_in")} className="fv-kpi-card fv-kpi-blue p-3 h-100 w-100 text-start d-flex align-items-center gap-3">
            <div className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 42, height: 42, backgroundColor: "var(--fv-blue-soft)", color: "var(--fv-blue)" }}>
              <FaUserClock size={16} />
            </div>
            <div className="min-w-0">
              <div className="small fw-medium" style={{ color: "var(--text-secondary)" }}>{board.is_today ? "Not in yet" : "Not marked"}</div>
              <div className="h4 fw-bold mb-0 tabular-nums">{c.not_in_yet}</div>
              <div className="text-truncate" style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>{board.is_today ? "Their shift may not have started" : "Nobody wrote these days"}</div>
            </div>
          </button>
        </div>

        <div className="col-6 col-lg-3">
          <button type="button" onClick={() => setFilter("absent")} className="fv-kpi-card fv-kpi-purple p-3 h-100 w-100 text-start d-flex align-items-center gap-3">
            <div className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 42, height: 42, backgroundColor: "rgba(139, 92, 246, 0.14)", color: "#7c3aed" }}>
              <FaUserTimes size={16} />
            </div>
            <div className="min-w-0">
              <div className="small fw-medium" style={{ color: "var(--text-secondary)" }}>Absent</div>
              <div className="h4 fw-bold mb-0 tabular-nums">{c.absent}</div>
              <div className="text-truncate" style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>{`${c.week_off} week off · ${c.on_leave} on leave`}</div>
            </div>
          </button>
        </div>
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
                    {canEdit && <td onClick={(e) => e.stopPropagation()}>{!inactive && <input type="checkbox" className="form-check-input" aria-label={`Choose ${p.name}`} checked={picked.has(p.employee_id)} onChange={() => toggle(p.employee_id)} />}</td>}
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
                    <td className="text-end"><Button size="sm" variant={canEdit ? "soft" : "ghost"} onClick={(e) => { e.stopPropagation(); setOpen(p.employee_id); }}>{canEdit ? "Mark" : "Open"}</Button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="text-secondary d-flex align-items-center gap-2" style={{ fontSize: "0.78rem" }}><FaUsers aria-hidden="true" />{board.is_today ? "Today's board refreshes by itself every minute." : "This is how that day was written."} Times are shown in your device&apos;s clock.</div>

      {open && <MarkDialog api={api} employeeId={open} date={date} canMark={canMark} onClose={() => setOpen(null)} onChanged={() => { onChanged(); void load(); }} />}
      {bulk && <BulkDialog api={api} date={date} ids={[...picked]} names={board.people.filter((p) => picked.has(p.employee_id)).map((p) => p.name)} onClose={() => setBulk(false)} onDone={() => { setPicked(new Set()); onChanged(); void load(); }} />}
    </div>
  );
}
