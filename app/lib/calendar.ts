/** Small date helpers for the date picker. Dates travel as "YYYY-MM-DD" text, never as a time zone dependent Date. */

export const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

const pad = (n: number) => String(n).padStart(2, "0");

export const toYmd = (y: number, m: number, d: number): string => `${y}-${pad(m + 1)}-${pad(d)}`;

export function parseYmd(v: string): { y: number; m: number; d: number } | null {
  const hit = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!hit) return null;
  const y = Number(hit[1]), m = Number(hit[2]) - 1, d = Number(hit[3]);
  const t = new Date(Date.UTC(y, m, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m && t.getUTCDate() === d ? { y, m, d } : null;
}

/** Move a date by whole days, or by whole months (the day is cut to the last day of a shorter month). */
export function addDays(v: string, days: number): string {
  const p = parseYmd(v);
  if (!p) return v;
  const t = new Date(Date.UTC(p.y, p.m, p.d + days));
  return toYmd(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
}

export function addMonths(v: string, months: number): string {
  const p = parseYmd(v);
  if (!p) return v;
  const first = new Date(Date.UTC(p.y, p.m + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return toYmd(first.getUTCFullYear(), first.getUTCMonth(), Math.min(p.d, last));
}

/** The six weeks (Monday first) that show month `m` of year `y`. Each cell says if it belongs to that month. */
export function monthGrid(y: number, m: number): { ymd: string; inMonth: boolean }[] {
  const first = new Date(Date.UTC(y, m, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const out: { ymd: string; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const t = new Date(Date.UTC(y, m, 1 - lead + i));
    out.push({ ymd: toYmd(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()), inMonth: t.getUTCMonth() === m });
  }
  return out;
}

/** "Mon, 28 Dec 2026" */
export function longDate(v: string): string {
  const p = parseYmd(v);
  if (!p) return "";
  const t = new Date(Date.UTC(p.y, p.m, p.d));
  return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][t.getUTCDay()]}, ${p.d} ${MONTHS[p.m].slice(0, 3)} ${p.y}`;
}

export const clampYmd = (v: string, min?: string, max?: string): string => (min && v < min ? min : max && v > max ? max : v);

/** Whole days from a to b (b - a), both "YYYY-MM-DD". */
export function daysBetween(a: string, b: string): number {
  const x = parseYmd(a), y = parseYmd(b);
  if (!x || !y) return 0;
  return Math.round((Date.UTC(y.y, y.m, y.d) - Date.UTC(x.y, x.m, x.d)) / 86400000);
}

/** The period just before this one, as long as it: 23-29 Dec (7 days) gives 16-22 Dec. Null when the period has no start or end. */
export function previousRange(r: { from: string; to: string }): { from: string; to: string } | null {
  if (!r.from || !r.to) return null;
  const n = daysBetween(r.from, r.to) + 1;
  if (n < 1) return null;
  const to = addDays(r.from, -1);
  return { from: addDays(to, -(n - 1)), to };
}
