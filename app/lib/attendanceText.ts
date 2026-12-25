import type { DayState, DayStatus, Direction, ImportRow, SettableStatus, Source, StaffStatus } from "./api/attendanceApi";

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
  TOO_MANY_REQUESTS: "Too many tries. Wait a minute and try again.",
  RATE_LIMITED: "Too many tries. Wait a minute and try again.",
};
export function attendanceErrorText(code: string | undefined, fallback: string, details?: unknown): string {
  if (code === "CODE_OR_PIN_WRONG" && fallback) return fallback; // the server says how many tries are left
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
