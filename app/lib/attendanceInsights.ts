import type { Overview } from "./api/attendanceApi";

export interface InsightLine { tone: "good" | "warn" | "bad" | "info"; text: string }
const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A few plain sentences about what stands out in a period. Only people who are shown are named. */
export function insightLines(data: Overview, hidden: ReadonlySet<string>, punching: boolean): InsightLine[] {
  const out: InsightLine[] = [];
  const k = data.kpi;
  const people = data.people.filter((p) => !hidden.has(p.employee_id));
  if (k.rate !== null) {
    const diff = k.previous_rate === null ? null : Math.round((k.rate - k.previous_rate) * 10) / 10;
    const tail = diff === null ? "" : diff === 0 ? ", the same as the period before" : `, ${diff > 0 ? "up" : "down"} ${Math.abs(diff)} points from the period before`;
    out.push({ tone: k.rate >= 90 ? "good" : k.rate >= 75 ? "info" : "warn", text: `${k.rate}% of the working days were attended${tail}.` });
  }
  const worst = [...data.weekdays].sort((a, b) => b.absent - a.absent || a.weekday - b.weekday)[0];
  if (worst && worst.absent > 0) out.push({ tone: "warn", text: `${WEEKDAY[worst.weekday]} is the day people miss most: ${plural(worst.absent, "absent day")}.` });
  const full = people.filter((p) => p.rate === 100);
  if (full.length === 1) out.push({ tone: "good", text: `${full[0].name} came on every working day.` });
  else if (full.length > 1) out.push({ tone: "good", text: `${full.length} people came on every working day.` });
  const missed = people.filter((p) => p.rate !== null && p.absent_days > 0).sort((a, b) => b.absent_days - a.absent_days || (a.rate ?? 0) - (b.rate ?? 0) || a.name.localeCompare(b.name))[0];
  if (missed) out.push({ tone: "bad", text: `${missed.name} was absent the most: ${plural(missed.absent_days, "day")}.` });
  if (punching) {
    const late = data.late_leaders.find((p) => !hidden.has(p.employee_id));
    if (late) out.push({ tone: "warn", text: `${late.name} was late most often: ${plural(late.late_count, "time")}.` });
  }
  return out.slice(0, 5);
}
