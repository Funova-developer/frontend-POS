/** Words and small calculations for the customer screens. Pure, so they can be tested. */
import type { SegmentKey, SortKey } from "./api/customerBookApi";

export const SEGMENT_TEXT: Record<SegmentKey, string> = {
  new: "New this month", regular: "Regulars", lapsed: "Not seen for 30 days", never: "Never billed", due: "Owes money", birthday: "Birthday this month", points: "Has points",
};
export const SORT_TEXT: Record<SortKey, string> = {
  name: "Name (A to Z)", recent: "Last visit", spend: "Spent the most", visits: "Visits", points: "Points", due: "Owes the most", newest: "Newest first",
};

/** "Rohit Bisht" -> "RB". A number-only name gives the last two digits. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  if (/^\+?\d[\d\s-]*$/.test(name.trim())) return name.replace(/\D/g, "").slice(-2);
  return words.slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
}

/** The same person always gets the same colour (0 to 4). */
export function toneOf(key: string): number {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 5;
}

/** A label as it is stored: lower case, single spaces, no hash sign. */
export function cleanTag(raw: string): string {
  return raw.trim().replace(/^#+/, "").replace(/\s+/g, " ").toLowerCase().slice(0, 24);
}
export function addTag(tags: string[], raw: string): string[] {
  const t = cleanTag(raw);
  if (!t || tags.includes(t) || tags.length >= 10) return tags;
  return [...tags, t];
}

const DAY = 86_400_000;
/** "Today", "Yesterday", "5 days ago", "3 weeks ago", "2 months ago", "Never". */
export function lastVisitText(iso: string | null, now = Date.now()): string {
  if (!iso) return "Never";
  const days = Math.floor((now - new Date(iso).getTime()) / DAY);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 365) return `${Math.floor(days / 30)} months ago`;
  return `${Math.floor(days / 365)} year${days >= 730 ? "s" : ""} ago`;
}
/** Has not been seen for more than 30 days (or never). */
export const isQuiet = (iso: string | null, now = Date.now()) => !iso || now - new Date(iso).getTime() > 30 * DAY;

/** 120000 paise -> "₹1.2k", 1500000 -> "₹15k", 25000000 -> "₹2.5L". For chart labels. */
export function shortRupees(paise: number): string {
  const r = Math.round(paise / 100);
  if (r >= 10_000_000) return `₹${trim(r / 10_000_000)}Cr`;
  if (r >= 100_000) return `₹${trim(r / 100_000)}L`;
  if (r >= 1000) return `₹${trim(r / 1000)}k`;
  return `₹${r}`;
}
const trim = (n: number) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10).toString();

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-11" -> "Nov". */
export const monthName = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym;

/** Bar heights (0 to 1) for the spend chart, from the highest month. A month with money never disappears. */
export function barHeights(values: number[]): number[] {
  const max = Math.max(0, ...values);
  if (!max) return values.map(() => 0);
  return values.map((v) => (v > 0 ? Math.max(0.04, v / max) : 0));
}

export const ORDER_TYPE_TEXT: Record<string, string> = { dine_in: "Dine-in", takeaway: "Takeaway", delivery: "Delivery", counter: "Counter" };
/** Shares of each order type in percent, rounded so that they add up to 100. */
export function mixPercents(mix: { order_type: string; orders: number }[]): { label: string; orders: number; percent: number }[] {
  const total = mix.reduce((n, m) => n + m.orders, 0);
  if (!total) return [];
  const raw = mix.map((m) => ({ label: ORDER_TYPE_TEXT[m.order_type] ?? m.order_type, orders: m.orders, percent: Math.floor((m.orders / total) * 100) }));
  let left = 100 - raw.reduce((n, m) => n + m.percent, 0);
  for (let i = 0; left > 0 && raw.length; i = (i + 1) % raw.length, left--) raw[i]!.percent += 1;
  return raw;
}

/** What the server says when a name is left out: the number stands in. */
export const displayName = (c: { name: string; phone?: string | null }) => c.name || c.phone || "Guest";

/** Whether a birthday ("YYYY-MM-DD") falls within the next `days` days, any year. */
export function birthdaySoon(dob: string | null, days = 7, now = new Date()): boolean {
  if (!dob) return false;
  const [, m, d] = dob.split("-").map(Number);
  for (let i = 0; i <= days; i++) {
    const x = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    if (x.getMonth() + 1 === m && x.getDate() === d) return true;
  }
  return false;
}
export function birthdayText(dob: string | null): string | null {
  if (!dob) return null;
  const [, m, d] = dob.split("-").map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]}`;
}

/** The text of an offer, written once so staff only add the code. */
export function offerText(code: string, what: string): string {
  return `A little thank-you from us: use code ${code} on your next bill and get ${what}. See you soon!`;
}
export function couponWhat(c: { kind: "percent" | "amount"; value: number; max_discount_paise: number | null }): string {
  if (c.kind === "percent") {
    const pct = c.value / 100;
    const cap = c.max_discount_paise ? `, up to ₹${Math.round(c.max_discount_paise / 100)}` : "";
    return `${Number.isInteger(pct) ? pct : pct.toFixed(1)}% off${cap}`;
  }
  return `₹${Math.round(c.value / 100)} off`;
}

export const CONSENT_CHANNELS = [["whatsapp", "WhatsApp"], ["sms", "SMS"], ["email", "Email"]] as const;

export type HeroTone = "vip" | "platinum" | "gold" | "silver" | "bronze" | "plain";
/** The look of a guest's header: VIP first, else the loyalty tier by its name, else plain. */
export function heroTone(tags: string[], tier?: string | null): HeroTone {
  if (tags.includes("vip")) return "vip";
  const t = (tier ?? "").toLowerCase();
  if (t.includes("platinum") || t.includes("diamond")) return "platinum";
  if (t.includes("gold")) return "gold";
  if (t.includes("silver")) return "silver";
  if (t.includes("bronze") || t.includes("copper")) return "bronze";
  return "plain";
}
