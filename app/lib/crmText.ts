/** Words for the loyalty and coupon screens. Pure helpers, so they can be tested. */

export const KIND_TEXT: Record<string, string> = {
  earn: "Earned on a bill",
  redeem: "Spent on a bill",
  adjust: "Changed by staff",
  reverse_earn: "Taken back (bill cancelled)",
  reverse_redeem: "Given back (bill cancelled)",
};

/** "+120" / "-50" for the points history. */
export const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

/** 12500 -> "1.25x" (tier speed-up written in basis points). */
export function multiplierText(bp: number): string {
  const v = bp / 10000;
  return `${Number.isInteger(v) ? v : v.toFixed(2).replace(/0+$/, "")}x`;
}

export type CouponLook = { label: string; tone: "success" | "neutral" | "warning" | "danger" };
/** Where a coupon stands today: usable, switched off, not started or ended. */
export function couponLook(c: { active: boolean; starts_at: string | null; ends_at: string | null; max_uses: number | null; used_count: number }, now = Date.now()): CouponLook {
  if (!c.active) return { label: "Switched off", tone: "neutral" };
  if (c.ends_at && new Date(c.ends_at).getTime() <= now) return { label: "Ended", tone: "danger" };
  if (c.starts_at && new Date(c.starts_at).getTime() > now) return { label: "Starts later", tone: "warning" };
  if (c.max_uses !== null && c.used_count >= c.max_uses) return { label: "Used up", tone: "warning" };
  return { label: "Live", tone: "success" };
}
