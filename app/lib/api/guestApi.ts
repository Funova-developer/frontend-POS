import { ApiError } from "../apiClient";
import { CORE_API_BASE_URL } from "../coreApiClient";
import type { GuestLook } from "../guestLook";

/**
 * The guest side of QR ordering. The guest has no account: the access token from the scan is the proof, and it is kept in the browser.
 * Calls go to `/api/guest/*` on the gateway (the same host as the console API, another path).
 */
export const GUEST_API_BASE_URL =
  process.env.NEXT_PUBLIC_GUEST_API_BASE_URL?.replace(/\/$/, "") || CORE_API_BASE_URL.replace(/\/api\/core$/, "/api/guest");

export type Diet = "veg" | "non_veg" | "egg" | "vegan" | string | null;
export interface Modifier { id: string; name: string; name_local: string | null; price_paise: number | null; diet: Diet; is_default: boolean; available: boolean }
export interface ModifierGroup { group_id: string; name: string; name_local: string | null; min_select: number | null; max_select: number | null; modifiers: Modifier[] }
export interface Variant { id: string; name: string; name_local: string | null; price_paise: number | null; is_default: boolean }
export interface MenuItem {
  id: string; category_id: string | null; name: string; name_local: string | null; description: string | null; description_local: string | null;
  item_type: string; diet: Diet; tags: string[]; allergens: string[]; spice_level: number | null; prep_time_min: number | null; sort_order: number;
  price_paise: number | null; tax_inclusive: boolean; available_now: boolean; unavailable_reason: string | null;
  variants: Variant[]; modifier_groups: ModifierGroup[]; combo: unknown | null;
  /** Version of the dish picture (null = no picture). The picture itself comes from `pictureUrl("menu-image", ...)`. */
  image_rev?: string | null;
  /** Only used by the Look studio preview, which has no server to ask. */
  image_url?: string | null;
}
export interface MenuCategory { id: string; parent_id: string | null; name: string; name_local: string | null; sort_order: number; available_now: boolean }
export interface Kitchen { level: "normal" | "busy" | "very_busy"; expected_wait_minutes: number | null; message: string | null }
export interface Menu { revision: string; currency: string; show_prices: boolean; categories: MenuCategory[]; items: MenuItem[]; popular_ids: string[]; kitchen: Kitchen; generated_at: string }

export interface Lane { state: string; reason: string; distance_m: number | null; range_m: number | null; needs_location: boolean; can_order: boolean; can_call: boolean; message: string | null }
export interface GuestSettings {
  coupons_enabled: boolean; feedback_enabled: boolean; remember_enabled: boolean; mode: "approval" | "auto"; verification: "none" | "table_code";
  waiter_call_enabled: boolean; bill_request_enabled: boolean; show_prices: boolean; group_cart: boolean; suggestions_enabled: boolean; ask_phone: "off" | "optional";
  location_check: boolean; range_meters: number; max_qty_per_item: number; max_items_per_order: number; max_order_paise: number; pending_timeout_minutes: number;
}
export interface GuestSession {
  id: string; kind: "table" | "pickup"; status: "active" | "closed"; close_reason: string | null; opened_at: string; expires_at: string; covers: number | null;
  outlet: { id: string; name: string; has_logo: boolean; phone: string | null; address: string | null }; table: { id: string; name: string; floor_name: string; seats: number } | null;
  needs_code: boolean; code_locked_until: string | null; ordering: { open: boolean; reason: string | null; message: string | null };
  lane: Lane; qr: { state: "on" | "paused" | "off" | "discontinued"; note: string | null };
  order: { order_no: number | null; status: string; order_type: string } | null;
  me: { id: string; nickname: string | null; phone: string | null; verified: boolean };
  participants: Array<{ id: string; nickname: string | null; is_me: boolean }>;
  settings: GuestSettings; look: GuestLook; coupon: { code: string } | null;
  customer_link: { remembered: boolean; offers_ok: boolean; language: "en" | "hi" | null };
}
export interface GuestOffer { code: string; name: string; description: string | null; kind: "percent" | "amount"; value: number; max_discount_paise: number | null; min_bill_paise: number; ends_at: string | null }
/** The address of a picture (dish or banner). An image tag cannot send a header, so the visit token goes in the address. */
export const pictureUrl = (kind: "menu-image" | "banner-image", id: string, token: string, rev?: string | null): string =>
  `${GUEST_API_BASE_URL}/${kind}/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}${rev ? `&v=${rev}` : ""}`;
export interface CouponPreview { code: string; applies: boolean; discount_paise: number; reason: string | null; min_bill_paise: number | null }
export interface CartLine {
  id: string; participant_id: string; nickname: string | null; is_mine: boolean; product_id: string; name: string | null; variant_id: string | null; variant_name: string | null;
  quantity: number; modifiers: Array<{ id: string; name: string; price_paise: number }>; note: string | null; unit_price_paise: number | null; total_paise: number | null;
  problem: { code: string; message: string } | null;
}
export interface Cart {
  lines: CartLine[]; coupon: (CouponPreview & { error: { code: string; message: string } | null }) | null;
  subtotal_paise: number; tax_paise: number; total_paise: number; valid: boolean; line_count: number; tax_note: string;
}
export interface GuestOrder {
  id: string; status: "awaiting_payment" | "pending" | "accepted" | "rejected" | "cancelled" | "expired"; submitted_at: string; reject_reason: string | null;
  total_paise: number; note: string | null; kind: string; lines: Array<{ line: number; name: string; variant_name: string | null; quantity: number; total_paise: number; nickname: string | null; removed: boolean }>;
  order_id: string | null; is_mine?: boolean; duplicate?: boolean;
}
export interface Track {
  kitchen: Kitchen; waiting_approval: Array<{ guest_order_id: string; submitted_at: string; total_paise: number; items: number }>;
  order: { order_no: number | null; status: string; order_type: string; tables: string[] } | null;
  items: Array<{ id: string; name: string; variant_name: string | null; quantity: number; modifiers: Array<{ id: string; name: string; price_paise: number }>; note: string | null; stage: "queued" | "cooking" | "ready" | "served" | "cancelled"; total_paise: number | null }>;
  eta: { minutes: number; at: string | null; waiting_items: number; ready_items: number } | null;
  stage: "nothing_ordered" | "waiting_for_staff" | "sent" | "cooking" | "ready" | "all_served" | "billed" | "paid"; pickup_ready?: boolean;
}
export interface Bill {
  order: { order_no: number | null; status: string; tables: string[] } | null;
  items: Array<{ name: string; variant_name: string | null; quantity: number; line_total_paise: number; by: string | null }>;
  lines_total_paise: number; subtotal_paise: number; tax_paise: number; discount_paise: number; other_charges_paise: number; total_paise: number; final: boolean; note: string;
  by_guest: Array<{ participant_id: string | null; nickname: string | null; is_me: boolean; items_total_paise: number }>;
  equal_split: { ways: number; shares_paise: number[] } | null; coupon: Cart["coupon"];
}
export interface GuestRequest { id: string; kind: "waiter" | "bill" | "water" | "other"; note: string | null; status: "open" | "seen" | "done"; created_at: string }
export interface FeedbackMine { given: boolean; enabled: boolean; feedback: { id: string; rating: number; comment: string | null; tags: string[] } | null }
export interface FeedbackDone { rating: number; review_url: string | null; updated: boolean }
export interface CartLineIn { product_id: string; variant_id?: string | null; quantity: number; modifier_ids?: string[]; note?: string }

async function call<T>(method: string, path: string, token: string | null, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${GUEST_API_BASE_URL}${path}`, {
      method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError("Cannot reach the server. Check the internet and try again.", 0, "NETWORK_ERROR");
  }
  const data = (await res.json().catch(() => null)) as (Record<string, unknown> & { error?: string; message?: string; code?: string }) | null;
  if (!res.ok) throw new ApiError(data?.error || data?.message || `Request failed (${res.status})`, res.status, data?.code, (data as { details?: unknown } | null)?.details ?? data);
  return data as T;
}

export const guestApi = {
  scan: (b: { qr: string; access_token?: string; nickname?: string }) => call<{ access_token: string; session: GuestSession }>("POST", "/scan", null, b),
  me: (t: string) => call<GuestSession>("GET", "/me", t),
  verify: (t: string, code: string) => call<GuestSession>("POST", "/verify", t, { code }),
  profile: (t: string, b: { nickname?: string; phone?: string | null; covers?: number; language?: "en" | "hi"; remember_me?: boolean; offers_ok?: boolean }) => call<GuestSession>("PATCH", "/profile", t, b),
  location: (t: string, b: { lat: number; lng: number; accuracy_m?: number }) => call<{ lane: Lane }>("PUT", "/location", t, b),
  menu: (t: string) => call<Menu>("GET", "/menu", t),
  offers: (t: string) => call<{ data: GuestOffer[] }>("GET", "/offers", t),
  cart: (t: string) => call<Cart>("GET", "/cart", t),
  addLine: (t: string, b: CartLineIn) => call<Cart>("POST", "/cart/lines", t, b),
  setLine: (t: string, id: string, b: { quantity?: number; note?: string | null }) => call<Cart>("PATCH", `/cart/lines/${id}`, t, b),
  removeLine: (t: string, id: string) => call<Cart>("DELETE", `/cart/lines/${id}`, t),
  clearMine: (t: string) => call<Cart>("DELETE", "/cart", t),
  coupon: (t: string, code: string) => call<CouponPreview>("POST", "/coupon", t, { code }),
  clearCoupon: (t: string) => call<{ code: null }>("DELETE", "/coupon", t),
  send: (t: string, b: { client_ref: string; expected_total_paise?: number; scope?: "all" | "mine"; note?: string; name?: string; phone?: string }) => call<GuestOrder>("POST", "/orders", t, b),
  orders: (t: string) => call<{ data: GuestOrder[] }>("GET", "/orders", t),
  cancelOrder: (t: string, id: string) => call<GuestOrder>("POST", `/orders/${id}/cancel`, t),
  track: (t: string) => call<Track>("GET", "/order", t),
  bill: (t: string, ways?: number) => call<Bill>("GET", `/bill${ways ? `?ways=${ways}` : ""}`, t),
  call: (t: string, b: { kind: GuestRequest["kind"]; note?: string }) => call<GuestRequest>("POST", "/requests", t, b),
  requests: (t: string) => call<{ data: GuestRequest[] }>("GET", "/requests", t),
  withdraw: (t: string, id: string) => call<GuestRequest>("POST", `/requests/${id}/withdraw`, t),
  feedbackMine: (t: string) => call<FeedbackMine>("GET", "/feedback", t),
  feedback: (t: string, b: { rating: number; comment?: string; tags?: string[] }) => call<FeedbackDone>("POST", "/feedback", t, b),
};
