import type { ChipTone } from "../components/ui/StatusChip";
import type { ItemStatus, KdsSettings, KdsSettingsPatch, KdsStation, KdsTicket, Level } from "./api/kdsApi";

/** Plain words for the kitchen screens. Nothing here talks to the server. */

export const LEVEL_TONE: Record<Level, ChipTone> = { ok: "success", warn: "warning", late: "danger", held: "neutral" };
export const LEVEL_LABEL: Record<Level, string> = { ok: "On time", warn: "Getting late", late: "Late", held: "On hold" };
export const ITEM_LABEL: Record<ItemStatus, string> = { sent: "New", preparing: "Cooking", ready: "Ready", served: "Handed over", cancelled: "Cancelled" };
export const LOAD_LOOK: Record<KdsStation["load"], { label: string; tone: ChipTone }> = {
  low: { label: "Quiet", tone: "success" }, busy: { label: "Busy", tone: "warning" }, overloaded: { label: "Too much", tone: "danger" },
};
export const ORDER_TYPE: Record<KdsTicket["order_type"], string> = { dine_in: "Dine-in", takeaway: "Takeaway", delivery: "Delivery", counter: "Counter" };

export function ticketTitle(t: Pick<KdsTicket, "tables" | "order_type" | "order_no" | "round_no">): string {
  const where = t.tables.length ? t.tables.join(", ") : ORDER_TYPE[t.order_type];
  return `${where}${t.order_no ? ` · #${t.order_no}` : ""}${t.round_no && t.round_no > 1 ? ` · round ${t.round_no}` : ""}`;
}

export function minutesText(m: number | null | undefined): string {
  if (m === null || m === undefined) return "-";
  if (m < 1) return "under 1 min";
  if (m < 60) return `${Math.round(m)} min`;
  return `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`;
}

/** What the server says about an action that was not done, in words a cook can use. */
export function skippedText(reason: string): string {
  switch (reason) {
    case "not_found": return "That dish is not in the kitchen any more.";
    case "wrong_state": return "Someone already moved that dish on.";
    case "cancelled": return "The waiter cancelled that dish.";
    case "not_sent": return "That dish was not sent to the kitchen yet.";
    case "held": return "That dish is on hold. Fire it first.";
    case "not_ready": return "That dish is not ready yet.";
    case "already_started": return "Cooking has already started.";
    case "too_old": return "That ticket is too old to change.";
    case "not_cancelled": return "That dish was not cancelled.";
    case "order_closed": return "The bill is already made for this order.";
    default: return "That could not be done.";
  }
}

export interface NumberRule { key: keyof KdsSettings; label: string; hint: string; min: number; max: number; unit: string }
export const KDS_NUMBERS: NumberRule[] = [
  { key: "default_prep_minutes", label: "Usual cooking time", hint: "Used for a dish that has no time of its own.", min: 1, max: 180, unit: "minutes" },
  { key: "warn_at_percent", label: "Turn yellow at", hint: "Share of the cooking time used up. 100 means right on time.", min: 50, max: 300, unit: "%" },
  { key: "late_at_percent", label: "Turn red at", hint: "Must be more than the yellow value.", min: 60, max: 600, unit: "%" },
  { key: "ready_keep_minutes", label: "Keep ready dishes for", hint: "How long a ready dish waits on the screen to be picked up.", min: 1, max: 120, unit: "minutes" },
  { key: "station_capacity", label: "Dishes a station can cook at once", hint: "More than this waiting makes the station show Busy.", min: 1, max: 50, unit: "dishes" },
  { key: "history_minutes", label: "Show finished tickets for", hint: "The Recent list on the kitchen screen.", min: 5, max: 480, unit: "minutes" },
  { key: "stale_after_hours", label: "Hide tickets older than", hint: "Forgotten tickets leave the screen after this long.", min: 1, max: 72, unit: "hours" },
  { key: "screen_offline_after_seconds", label: "Screen counts as off after", hint: "No sign from a screen for this long.", min: 15, max: 600, unit: "seconds" },
];

export function kdsProblems(s: KdsSettings): Record<string, string> {
  const p: Record<string, string> = {};
  for (const r of KDS_NUMBERS) {
    const v = s[r.key] as number;
    if (!Number.isInteger(v) || v < r.min || v > r.max) p[r.key] = `Use a whole number from ${r.min} to ${r.max}.`;
  }
  if (!p.warn_at_percent && !p.late_at_percent && s.late_at_percent <= s.warn_at_percent) p.late_at_percent = "Red must come after yellow.";
  return p;
}

export function kdsDiff(before: KdsSettings, after: KdsSettings): KdsSettingsPatch {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(after) as Array<keyof KdsSettings>) {
    if (k === "version" || k === "updated_at") continue;
    if (after[k] !== before[k]) out[k] = after[k];
  }
  return out as KdsSettingsPatch;
}

/** The tickets of one column, oldest first, rush tickets on top. */
export function sortTickets(list: KdsTicket[]): KdsTicket[] {
  return [...list].sort((a, b) => Number(b.rush) - Number(a.rush) || (a.sent_at ?? "").localeCompare(b.sent_at ?? ""));
}

/** Keys of tickets that were not on the screen before (for the "new order" sound). */
export function newTicketKeys(before: Set<string> | null, now: KdsTicket[]): string[] {
  if (!before) return [];
  return now.filter((t) => t.state === "new" && !before.has(t.key)).map((t) => t.key);
}
