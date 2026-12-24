import type { ChipTone } from "../components/ui/StatusChip";
import type { CommandStatus, Hub, SyncDevice, SyncSettings, SyncSettingsPatch, SyncStatus } from "./api/syncApi";

/** Plain words for the offline and sync screens. */

const TYPE_LABEL: Record<string, string> = {
  "order.open": "Opened an order", "order.patch": "Changed an order", "order.add_items": "Added dishes", "order.update_item": "Changed a dish",
  "order.cancel_item": "Cancelled a dish", "order.send": "Sent to the kitchen", "order.serve": "Marked served", "order.cancel": "Cancelled an order",
  "order.add_table": "Added a table", "order.remove_table": "Took a table off", "order.transfer_table": "Moved to another table",
  "order.move_items": "Moved dishes", "order.merge": "Merged orders", "order.bill": "Made the bill", "order.pay": "Took a payment",
  "order.settle": "Settled the bill", "order.advance": "Took an advance", "order.print": "Printed", "order.reopen": "Re-opened a bill",
  "order.cancel_bill": "Cancelled a bill", "order.refund": "Gave a refund", "kds.action": "Kitchen screen action", "shift.open": "Opened a shift",
  "shift.close": "Closed a shift", "till.cash_movement": "Cash in or out",
};
export const commandTypes = Object.keys(TYPE_LABEL);
export const typeLabel = (t: string) => TYPE_LABEL[t] ?? t.replace(/[._]/g, " ");

export const STATUS_LOOK: Record<CommandStatus, { label: string; tone: ChipTone }> = {
  applied: { label: "Done", tone: "success" }, rejected: { label: "Refused", tone: "danger" }, attention: { label: "Needs a manager", tone: "warning" },
  blocked: { label: "Waiting for another", tone: "warning" }, dismissed: { label: "Set aside", tone: "neutral" },
};

export function warningText(code: SyncStatus["warnings"][number]["code"]): string {
  switch (code) {
    case "BACKUP_OVERDUE": return "Has not saved a backup in a while";
    case "CLOCK_OFF": return "Its clock is wrong";
    case "PASS_EXPIRING": return "Offline sign-in pass runs out soon";
    case "HUB_OFFLINE": return "LAN hub is not reachable";
    case "HUB_HOLDING_WORK": return "LAN hub holds work that has not reached the cloud";
    default: return "Needs a look";
  }
}

export function durationText(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds < 0) return "-";
  if (seconds < 60) return "under 1 min";
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ${m % 60} min`;
  return `${Math.round(h / 24)} days`;
}

export function clockText(ms: number): string {
  const s = Math.abs(Math.round(ms / 1000));
  if (s < 5) return "correct";
  return `${durationText(s)} ${ms > 0 ? "ahead" : "behind"}`;
}

export function deviceState(d: SyncDevice): { label: string; tone: ChipTone } {
  if (d.status === "blocked") return { label: "Blocked", tone: "danger" };
  if (d.online) return { label: "Online", tone: "success" };
  if (d.offline_since) return { label: "Working offline", tone: "warning" };
  return { label: d.last_seen_at ? "No signal" : "Never connected", tone: "warning" };
}
export function hubState(h: Hub): { label: string; tone: ChipTone } {
  switch (h.status) {
    case "pending": return { label: h.enrollment_pending ? "Waiting to be set up" : "Code expired", tone: "warning" };
    case "blocked": return { label: "Blocked", tone: "danger" };
    case "retired": return { label: "Retired", tone: "neutral" };
    default: return h.online ? { label: "Online", tone: "success" } : { label: "Offline", tone: "warning" };
  }
}

export interface RuleNumber { key: keyof SyncSettings; label: string; hint: string; min: number; max: number; unit: string }
export const SYNC_NUMBERS: RuleNumber[] = [
  { key: "max_offline_hours", label: "Longest a terminal may work offline", hint: "0 means no limit. After this it must connect before selling again.", min: 0, max: 8760, unit: "hours" },
  { key: "max_late_sync_days", label: "Oldest work that is still accepted", hint: "Work older than this is held for a manager.", min: 1, max: 365, unit: "days" },
  { key: "max_clock_skew_seconds", label: "Clock may be wrong by", hint: "More than this and the terminal's times are not trusted.", min: 5, max: 86400, unit: "seconds" },
  { key: "backup_warn_days", label: "Warn when no backup for", hint: "Shown on the terminal and on this page.", min: 1, max: 365, unit: "days" },
  { key: "device_offline_after_seconds", label: "Terminal counts as offline after", hint: "No sign from it for this long.", min: 30, max: 3600, unit: "seconds" },
];
export function syncProblems(s: SyncSettings): Record<string, string> {
  const p: Record<string, string> = {};
  for (const r of SYNC_NUMBERS) { const v = s[r.key] as number; if (!Number.isInteger(v) || v < r.min || v > r.max) p[r.key] = `Use a whole number from ${r.min} to ${r.max}.`; }
  return p;
}
export function syncDiff(before: SyncSettings, after: SyncSettings): SyncSettingsPatch {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(after) as Array<keyof SyncSettings>) {
    if (k === "version" || k === "updated_at" || k === "outlet_id") continue;
    if (after[k] !== before[k]) out[k] = after[k];
  }
  return out as SyncSettingsPatch;
}

/** The address a hub is reached at, for staff to read. */
export function hubAddress(h: Hub): string {
  return h.lan_addresses.length ? h.lan_addresses.map((a) => a.url.replace(/^https?:\/\//, "")).join(", ") : "-";
}
export function syncErrorText(code: string | undefined, fallback: string): string {
  switch (code) {
    case "SETTINGS_VERSION_CONFLICT":
    case "VERSION_CONFLICT": return "Someone else changed this a moment ago. The latest is loaded now, please check and try again.";
    default: return fallback;
  }
}

const FLAG_LABEL: Record<string, string> = {
  clock_skew: "The terminal clock was wrong", offline: "Done while offline", via_hub: "Came through the LAN hub",
  bill_variance: "The bill total differs from the cloud", renumbered: "The bill number was changed",
};
export const flagText = (f: string) => FLAG_LABEL[f] ?? f.replace(/_/g, " ");

export const RESOLVE_TEXT: Record<"retry" | "force" | "dismiss", { label: string; help: string; needsNote: boolean; confirm: string }> = {
  retry: { label: "Try again", help: "Runs the command again with today's rules. Good when the problem was fixed, such as a dish that was added to the menu.", needsNote: false, confirm: "It was tried again." },
  force: { label: "Accept anyway", help: "Applies the command even though a rule was broken. Use it when you know what the terminal did was right.", needsNote: true, confirm: "It was accepted." },
  dismiss: { label: "Set aside", help: "Leaves the command out for good. Nothing it did will reach the cloud. Use it for a mistake that has no effect to keep.", needsNote: true, confirm: "It was set aside." },
};
/** A command that only waits for an earlier one is not decided by itself: decide the earlier one and it follows. */
export const canResolve = (status: CommandStatus) => status === "attention" || status === "rejected";

/** Default report window: the last seven days, as YYYY-MM-DD for the date inputs. */
export function lastDays(n: number, now = new Date()): { from: string; to: string } {
  const d = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  const from = new Date(now); from.setDate(from.getDate() - (n - 1));
  return { from: d(from), to: d(now) };
}
