import type { DayState, DayStatus, Direction, ImportRow, LeaveBalance, LeaveKind, RequestStatus, SettableStatus, Source, StaffStatus } from "./api/attendanceApi";

/** Words and small pieces of logic for the attendance screens. Plain English; no codes, no database words. */

export type Tone = "success" | "warning" | "danger" | "info" | "neutral";

export const STATUS_TEXT: Record<DayStatus, { title: string; short: string; tone: Tone; help: string }> = {
  present: { title: "Present", short: "P", tone: "success", help: "Worked the full day." },
  half_day: { title: "Half day", short: "H", tone: "warning", help: "Worked about half a day. Counts as half a day of pay." },
  absent: { title: "Absent", short: "A", tone: "danger", help: "Did not come. Not paid." },
  incomplete: { title: "Missing out-punch", short: "?", tone: "warning", help: "He punched in but nobody punched him out. A manager should fix the day." },
  week_off: { title: "Week off", short: "W", tone: "neutral", help: "His weekly day off. Paid." },
  holiday: { title: "Holiday", short: "HD", tone: "info", help: "A holiday of the outlet. Paid." },
  on_duty: { title: "On duty", short: "OD", tone: "success", help: "Working away from the counter (a delivery, a market trip). Paid as a full day." },
  leave_paid: { title: "Paid leave", short: "PL", tone: "info", help: "Leave that is paid." },
  leave_sick: { title: "Sick leave", short: "SL", tone: "info", help: "Sick leave. Paid." },
  leave_casual: { title: "Casual leave", short: "CL", tone: "info", help: "Casual leave. Paid." },
  leave_unpaid: { title: "Unpaid leave", short: "UL", tone: "neutral", help: "Leave without pay." },
};
/** The order the choices are shown in when a manager marks a day. */
export const SETTABLE_ORDER: SettableStatus[] = ["present", "half_day", "absent", "on_duty", "week_off", "holiday", "leave_paid", "leave_sick", "leave_casual", "leave_unpaid"];
/** Statuses where "came at" and "left at" make sense. */
export const NEEDS_TIMES: SettableStatus[] = ["present", "half_day", "on_duty"];
export const isTimed = (s: SettableStatus | DayStatus | null): boolean => s === "present" || s === "half_day" || s === "on_duty";

/** What the person reads for a person's day on the board, before anything is recorded. */
export const STATE_TEXT: Record<DayState, { title: string; tone: Tone }> = {
  recorded: { title: "Recorded", tone: "neutral" },
  pending: { title: "Not marked yet", tone: "warning" },
  not_in_yet: { title: "Not in yet", tone: "warning" },
  working: { title: "Working now", tone: "success" },
  derived: { title: "From punches", tone: "neutral" },
  upcoming: { title: "Not yet", tone: "neutral" },
  not_applicable: { title: "Not at this outlet", tone: "neutral" },
};

export const FLAG_TEXT: Record<string, string> = {
  missing_punch: "No out-punch", missing_in: "Out-punch without an in-punch", outside_location: "Punched away from the outlet", short_hours: "Worked too few hours",
  too_many_punches: "Many punches in one day", worked_off_day: "Worked on a day off",
};
export const flagText = (f: string): string => FLAG_TEXT[f] ?? f.replace(/_/g, " ");

export const SOURCE_TEXT: Record<Source, { title: string; help: string }> = {
  manual: { title: "By a manager", help: "A manager wrote this punch, with a reason." },
  kiosk: { title: "Counter", help: "Code and PIN on the counter terminal." },
  qr: { title: "QR code", help: "Scanned the outlet's QR code on a phone." },
  self: { title: "The app", help: "Punched from the staff member's own app." },
  device: { title: "Fingerprint / face device", help: "Sent by a biometric device." },
  import: { title: "Imported file", help: "Came from a CSV file." },
};

export const STAFF_STATUS_TEXT: Record<StaffStatus, { title: string; tone: Tone }> = {
  active: { title: "Working", tone: "success" },
  disabled: { title: "Switched off", tone: "warning" },
  left: { title: "Left", tone: "neutral" },
};

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const weeklyOffText = (days: number[]): string => {
  const d = [...new Set(days)].filter((n) => n >= 0 && n <= 6).sort((a, b) => a - b);
  return d.length ? d.map((n) => DAY_SHORT[n]).join(", ") : "No fixed day off";
};

/** 485 → "8h 05m", 45 → "45m", 0 → "0m". */
export function minutesText(m: number | null | undefined): string {
  const n = Math.max(0, Math.round(m ?? 0));
  const h = Math.floor(n / 60); const r = n % 60;
  if (h === 0) return `${r}m`;
  return r === 0 ? `${h}h` : `${h}h ${String(r).padStart(2, "0")}m`;
}
/** Days with halves: 22 → "22", 21.5 → "21.5". */
export const daysText = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, ""));

/** "09:02 am" in the browser's own time; "-" when empty. */
export function timeText(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }).replace(/\s?([ap])m/i, (_m, x: string) => ` ${x.toLowerCase()}m`);
}
/** "09:02" for an <input type="time">. */
export function timeInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
/** "25 Dec, 09:02 am". */
export function dateTimeText(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${timeText(iso)}`;
}

// ---- dates (plain YYYY-MM-DD text, no time zones)
const pad = (n: number) => String(n).padStart(2, "0");
export function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
export const monthOf = (ymd: string): string => ymd.slice(0, 7);
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}`;
}
export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}
/** 0 = Sunday ... 6 = Saturday. */
export const weekdayOf = (ymd: string): number => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
export const dayNumber = (ymd: string): number => Number(ymd.slice(8, 10));
export function longDay(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** Two letters for the round badge next to a name. */
export function initials(name: string): string {
  const p = name.trim().split(/\s+/).filter(Boolean);
  if (p.length === 0) return "?";
  return (p.length === 1 ? p[0].slice(0, 2) : p[0][0] + p[p.length - 1][0]).toUpperCase();
}

// ---- checks done before sending, so the person hears about a typing mistake at once
/** Staff type "7" at the counter and mean EMP-0007. Anything else (a code the owner changed) is used as typed. */
export function expandCode(input: string): string {
  const t = input.trim().toUpperCase();
  return /^\d{1,4}$/.test(t) ? `EMP-${t.padStart(4, "0")}` : t;
}
export const pinOk = (pin: string): boolean => /^\d{4,6}$/.test(pin);
export const timeOk = (t: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
export const reasonOk = (r: string): boolean => r.trim().length >= 3;

/** "09:00" to "18:00" → how long the shift is, in minutes (an end before the start means the next morning). */
export function shiftMinutes(start: string, end: string, breakMinutes = 0): number {
  if (!timeOk(start) || !timeOk(end)) return 0;
  const a = Number(start.slice(0, 2)) * 60 + Number(start.slice(3)); const b = Number(end.slice(0, 2)) * 60 + Number(end.slice(3));
  const len = b > a ? b - a : b + 1440 - a;
  return Math.max(0, len - breakMinutes);
}
export const shiftText = (start: string, end: string): string => `${start} to ${end}${shiftMinutes(start, end) > 0 && end <= start ? " (next morning)" : ""}`;

export interface StaffForm { name: string; phone: string; designation: string; department: string; joining_date: string; pin: string; device_user_id: string; weekly_off: number[]; }
/** What is wrong with the staff form, in words. Empty = fine. */
export function staffProblems(f: StaffForm, opts: { today: string; creating: boolean }): string[] {
  const p: string[] = [];
  if (f.name.trim().length < 2) p.push("Write the name of the person.");
  if (f.phone.trim() && !/^[+\d][\d\s-]{6,18}$/.test(f.phone.trim())) p.push("The phone number looks wrong. Use digits only.");
  if (f.joining_date && f.joining_date > opts.today) p.push("The joining day cannot be in the future.");
  if (opts.creating && f.pin && !pinOk(f.pin)) p.push("The PIN is 4 to 6 digits.");
  return p;
}

/** The first day of work, the week off and the like are shown as one short line under a name. */
export const staffLine = (s: { designation: string | null; department: string | null; code: string }): string =>
  [s.designation, s.department].filter(Boolean).join(" · ") || s.code;

// ---- the file a manager imports (from a machine that cannot send punches by itself)
export interface ParsedImport { rows: ImportRow[]; problems: string[] }
/**
 * Reads a CSV pasted or chosen by the manager. Each line: who, when, and optionally in/out.
 *   EMP-0007,2026-12-25 09:02,in      or      17,2026-12-25,09:02
 * "who" is the staff code (EMP-0007) or the number on the machine (17). A first line with words (a header) is skipped.
 */
export function parseImport(text: string): ParsedImport {
  const rows: ImportRow[] = []; const problems: string[] = [];
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  lines.forEach((line, i) => {
    const cells = line.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ""));
    if (i === 0 && cells.length > 1 && !/\d{4}-\d{2}-\d{2}/.test(line)) return; // header
    const who = cells[0]; let when = cells[1] ?? ""; let rest = cells.slice(2);
    if (/^\d{4}-\d{2}-\d{2}$/.test(when) && /^\d{1,2}:\d{2}/.test(rest[0] ?? "")) { when = `${when} ${rest[0].slice(0, 5).padStart(5, "0")}`; rest = rest.slice(1); }
    const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})/.exec(when);
    if (!who || !m) { problems.push(`Line ${i + 1}: write it like  EMP-0007, 2026-12-25 09:02`); return; }
    const at = /[zZ]|[+-]\d{2}:?\d{2}$/.test(when) ? when.replace(" ", "T") : `${m[1]} ${m[2].padStart(2, "0")}:${m[3]}`;
    const dir = (rest[0] ?? "").toLowerCase();
    const row: ImportRow = /^emp-/i.test(who) ? { employee_code: who.toUpperCase(), at } : { device_user_id: who, at };
    if (dir === "in" || dir === "out") row.direction = dir as Direction;
    rows.push(row);
  });
  if (rows.length > 2000) problems.push("A file can have at most 2000 lines. Split it.");
  return { rows: rows.slice(0, 2000), problems };
}

const ERROR_TEXT: Record<string, string> = {
  AFTER_LEAVING: "That day is after his last day.",
  ALREADY_IGNORED: "That punch was already dismissed.",
  ATTENDANCE_SECRET_MISSING: "QR attendance is not set up on this server yet. Ask the person who looks after the server.",
  BAD_STATUS: "That does not fit his state now. Reload and look at his status.",
  BEFORE_JOINING: "That day is before he joined.",
  CODE_OR_PIN_WRONG: "Wrong code or PIN.",
  CODE_TAKEN: "Another person already has this code. Choose a different one.",
  DAYS_AFTER_LEAVING: "He has attendance after that day. Choose a later last day.",
  DAYS_AFTER_TRANSFER: "He has attendance here from that day on. Choose a later day.",
  DAY_NOT_FOUND: "Nothing is written for this day, so there is nothing to take back.",
  DELETE_OWNER_ONLY: "Only the owner can delete a record that is more than a day old. Mark him as left instead.",
  DEVICE_ID_TAKEN: "That machine number already belongs to someone else.",
  EMPLOYEE_DISABLED: "He is switched off, so no punch is taken. Ask your manager.",
  EMPLOYEE_ERASED: "His personal details were erased. Nothing can be changed.",
  EMPLOYEE_HAS_HISTORY: "He has attendance history, so he cannot be deleted. Mark him as left instead.",
  EMPLOYEE_LEFT: "He has left, so nothing can be recorded for him.",
  EMPLOYEE_NOT_FOUND: "This person was not found. Reload the list.",
  FUTURE_DAY: "That day has not come yet.",
  FUTURE_PUNCH: "That time has not come yet. Check the clock.",
  GEO_OUTSIDE: "You are not at the outlet. Punch when you are there.",
  GEO_REQUIRED: "Allow the location of your phone and try again.",
  HOLIDAY_EXISTS: "There is already a holiday on that day.",
  HOLIDAY_SCOPE: "Only someone who manages the whole business can add a holiday for every outlet.",
  INCOMPLETE_DAYS: "Some days still have a missing out-punch. Fix them before locking the month.",
  JOINING_AFTER_ATTENDANCE: "He already has attendance before that day. Choose an earlier joining day.",
  METHOD_OFF: "This way of punching is switched off at this outlet.",
  MONTH_LOCKED: "This month is locked. Only the owner can change it.",
  MONTH_NOT_LOCKED: "This month is not locked.",
  MONTH_NOT_OVER: "The month is not over yet, so it cannot be locked.",
  NOT_A_STAFF_MEMBER: "Your login is not linked to a staff record. Ask your manager.",
  NOT_LEFT: "Only a person who has left can be erased.",
  OLD_PUNCH: "That time is too far back for a punch. A manager can mark the day instead.",
  OTHER_OUTLET_DAY: "He was at another outlet on that day.",
  OUTLET_FORBIDDEN: "You do not have access to this outlet.",
  PAST_EDIT_OWNER_ONLY: "Only the owner can change a day this old.",
  PIN_LOCKED: "Too many wrong tries. This code is locked for a few minutes. A manager can set a new PIN.",
  PIN_NOT_SET: "No PIN is set for this person. A manager must set one first.",
  QR_OLD: "This QR code is old. Scan the one on the wall or screen again.",
  QR_REQUIRED: "Scan the outlet's QR code to punch.",
  QR_INVALID: "This QR code is not valid. Ask your manager for the current one.",
  RANGE_TOO_LONG: "Choose a shorter stretch of days.",
  SELFIE_INVALID: "The photo could not be used. Take it again.",
  SELFIE_REQUIRED: "A photo is needed to punch here.",
  SELFIE_TOO_BIG: "The photo is too big. Take it again.",
  SHIFT_EXISTS: "A shift with this name already exists.",
  SHIFT_IN_USE: "Staff are on this shift. Move them first, or switch the shift off.",
  SHIFT_NOT_FOUND: "That shift was not found.",
  SHIFT_OFF: "That shift is switched off.",
  TIME_NEEDED: "Write when he came and left.",
  TIME_NOT_ALLOWED: "Times can only be written for present, half day and on duty.",
  TOO_LONG: "That is too long.",
  USER_ALREADY_LINKED: "This login is already linked to another person.",
  WRONG_OUTLET: "This is for another outlet.",
  CANNOT_CHANGE_OWN: "You cannot change your own attendance or answer your own request. Ask another manager.",
  CORRECTION_PENDING: "A correction for this day is already waiting for an answer.",
  CORRECTION_TOO_OLD: "A correction can be asked for at most 31 days back. Ask your manager.",
  LEAVE_TOO_LONG: "A leave can be at most 60 days at a time. Ask in two parts.",
  LEAVE_TOO_OLD: "Leave can be asked for at most 31 days back. Ask your manager.",
  NO_WORKING_DAYS: "Those days are all week offs or holidays, so no leave is needed.",
  NOT_LINKED: "You are not in the attendance list of this outlet yet. Ask your manager.",
  REASON_NEEDED: "Write a short reason. The person will see it.",
  REQUEST_NOT_FOUND: "This request is not there any more. Reload the list.",
  REQUEST_NOT_PENDING: "This request was already answered. Reload the list.",
  REQUEST_NOT_YOURS: "You can take back only your own request that nobody answered yet.",
  TOO_MANY_REQUESTS: "Too many tries. Wait a minute and try again.",
  RATE_LIMITED: "Too many tries. Wait a minute and try again.",
  PAYROLL_OFF: "Payroll is switched off. The owner can switch it on in Setup.",
  OWNER_ONLY: "Only the owner can switch payroll on or off.",
  PAY_MISSING: "Some people have no pay set. Set their pay, work the payroll out again, then check it.",
  RUN_NOT_FOUND: "This payroll is not there any more. Reload.",
  RUN_NOT_CHECKED: "Check the payroll before paying it.",
  RUN_CHANGED: "Something changed after you checked (attendance, pay, an advance or a bonus). Work it out again, look at it, check it, then pay.",
  RUN_PAID: "This month is already paid, so it cannot change. Use the next month.",
  ADVANCE_NOT_FOUND: "This advance is not there any more. Reload.",
  ADVANCE_CLOSED: "This advance is already closed.",
  ADJUSTMENT_NOT_FOUND: "This bonus or deduction is not there any more. Reload.",
};

export function attendanceErrorText(code: string | undefined, fallback: string, details?: unknown): string {
  if ((code === "CODE_OR_PIN_WRONG" || code === "LEAVE_BALANCE" || code === "LEAVE_OVERLAP") && fallback) return fallback; // the server says how many tries or days, and which dates
  if (code === "EMPLOYEE_HAS_HISTORY") {
    const n = (details as { punches?: number; days?: number } | undefined);
    if (n && (n.punches || n.days)) return `He has ${n.days ?? 0} recorded day${n.days === 1 ? "" : "s"} and ${n.punches ?? 0} punch${n.punches === 1 ? "" : "es"}, so he cannot be deleted. Mark him as left instead.`;
  }
  return (code && ERROR_TEXT[code]) || fallback || "Could not do that. Try again.";
}

/** What each way of punching means, for the setup screen. */
export const METHOD_TEXT = {
  kiosk: { title: "Counter terminal", help: "A tablet or computer at the counter. Staff type their code and PIN.", icon: "kiosk" },
  qr: { title: "QR code on the wall", help: "Staff scan the outlet's QR code with their own phone and punch with code and PIN. A photo and the location can be asked for.", icon: "qr" },
  self: { title: "Staff app", help: "A staff member who has a login punches from the app.", icon: "app" },
  device: { title: "Fingerprint or face machine", help: "A machine sends punches to the server with its own key.", icon: "device" },
} as const;

export const SELFIE_TEXT = { off: "No photo", optional: "Photo if the phone allows", required: "Photo is a must" } as const;
export const qrLink = (token: string, base: string | null, origin: string): string => `${(base || `${origin}/a`).replace(/\/$/, "")}/${token}`;

/** Sums the register's people into one line for the top of the screen. */
export function registerStats(people: Array<{ totals: { present: number; half_day: number; absent: number; unmarked_absent: number; late_count: number; overtime_minutes: number; incomplete: number } }>) {
  return people.reduce((a, p) => ({
    present: a.present + p.totals.present, half_day: a.half_day + p.totals.half_day, absent: a.absent + p.totals.absent, unmarked: a.unmarked + p.totals.unmarked_absent,
    late: a.late + p.totals.late_count, overtime: a.overtime + p.totals.overtime_minutes, incomplete: a.incomplete + p.totals.incomplete,
  }), { present: 0, half_day: 0, absent: 0, unmarked: 0, late: 0, overtime: 0, incomplete: 0 });
}

/** Shrinks a camera picture to a small JPEG (text) the server accepts, from a canvas drawn by the screen. */
export const SELFIE_SIDE = 480;
export const dataUrlToBase64 = (url: string): string => url.replace(/^data:[^;]+;base64,/, "");

// ---- ATT-3: leave and corrections ----------------------------------------------------------------------------------------------------------
export const LEAVE_KIND_TEXT: Record<LeaveKind, { title: string; short: string; help: string }> = {
  leave_paid: { title: "Paid leave", short: "PL", help: "A day off that is paid. Counts against the yearly paid leave." },
  leave_sick: { title: "Sick leave", short: "SL", help: "A day off because of illness. Paid. Counts against the yearly sick leave." },
  leave_casual: { title: "Casual leave", short: "CL", help: "A short day off for a personal reason. Paid. Counts against the yearly casual leave." },
  leave_unpaid: { title: "Unpaid leave", short: "UL", help: "A day off without pay. No limit." },
};
export const LEAVE_KINDS: LeaveKind[] = ["leave_paid", "leave_sick", "leave_casual", "leave_unpaid"];

export const REQUEST_STATUS_TEXT: Record<RequestStatus, { title: string; tone: "warning" | "success" | "danger" | "neutral" }> = {
  pending: { title: "Waiting", tone: "warning" },
  approved: { title: "Approved", tone: "success" },
  rejected: { title: "Refused", tone: "danger" },
  cancelled: { title: "Taken back", tone: "neutral" },
};

/** "Mon, 4 Jan 2027" or "Mon, 4 Jan to Wed, 6 Jan 2027". */
const WEEKDAY3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function shortDay(ymd: string, withYear = true): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return `${WEEKDAY3[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${d} ${MONTH3[m - 1]}${withYear ? ` ${y}` : ""}`;
}
export function rangeText(from: string, to: string): string {
  if (from === to) return shortDay(from);
  return from.slice(0, 4) === to.slice(0, 4) ? `${shortDay(from, false)} to ${shortDay(to)}` : `${shortDay(from)} to ${shortDay(to)}`;
}
export const daysAgoOk = (date: string, today: string, max: number): boolean => date <= today && (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000 <= max;

/** What is wrong with a leave form, in plain words. An empty list means it can be sent. */
export function leaveProblems(f: { from_date: string; to_date: string; reason: string }): string[] {
  const out: string[] = [];
  if (!f.from_date) out.push("Choose the first day.");
  if (!f.to_date) out.push("Choose the last day.");
  if (f.from_date && f.to_date && f.to_date < f.from_date) out.push("The last day cannot be before the first day.");
  if (f.from_date && f.to_date && (Date.parse(f.to_date) - Date.parse(f.from_date)) / 86_400_000 + 1 > 60) out.push("A leave can be at most 60 days at a time.");
  if (!reasonOk(f.reason)) out.push("Write a short reason.");
  return out;
}
export function correctionProblems(f: { work_date: string; in_time: string; out_time: string; reason: string }, today: string): string[] {
  const out: string[] = [];
  if (!f.work_date) out.push("Choose the day.");
  else if (f.work_date > today) out.push("That day has not come yet.");
  else if (!daysAgoOk(f.work_date, today, 31)) out.push("A correction can be asked for at most 31 days back.");
  if (f.in_time && !timeOk(f.in_time)) out.push("The time he came is not valid.");
  if (f.out_time && !timeOk(f.out_time)) out.push("The time he left is not valid.");
  if (f.out_time && !f.in_time) out.push("Give the time he came as well.");
  if (!reasonOk(f.reason)) out.push("Write a short reason.");
  return out;
}

/** "10 of 12 left" / "3 days taken" for unpaid leave. */
export function balanceLine(b: { allowance: number | null; used: number; pending: number; left: number | null }): string {
  if (b.allowance === null) return `${b.used} day${b.used === 1 ? "" : "s"} taken`;
  const base = `${b.left} of ${b.allowance} left`;
  return b.pending ? `${base} (${b.pending} waiting)` : base;
}
export const balanceOf = (b: LeaveBalance | null | undefined, kind: LeaveKind) => b?.kinds.find((k) => k.kind === kind) ?? null;

// ---- people who already have a login --------------------------------------------------------------------------------------------------------
export interface LoginUser {
  id: string; name: string; phone?: string | null; status?: string; realm?: string; is_platform_admin?: boolean; can_manage?: boolean;
  role?: string; role_name?: string; assignments?: { scope_type?: string; role_name?: string; role_key?: string }[]; roles?: (string | { scope_type?: string; role_name?: string; role_key?: string })[];
}
const WIDE = /owner|general manager|\bgm\b|admin|director|founder/i;
/** A person whose access covers the whole business (the owner, a general manager) is not a staff member who punches in. */
export function isBusinessWide(u: LoginUser): boolean {
  const held = [...(u.assignments ?? []), ...((u.roles ?? []).filter((r) => typeof r !== "string") as { scope_type?: string }[])];
  if (held.length) return held.some((a) => a.scope_type === "tenant" || a.scope_type === "platform");
  const names = (u.roles ?? []).map((r) => (typeof r === "string" ? r : r.role_name ?? r.role_key ?? "")).join(" ");
  return WIDE.test(`${u.role_name ?? ""} ${u.role ?? ""} ${names}`);
}
/** Why a person with a login is (not) in attendance here. */
export type LoginWhy = "in" | "auto" | "wide" | "peer" | "left" | "off" | "platform";
export const LOGIN_WHY_TEXT: Record<LoginWhy, string> = {
  in: "Already in attendance", auto: "Will be added", wide: "Owner or general manager: choose if they punch in", peer: "Same level as you: choose if they punch in",
  left: "Left earlier: take them back from the Staff tab", off: "Login is switched off", platform: "Platform account",
};
/** Every person with a login at this outlet, and where they stand. Nobody is left out without a reason on the screen. */
export function loginReport(users: LoginUser[], linkedIds: string[], leftIds: string[]): Array<{ user: LoginUser; why: LoginWhy }> {
  const have = new Set(linkedIds); const left = new Set(leftIds);
  return users.map((u) => {
    let why: LoginWhy;
    if (have.has(u.id)) why = "in";
    else if (left.has(u.id)) why = "left";
    else if (u.realm === "platform" || u.is_platform_admin) why = "platform";
    else if (u.status && u.status !== "active") why = "off";
    else if (isBusinessWide(u)) why = "wide";
    else if (u.can_manage === false) why = "peer";
    else why = "auto";
    return { user: u, why };
  });
}
/**
 * Who of the people with a login should be in attendance but is not. `auto` are added without asking (people the signed-in manager outranks,
 * who work at this outlet); `manual` are shown to choose from (the owner, general managers and people at the manager's own level).
 */
export function loginsToAdd(users: LoginUser[], linkedIds: string[], leftIds: string[]): { auto: LoginUser[]; manual: LoginUser[] } {
  const rep = loginReport(users, linkedIds, leftIds);
  return { auto: rep.filter((r) => r.why === "auto").map((r) => r.user), manual: rep.filter((r) => r.why === "wide" || r.why === "peer").map((r) => r.user) };
}

const ACTION_TEXT: Record<string, string> = {
  manual: "Set by hand", auto: "Worked out from the punches", back_to_auto: "Taken back to the punches", punch: "A punch came in", punch_ignored: "A punch was dismissed",
  leave: "Leave approved", leave_removed: "Leave taken away", correction: "Correction approved", bulk: "Marked together with others",
};
/** One line of the history of a day, in words: what it was, what it became, and the times that moved. */
export function historyLine(h: { action: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null }): { title: string; changes: string[] } {
  const title = ACTION_TEXT[h.action] ?? h.action.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  const b = h.before ?? {}; const a = h.after ?? {}; const changes: string[] = [];
  const st = (v: unknown) => (typeof v === "string" && v in STATUS_TEXT ? STATUS_TEXT[v as keyof typeof STATUS_TEXT].title : null);
  const fromS = st(b.status); const toS = st(a.status);
  if (toS && fromS !== toS) changes.push(fromS ? `${fromS} → ${toS}` : `Written as ${toS}`);
  const tm = (v: unknown) => (typeof v === "string" ? timeText(v) : "-");
  for (const [k, label] of [["in_at", "Came"], ["out_at", "Left"]] as const) if (b[k] !== a[k] && (b[k] || a[k])) changes.push(`${label}: ${tm(b[k])} → ${tm(a[k])}`);
  if (Number(b.worked_minutes ?? 0) !== Number(a.worked_minutes ?? 0) && a.worked_minutes !== undefined) changes.push(`Worked: ${minutesText(Number(b.worked_minutes ?? 0))} → ${minutesText(Number(a.worked_minutes ?? 0))}`);
  if (Number(b.late_minutes ?? 0) !== Number(a.late_minutes ?? 0) && a.late_minutes !== undefined) changes.push(`Late: ${minutesText(Number(b.late_minutes ?? 0))} → ${minutesText(Number(a.late_minutes ?? 0))}`);
  if ((b.note ?? null) !== (a.note ?? null) && a.note !== undefined) changes.push(a.note ? `Note: ${String(a.note)}` : "Note removed");
  return { title, changes };
}

// ---- payroll
export const PAY_TYPE_TEXT: Record<"monthly" | "daily" | "hourly", { title: string; unit: string; help: string }> = {
  monthly: { title: "Monthly salary", unit: "a month", help: "A fixed salary. Cut for days he did not come." },
  daily: { title: "Daily wage", unit: "a day", help: "A wage for every day that counts." },
  hourly: { title: "Per hour", unit: "an hour", help: "A rate for every hour he worked." },
};
export const PAY_WARNING_TEXT: Record<string, string> = {
  NO_PAY_SET: "Pay is not set",
  ONE_PUNCH_DAYS: "A day has only one punch, so it is not counted",
  UNMARKED_ABSENT: "Some days are not marked and count as absent",
  DEDUCTION_MORE_THAN_PAY: "Deductions are more than the pay",
};
/** "1,250.50" or "1250" typed by a person, in paise. `null` if it is not a sensible amount. */
export function rupeesToPaise(v: string): number | null {
  const t = v.replace(/[,\s₹]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const p = Math.round(Number(t) * 100);
  return p > 0 && p <= 10_000_000_000 ? p : null;
}
export const paiseToInput = (p: number | null | undefined): string => (p === null || p === undefined ? "" : String(Math.round(p) / 100));
