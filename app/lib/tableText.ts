import type { DiningTable } from "./api/diningApi.ts";

/** Rules and words of the Tables page, kept apart from the screen so they can be tested. */

export type GroupStatus = "free" | "occupied" | "billed" | "blocked" | "inactive";
export interface TableGroup {
  key: string;
  /** One table, or the tables of one order that sit together (joined). */
  tables: DiningTable[];
  joined: boolean;
  status: GroupStatus;
  seats: number;
  name: string;
  orderId: string | null;
}

export const IDLE_WARN_MIN = 45;
export const BILLED_WARN_MIN = 10;

export const seatText = (n: number) => `${n} ${n === 1 ? "seat" : "seats"}`;

export function minutesSince(iso: string | null | undefined, now: number): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / 60000)) : null;
}

/** Tables of one order become one group. A joined table whose mates are on another floor stays alone on this one. */
export function tableGroups(tables: DiningTable[]): TableGroup[] {
  const byOrder = new Map<string, DiningTable[]>();
  const out: TableGroup[] = [];
  for (const t of tables) {
    const id = t.seating?.order_id;
    if (id && (t.status === "occupied" || t.status === "billed")) byOrder.set(id, [...(byOrder.get(id) ?? []), t]);
  }
  const done = new Set<string>();
  for (const t of tables) {
    const id = t.seating?.order_id ?? null;
    const mates = id ? byOrder.get(id) : undefined;
    if (mates && mates.length > 1) {
      if (done.has(id as string)) continue;
      done.add(id as string);
      out.push({ key: id as string, tables: mates, joined: true, status: mates.some((m) => m.status === "billed") ? "billed" : "occupied", seats: mates.reduce((s, m) => s + m.seats, 0), name: mates.map((m) => m.name).join(" + "), orderId: id });
    } else {
      out.push({ key: t.id, tables: [t], joined: false, status: t.status, seats: t.seats, name: t.name, orderId: id });
    }
  }
  return out;
}

/** The one line that says why a table needs a person, or null. */
export function attentionText(t: DiningTable, now: number): string | null {
  const s = t.seating;
  if (!s) return null;
  if (s.unsent_count > 0) return `${s.unsent_count} ${s.unsent_count === 1 ? "item" : "items"} not sent to the kitchen`;
  const idle = minutesSince(s.last_activity_at, now);
  if (t.status === "billed" && idle !== null && idle >= BILLED_WARN_MIN) return `Waiting for payment, ${idle} min`;
  if (t.status === "occupied" && idle !== null && idle >= IDLE_WARN_MIN) return `No activity for ${idle} min`;
  return null;
}
export function groupAttention(g: TableGroup, now: number): string | null {
  for (const t of g.tables) { const a = attentionText(t, now); if (a) return a; }
  return null;
}

const orderOf = (g: TableGroup) => g.tables[0]?.seating ?? null;
export const groupItems = (g: TableGroup) => orderOf(g)?.item_count ?? 0;
export const groupGuests = (g: TableGroup) => orderOf(g)?.covers ?? 0;
export const groupTotal = (g: TableGroup) => orderOf(g)?.total_paise ?? 0;

export type DropPlan =
  | { kind: "merge"; from: TableGroup; into: TableGroup }
  | { kind: "move"; from: TableGroup; to: DiningTable }
  | { kind: "none"; why: string };

/** What happens when one table is picked up and dropped on another. */
export function planDrop(from: TableGroup, onto: TableGroup): DropPlan {
  if (from.key === onto.key) return { kind: "none", why: "That is the same table." };
  if (from.status !== "occupied" && from.status !== "billed") return { kind: "none", why: "Pick up a table that has a running order." };
  if (onto.status === "blocked" || onto.status === "inactive") return { kind: "none", why: `${onto.name} is not available. Unblock or switch it on first.` };
  if (onto.status === "free") {
    if (from.joined) return { kind: "none", why: `${from.name} sit together. Open Manage to move or join them.` };
    if (from.status === "billed") return { kind: "none", why: "The bill is printed. Re-open the bill before moving it." };
    return { kind: "move", from, to: onto.tables[0] };
  }
  if (from.status === "billed" || onto.status === "billed") return { kind: "none", why: "A table with a printed bill cannot be merged. Re-open the bill first." };
  if (!from.orderId || !onto.orderId) return { kind: "none", why: "That table has no running order." };
  return { kind: "merge", from, into: onto };
}

export interface FloorFigures { tables: number; seats: number; free: number; inUse: number; offTables: number; guests: number; attention: number }
export function floorFigures(tables: DiningTable[], now: number): FloorFigures {
  const groups = tableGroups(tables);
  const seen = new Set<string>();
  let guests = 0;
  for (const t of tables) {
    const id = t.seating?.order_id;
    if (id && !seen.has(id)) { seen.add(id); guests += t.seating?.covers ?? 0; }
  }
  return {
    tables: tables.length,
    seats: tables.filter((t) => t.is_active).reduce((s, t) => s + t.seats, 0),
    free: tables.filter((t) => t.status === "free").length,
    inUse: tables.filter((t) => t.status === "occupied" || t.status === "billed").length,
    offTables: tables.filter((t) => t.status === "blocked" || t.status === "inactive").length,
    guests,
    attention: groups.filter((g) => groupAttention(g, now)).length,
  };
}

export const MAX_SEATS = 99;
export function seatsProblem(raw: string): string | null {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= MAX_SEATS ? null : `Seats must be a whole number from 1 to ${MAX_SEATS}.`;
}
export const drawnNote = (n: number) => (n > 12 ? `Drawn as 12 chairs with a +${n - 12} badge. Billing and capacity still use ${n}.` : "The drawing follows the seats you pick.");

/** "Updated 8 seconds ago" for the refresh button. */
export function updatedText(lastAt: number | null, now: number): string {
  if (!lastAt) return "Not updated yet";
  const s = Math.max(0, Math.round((now - lastAt) / 1000));
  if (s < 5) return "Updated just now";
  if (s < 60) return `Updated ${s} seconds ago`;
  const m = Math.round(s / 60);
  return `Updated ${m} ${m === 1 ? "minute" : "minutes"} ago`;
}

/** Guests sitting at a running table (the order's guest count), or null when nobody entered it. */
export const groupTaken = (g: TableGroup): number | null => {
  const c = g.status === "occupied" || g.status === "billed" ? g.tables[0]?.seating?.covers : null;
  return typeof c === "number" && c > 0 ? c : null;
};

/** "5 of 6 seats taken, 42 min" for the card; says so when the guest count was never entered. */
export function takenLine(g: TableGroup, openMin: number): string {
  const n = groupTaken(g);
  const lead = g.joined ? "Joined. " : "";
  if (n === null) return `${lead}${openMin} min, guests not entered`;
  return `${lead}${n} of ${g.seats} seats taken, ${openMin} min`;
}
