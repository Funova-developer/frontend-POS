import type { Board, BoardPerson } from "./api/attendanceApi";

/**
 * Who a signed-in person may NOT see on the attendance screens: staff who have a login and whose access is above his.
 * The identity list already hides everyone above the viewer (people with the same access stay, so peers can mark each other),
 * so "hidden" means: has a login, is not the viewer, and is missing from that list. People without a login are never hidden.
 */
export function hiddenEmployees(staff: ReadonlyArray<{ id: string; user_id: string | null }>, visibleUserIds: ReadonlySet<string>, myUserId: string | null): Set<string> {
  const out = new Set<string>();
  for (const s of staff) if (s.user_id && s.user_id !== myUserId && !visibleUserIds.has(s.user_id)) out.add(s.id);
  return out;
}

/** The counts above the board of the day, worked out again from the people who are shown (the same rules the server uses). */
export function boardCounts(people: ReadonlyArray<BoardPerson>): Board["counts"] {
  const c = (f: (p: BoardPerson) => boolean) => people.filter(f).length;
  return {
    total: people.length,
    present: c((p) => p.status === "present" || p.status === "on_duty"),
    half_day: c((p) => p.status === "half_day"),
    absent: c((p) => p.status === "absent"),
    not_in_yet: c((p) => p.state === "not_in_yet"),
    week_off: c((p) => p.status === "week_off" || p.status === "holiday"),
    on_leave: c((p) => (p.status ?? "").startsWith("leave_")),
    incomplete: c((p) => p.status === "incomplete"),
    late: c((p) => p.late_minutes > 0),
    inside_now: c((p) => p.inside_now),
  };
}
