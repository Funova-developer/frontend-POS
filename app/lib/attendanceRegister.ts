import type { DayStatus, Register } from "./api/attendanceApi";
import { dayNumber, daysText, DAY_SHORT, minutesText, monthLabel, STATUS_TEXT, weekdayOf, type Tone } from "./attendanceText.ts";

/** Small pure helpers for the monthly register: what to show, what to download, what to print. */

export type RegPerson = Register["people"][number];

/** The order the letters are explained in under the register. */
export const LEGEND_ORDER: DayStatus[] = ["present", "half_day", "absent", "incomplete", "week_off", "holiday", "on_duty", "leave_paid", "leave_sick", "leave_casual", "leave_unpaid"];

/** The roles (job titles) people have, each once, in alphabetical order. People with no title are left out. */
export function registerRoles(people: Array<{ designation: string | null }>): string[] {
  return [...new Set(people.map((p) => p.designation?.trim() ?? "").filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/** Keeps the people whose name or code has the typed words in it, and (when a role is picked) that role only. */
export function filterRegister<T extends { name: string; code: string; designation: string | null }>(people: T[], query: string, role: string): T[] {
  const q = query.trim().toLowerCase();
  return people.filter((p) => (!role || (p.designation?.trim() ?? "") === role) && (!q || `${p.name} ${p.code}`.toLowerCase().includes(q)));
}

/** The statuses that really appear this month, in the usual order. Present, half day and absent are always listed. */
export function usedStatuses(people: RegPerson[]): DayStatus[] {
  const seen = new Set<DayStatus>(["present", "half_day", "absent"]);
  for (const p of people) for (const c of p.cells) if (c.status) seen.add(c.status);
  return LEGEND_ORDER.filter((s) => seen.has(s));
}

/** One spreadsheet cell. A text that starts like a formula gets a quote in front, so a spreadsheet never runs it. */
export function csvCell(v: string | number): string {
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The register as CSV text: a line for each person, a column for each day, then the totals. It holds exactly the people given. */
export function registerCsv(reg: Pick<Register, "days">, people: RegPerson[]): string {
  const head = ["Code", "Name", "Role", ...reg.days.map((d) => `${dayNumber(d)} ${DAY_SHORT[weekdayOf(d)]}`), "Present", "Half days", "Absent", "Late", "Overtime", "Days to pay for"];
  const lines = people.map((p) => [
    p.code, p.name, p.designation ?? "",
    ...p.cells.map((c) => (c.status ? STATUS_TEXT[c.status].short : "")),
    p.totals.present, p.totals.half_day, p.totals.absent, p.totals.late_count, minutesText(p.totals.overtime_minutes), daysText(p.totals.payable_days),
  ]);
  return [head, ...lines].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
/** Paper has no dark mode: fixed soft colours for each tone. */
const PAPER: Record<Tone, [string, string]> = { success: ["#d8f1e3", "#0d5c38"], warning: ["#fdeccb", "#7a4b00"], danger: ["#fbdada", "#9b1c1c"], info: ["#dbe8fb", "#1d4f9f"], neutral: ["#e9ece9", "#4a5650"] };

/** A page to print (or save as PDF): the whole month, landscape, one line for each person. */
export function registerPrintHtml(o: { outlet: string; month: string; days: string[]; holidays: Array<{ date: string; name: string }>; people: RegPerson[] }): string {
  const hol = new Set(o.holidays.map((h) => h.date));
  const dayHead = o.days.map((d) => `<th class="d${weekdayOf(d) === 0 ? " sun" : ""}${hol.has(d) ? " hol" : ""}">${dayNumber(d)}<br><small>${DAY_SHORT[weekdayOf(d)].slice(0, 1)}</small></th>`).join("");
  const rows = o.people.map((p) => {
    const cells = p.cells.map((c) => {
      if (!c.status) return "<td></td>";
      const [bg, fg] = PAPER[STATUS_TEXT[c.status].tone];
      return `<td class="c" style="background:${bg};color:${fg}">${esc(STATUS_TEXT[c.status].short)}</td>`;
    }).join("");
    const t = p.totals;
    return `<tr><td class="n"><b>${esc(p.name)}</b><br><small>${esc(p.designation ?? p.code)}</small></td>${cells}<td class="t">${t.present}</td><td class="t">${t.half_day}</td><td class="t">${t.absent}</td><td class="t"><b>${esc(daysText(t.payable_days))}</b></td></tr>`;
  }).join("");
  const legend = LEGEND_ORDER.map((s) => { const [bg, fg] = PAPER[STATUS_TEXT[s].tone]; return `<span><i style="background:${bg};color:${fg}">${esc(STATUS_TEXT[s].short)}</i>${esc(STATUS_TEXT[s].title)}</span>`; }).join("");
  const css = "@page{size:A4 landscape;margin:9mm}body{font:11px system-ui,sans-serif;color:#14201b;margin:0}h1{font-size:16px;margin:0}p{color:#5b6b63;margin:3px 0 10px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #dde3dc;padding:2px 3px;text-align:center}th{background:#eef3ef;font-size:10px}.n{text-align:left;white-space:nowrap;padding:3px 6px}.n small{color:#5b6b63}.c{font-weight:700;font-size:10px}.t{font-weight:600}.sun{color:#b3261e}.hol{color:#1d4f9f}.l{margin-top:10px;display:flex;flex-wrap:wrap;gap:4px 14px;font-size:10px}.l i{display:inline-block;min-width:18px;text-align:center;border-radius:4px;margin-right:4px;font-style:normal;font-weight:700;padding:1px 2px}";
  return `<!doctype html><title>Attendance ${esc(o.month)}</title><style>${css}</style><h1>${esc(o.outlet)}: attendance register</h1><p>${esc(monthLabel(o.month))} &middot; ${o.people.length} people &middot; P present, H half day, A absent, Pay = days a salary is based on</p><table><tr><th class="n">Employee</th>${dayHead}<th>P</th><th>H</th><th>A</th><th>Pay</th></tr>${rows}</table><div class="l">${legend}</div>`;
}
