/** Small pure helpers for the attendance picture on a staff profile (calendar grid, colours, numbers). */

export type DayKind = "present" | "half" | "absent" | "leave" | "off" | "holiday" | "problem" | "none";

/** One colour family per kind of day, used for the calendar squares, the bars and the legend. */
export function kindOf(status: string | null | undefined): DayKind {
  switch (status) {
    case "present":
    case "on_duty": return "present";
    case "half_day": return "half";
    case "absent": return "absent";
    case "leave_paid":
    case "leave_sick":
    case "leave_casual":
    case "leave_unpaid": return "leave";
    case "week_off": return "off";
    case "holiday": return "holiday";
    case "incomplete": return "problem";
    default: return "none";
  }
}

export const KIND_COLOR: Record<DayKind, string> = {
  present: "#16a34a",
  half: "#d97706",
  absent: "#dc2626",
  leave: "#2563eb",
  off: "#94a3b8",
  holiday: "#7c3aed",
  problem: "#ea580c",
  none: "#cbd5e1",
};

/** Days of a month laid out Monday first: each week has 7 slots, a slot is a date or null (blank before the 1st / after the last). */
export function weeksOf(days: string[]): Array<Array<string | null>> {
  if (days.length === 0) return [];
  const monFirst = (ymd: string) => {
    const [y, m, d] = ymd.split("-").map(Number);
    return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  };
  const slots: Array<string | null> = Array(monFirst(days[0])).fill(null);
  slots.push(...days);
  while (slots.length % 7 !== 0) slots.push(null);
  const weeks: Array<Array<string | null>> = [];
  for (let i = 0; i < slots.length; i += 7) weeks.push(slots.slice(i, i + 7));
  return weeks;
}

/** Share of the counted days the person was there: present and on-duty days count 1, half days 0.5. Null when no day is counted yet. */
export function attendanceRate(t: { present: number; half_day: number; on_duty: number; absent: number; unmarked_absent: number; leave_unpaid: number }): number | null {
  const there = t.present + t.on_duty + t.half_day * 0.5;
  const missed = t.absent + t.unmarked_absent + t.leave_unpaid + t.half_day * 0.5;
  const base = there + missed;
  return base > 0 ? Math.round((there / base) * 100) : null;
}

/** The height of a bar, in percent of the tallest day of the month (at least a sliver when something was worked). */
export function barHeight(minutes: number, maxMinutes: number): number {
  if (minutes <= 0 || maxMinutes <= 0) return 0;
  return Math.max(6, Math.round((minutes / maxMinutes) * 100));
}

/** How protected an account is, 0 to 100, from the things that can be switched on. Only what applies to the person counts. */
export function protectionScore(u: { status: string; email?: string | null; has_pin?: boolean; mfa_enabled?: boolean; must_change_password?: boolean }): { score: number; done: string[]; todo: string[] } {
  const done: string[] = [];
  const todo: string[] = [];
  const add = (ok: boolean, label: string) => (ok ? done : todo).push(label);
  if (u.email) {
    add(Boolean(u.mfa_enabled), "Two-step sign-in");
    add(!u.must_change_password, "Own password chosen");
  }
  add(Boolean(u.has_pin) || Boolean(u.email), u.email ? "Can sign in" : "Counter PIN set");
  add(u.status === "active", "Account active");
  const total = done.length + todo.length;
  return { score: total ? Math.round((done.length / total) * 100) : 0, done, todo };
}
