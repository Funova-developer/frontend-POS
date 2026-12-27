/** Words and sums for the Offers screens. Pure helpers, so they can be tested. */
import type { Coupon } from "./api/crmApi.ts";
import { couponLook, type CouponLook } from "./crmText.ts";
import { formatBp, formatRupees } from "./money.ts";

type Shape = Pick<Coupon, "kind" | "value" | "max_discount_paise" | "min_bill_paise">;
type Timed = Pick<Coupon, "active" | "starts_at" | "ends_at" | "max_uses" | "used_count">;

const DAY = 86_400_000;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** "20%" / "₹100": the big number on a coupon. */
export const offerBig = (c: Pick<Coupon, "kind" | "value">) => (c.kind === "percent" ? formatBp(c.value) : formatRupees(c.value).replace(/\.00$/, ""));
/** "20% off" / "₹100 off". */
export const offerHeadline = (c: Pick<Coupon, "kind" | "value">) => `${offerBig(c)} off`;
/** "up to ₹200" for a capped percent coupon, else "". */
export const offerCap = (c: Pick<Coupon, "kind" | "max_discount_paise">) => (c.kind === "percent" && c.max_discount_paise ? `up to ${formatRupees(c.max_discount_paise).replace(/\.00$/, "")}` : "");

/** What a coupon takes off a bill (same sum as the server). Null when the bill is under the minimum. */
export function saving(c: Shape, billPaise: number): number | null {
  if (billPaise <= 0 || billPaise < c.min_bill_paise) return null;
  let off = c.kind === "percent" ? Math.round((billPaise * c.value) / 10000) : c.value;
  if (c.kind === "percent" && c.max_discount_paise) off = Math.min(off, c.max_discount_paise);
  return Math.min(off, billPaise);
}

export type RuleChip = { icon: "bill" | "clock" | "user" | "count" | "star"; text: string };
/** The rules of a coupon as short chips, in the order a cashier asks about them. */
export function ruleChips(c: Coupon): RuleChip[] {
  const out: RuleChip[] = [];
  if (c.customer_name) out.push({ icon: "star", text: `Only for ${c.customer_name}` });
  if (c.min_bill_paise) out.push({ icon: "bill", text: `On bills of ${formatRupees(c.min_bill_paise).replace(/\.00$/, "")}+` });
  if (c.starts_at && c.ends_at) out.push({ icon: "clock", text: `${shortDate(c.starts_at)} to ${shortDate(c.ends_at)}` });
  else if (c.ends_at) out.push({ icon: "clock", text: `Until ${shortDate(c.ends_at)}` });
  else if (c.starts_at) out.push({ icon: "clock", text: `From ${shortDate(c.starts_at)}` });
  if (c.max_uses_per_customer) out.push({ icon: "user", text: c.max_uses_per_customer === 1 ? "Once per guest" : `${c.max_uses_per_customer} times per guest` });
  return out;
}

/** How much of a coupon's total limit is used, 0 to 100. Null when it has no limit. */
export const usagePercent = (c: Pick<Coupon, "max_uses" | "used_count">): number | null =>
  c.max_uses ? Math.min(100, Math.round((c.used_count / c.max_uses) * 100)) : null;

export type CouponStateId = "live" | "later" | "off" | "ended" | "used_up";
/** One state per coupon, so the filter chips and the card agree. */
export function stateOf(c: Timed, now = Date.now()): CouponStateId {
  const look = couponLook(c, now).label;
  return look === "Live" ? "live" : look === "Starts later" ? "later" : look === "Switched off" ? "off" : look === "Ended" ? "ended" : "used_up";
}
export const lookOf = (c: Timed, now = Date.now()): CouponLook => couponLook(c, now);

/** A coupon that is live and ends within `days` days. */
export const endsSoon = (c: Timed, days = 7, now = Date.now()) =>
  stateOf(c, now) === "live" && !!c.ends_at && new Date(c.ends_at).getTime() - now <= days * DAY;

/** "DIWALI10" from "Diwali 10% off": letters and digits of the name, capitals, at most 10 characters. */
export function makeCode(name: string, pick: () => number = Math.random): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter((w) => w && w !== "OFF");
  const base = words.join("").slice(0, 10);
  if (base.length >= 3) return base;
  return `${base}${Math.floor(pick() * 9000 + 1000)}`.slice(0, 10);
}

/** Start and end of the quick date choices. Dates are the local day boundaries. */
export function datePresets(now = new Date()): { id: string; label: string; starts: Date | null; ends: Date | null }[] {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const today = startOfDay(now);
  const endOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 0);
  const toSat = (6 - today.getDay() + 7) % 7;
  const sat = new Date(today.getTime() + toSat * DAY);
  const sun = new Date(sat.getTime() + DAY);
  const weekendNow = today.getDay() === 6 || today.getDay() === 0;
  return [
    { id: "today", label: "Today", starts: now, ends: endOf(today) },
    { id: "weekend", label: "This weekend", starts: weekendNow ? now : sat, ends: endOf(today.getDay() === 0 ? today : sun) },
    { id: "7", label: "Next 7 days", starts: now, ends: endOf(new Date(today.getTime() + 7 * DAY)) },
    { id: "30", label: "Next 30 days", starts: now, ends: endOf(new Date(today.getTime() + 30 * DAY)) },
    { id: "none", label: "No end date", starts: null, ends: null },
  ];
}

/** A short WhatsApp message a staff member can send for a coupon. */
export function shareText(c: Coupon, business = ""): string {
  const cap = offerCap(c);
  const min = c.min_bill_paise ? ` on bills of ${formatRupees(c.min_bill_paise).replace(/\.00$/, "")}+` : "";
  const until = c.ends_at ? ` Valid till ${shortDate(c.ends_at)}.` : "";
  return `${business ? `${business}: ` : ""}Show code ${c.code} at the counter and get ${offerHeadline(c)}${cap ? ` (${cap})` : ""}${min}.${until}`;
}

// ---------------------------------------------------------------- loyalty

/** Points a bill earns for a guest on a tier (multiplier in basis points, 10000 = normal speed). Same sum as the server. */
export const pointsFor = (billPaise: number, per100: number, multiplierBp = 10000) =>
  Math.max(0, Math.floor((Math.floor((billPaise * per100) / 10000) * multiplierBp) / 10000));

/** Most points that may pay on a bill, by the percent limit and by what the guest has. */
export function maxSpend(billPaise: number, maxPercent: number, pointValuePaise: number, balance: number): number {
  if (pointValuePaise <= 0) return 0;
  return Math.min(balance, Math.floor(Math.floor((billPaise * maxPercent) / 100) / pointValuePaise));
}

export type TierTone = "bronze" | "silver" | "gold" | "platinum" | "plain";
/** The metal a tier name stands for, so the ladder can colour it. */
export function tierTone(name: string): TierTone {
  const n = name.toLowerCase();
  return /platinum|diamond/.test(n) ? "platinum" : /gold/.test(n) ? "gold" : /silver/.test(n) ? "silver" : /bronze|copper/.test(n) ? "bronze" : "plain";
}

/** Where a coupon works, in words: "All outlets", "Main", "Main and Garden", "3 outlets". `names` maps an outlet id to its name. */
export function scopeLabel(ids: string[] | null | undefined, names: Record<string, string>): string {
  if (!ids) return "All outlets";
  const n = ids.map((i) => names[i] ?? "An outlet");
  if (n.length === 0) return "No outlet";
  if (n.length === 1) return n[0];
  if (n.length === 2) return `${n[0]} and ${n[1]}`;
  return `${n.length} outlets`;
}
/** Does a coupon work at this outlet? */
export const appliesAt = (c: Pick<Coupon, "outlet_ids">, outletId: string) => !c.outlet_ids || c.outlet_ids.includes(outletId);
/** Why a person cannot change a coupon, for the card. Empty when they can. */
export function lockedReason(c: Pick<Coupon, "outlet_ids" | "can_edit">): string {
  if (c.can_edit) return "";
  return c.outlet_ids ? "Includes an outlet you do not manage" : "Set for every outlet. Only the owner changes it.";
}
