import { coreBlob, coreRequest, coreUpload } from "../coreApiClient";
import type { GuestLook, LookPalette } from "../guestLook";

/**
 * QR ordering, the staff side: the rules of the outlet, the QR of every table, the orders and calls
 * guests send, the visits running now, and the payments guests make from their phone.
 * The guest page itself is a separate site; these are only the calls the console needs.
 */

export type Lane = "near" | "far" | "unknown" | "not_checked" | "pickup";
export type QrState = "on" | "paused" | "off" | "discontinued";
export type PayProvider = "none" | "manual_upi" | "razorpay";
export type PayPolicy = "off" | "optional" | "required_pickup" | "required_all";

export interface QrSettings {
  enabled: boolean;
  mode: "approval" | "auto";
  verification: "none" | "table_code";
  start_session: "guest" | "staff";
  allow_pickup: boolean;
  pending_timeout_minutes: number;
  max_pending_orders: number;
  max_items_per_order: number;
  max_qty_per_item: number;
  max_order_paise: number;
  session_hours: number;
  last_order_time: string | null;
  closed_message: string | null;
  waiter_call_enabled: boolean;
  bill_request_enabled: boolean;
  show_prices: boolean;
  group_cart: boolean;
  suggestions_enabled: boolean;
  ask_phone: "off" | "optional";
  location_check: boolean;
  outlet_lat: number | null;
  outlet_lng: number | null;
  range_meters: number;
  far_policy: "request_only" | "block";
  pay_provider: PayProvider;
  pay_upi_id: string | null;
  pay_payee_name: string | null;
  pay_policy: PayPolicy;
  coupons_enabled: boolean;
  feedback_enabled: boolean;
  remember_enabled: boolean;
  low_rating_at: number;
  pickup_qr_version: number;
  version: number;
  updated_at: string;
}
export type QrSettingsPatch = Partial<Omit<QrSettings, "version" | "updated_at" | "pickup_qr_version">>;

/** The look of the guest page as the owner saved it, plus the version to send back and the colour presets. */
export type LookSaved = Omit<GuestLook, "accent"> & { accent: string; brand_logo: "outlet" | "business" | "none"; version: number; updated_at: string; presets: Array<{ id: Exclude<LookPalette, "custom">; name: string; accent: string; ink: string }> };
export type LookPatch = Partial<Omit<GuestLook, "accent">>;
export interface GuestCard { id: string; name: string | null; visits: number; spend_paise: number; last_visit_at: string | null; points: number; tags: string[]; returning: boolean }
export interface FeedbackRow {
  id: string; rating: number; comment: string | null; tags: string[]; status: "new" | "seen"; created_at: string; table: string | null; kind: "table" | "pickup"; nickname: string | null;
  phone?: string | null; customer?: GuestCard | null; seen_by: string | null; seen_at: string | null; staff_note: string | null; low: boolean;
}
export interface FeedbackSummary { days: number; total: number; average: number | null; stars: number[]; new_count: number; low_count: number; unseen_low: number; visits: number; answered_percent: number | null; low_rating_at: number }

export interface QrTable {
  table_id: string; table_name: string; floor_name: string; seats: number;
  enabled: boolean; state: QrState; state_note: string | null; range_meters: number | null;
  version: number; rotated_at: string | null; token: string; url: string | null;
  session_id: string | null; session_opened_at: string | null; pending_orders: number;
  /** Phones seen at this table in the last 15 minutes. */
  guests_now?: number;
}
export interface QrTables { site_url: string | null; data: QrTable[] }
export interface PickupQr { enabled: boolean; version: number; token: string; url: string | null }

export interface GuestPayment {
  id: string; provider: "manual_upi" | "razorpay";
  status: "created" | "awaiting_confirmation" | "paid" | "failed" | "expired" | "cancelled";
  amount_paise: number; method: string | null; reference: string | null; needs_refund: boolean;
  expires_at: string | null; paid_at: string | null;
}
export interface StaffPayment extends GuestPayment {
  guest_order_id: string; order_status: string | null; table: string | null; kind: string | null;
  guest: string | null; note: string | null; claimed_at: string | null; created_at: string;
  confirmed_by: string | null; waiting_seconds: number | null;
}
export interface PaymentConnection {
  provider: "razorpay" | null; connected: boolean; key_hint: string | null; mode: "test" | "live" | null;
  key_storage_ready: boolean; webhook_url: string | null; updated_at: string | null;
}

export interface GuestOrderLine {
  line: number; name: string; variant_name: string | null; quantity: number; note: string | null;
  unit_price_paise: number; total_paise: number; nickname: string | null; diet: string | null; removed: boolean;
}
export interface GuestOrderRow {
  id: string; session_id: string;
  status: "awaiting_payment" | "pending" | "accepted" | "rejected" | "cancelled" | "expired";
  auto: boolean; edited: boolean; submitted_at: string; decided_at: string | null; reject_reason: string | null;
  payment: GuestPayment | null; lane: Lane | null; distance_m: number | null; total_paise: number;
  note: string | null; kind: "table" | "pickup";
  table: { id: string; name: string; floor_name: string } | null;
  participant: { id: string; nickname: string | null; phone: string | null };
  lines: GuestOrderLine[]; order_id: string | null; decided_by: string | null; age_seconds: number; expires_at: string | null;
}
export interface GuestRequest {
  id: string; kind: "waiter" | "bill" | "water" | "other"; note: string | null; status: "open" | "seen" | "done";
  created_at: string; handled_by: string | null; session_id: string; table: { id: string; name: string };
  waiting_seconds: number | null; lane: Lane | null; distance_m: number | null;
}
export interface Visit {
  id: string; kind: "table" | "pickup"; status: "active" | "closed";
  table: { id: string; name: string; floor_name: string; seats: number };
  order_no: number | null; order_status: string | null; table_code: string | null; covers: number | null;
  opened_at: string; expires_at: string; last_seen_at: string; pending_orders: number;
  /** What the table ordered and how far the kitchen is (pending = not sent yet). */
  items?: Array<{ name: string; variant_name: string | null; quantity: number; status: "pending" | "sent" | "preparing" | "ready" | "served" | string }>;
  participants: Array<{ id: string; nickname: string | null; phone: string | null; verified: boolean; banned: boolean; last_seen_at: string }>;
}
export interface QrStats {
  days: number; visits: number; orders: number; accepted: number; rejected: number; dropped: number;
  auto_accepted: number; accepted_value_paise: number; avg_accept_seconds: number | null;
  requests: number; avg_response_seconds: number | null;
}

/** The calls of the QR ordering screens, for one outlet. An owner may work in several outlets, so the outlet is always named. */
export const makeQrApi = (outletId: string | null) => ({
  features: () => coreRequest<{ outlet_id: string | null; features: Array<{ key: string; enabled: boolean }> }>("/features", { outletId }),
  settings: () => coreRequest<QrSettings>("/qr/settings", { outletId }),
  saveSettings: (patch: QrSettingsPatch, expected_version: number) =>
    coreRequest<QrSettings>("/qr/settings", { outletId, method: "PATCH", body: { ...patch, expected_version } }),

  tables: () => coreRequest<QrTables>("/qr/tables", { outletId }),
  setTable: (tableId: string, body: { state?: QrState; state_note?: string | null; range_meters?: number | null }) =>
    coreRequest<QrTable>(`/qr/tables/${tableId}`, { outletId, method: "PATCH", body }),
  renewTable: (tableId: string) => coreRequest<QrTable>(`/qr/tables/${tableId}/renew`, { outletId, method: "POST" }),
  renewAll: () => coreRequest<QrTables>("/qr/renew-all", { outletId, method: "POST" }),
  pickup: () => coreRequest<PickupQr>("/qr/pickup", { outletId }),
  renewPickup: () => coreRequest<PickupQr>("/qr/pickup/renew", { outletId, method: "POST" }),
  stats: (days: number) => coreRequest<QrStats>("/qr/stats", { outletId, query: { days } }),

  orders: (status: "pending" | "awaiting_payment" | "all" = "pending") =>
    coreRequest<{ data: GuestOrderRow[] }>("/qr/orders", { outletId, query: { status, limit: 100 } }),
  accept: (id: string, body: { confirm_price_change?: boolean } = {}) =>
    coreRequest<unknown>(`/qr/orders/${id}/accept`, { outletId, method: "POST", body: { send: true, ...body } }),
  reject: (id: string, reason: string) => coreRequest<unknown>(`/qr/orders/${id}/reject`, { outletId, method: "POST", body: { reason } }),

  requests: () => coreRequest<{ data: GuestRequest[] }>("/qr/requests", { outletId, query: { status: "active", limit: 100 } }),
  requestSeen: (id: string) => coreRequest<unknown>(`/qr/requests/${id}/seen`, { outletId, method: "POST" }),
  requestDone: (id: string) => coreRequest<unknown>(`/qr/requests/${id}/done`, { outletId, method: "POST" }),

  look: () => coreRequest<LookSaved>("/qr/look", { outletId }),
  lookCoupons: () => coreRequest<{ data: Array<{ code: string; name: string; kind: "percent" | "amount"; value: number; min_bill_paise: number; ends_at: string | null }> }>("/qr/look/coupons", { outletId }),
  putBannerImage: (id: string, file: Blob) => coreUpload<{ banner_id: string; image_rev: string | null }>(`/qr/look/banners/${id}/image`, file, { name: "banner", outletId, method: "PUT" }),
  deleteBannerImage: (id: string) => coreRequest<{ banner_id: string; image_rev: string | null }>(`/qr/look/banners/${id}/image`, { outletId, method: "DELETE" }),
  bannerImage: async (id: string) => (await coreBlob(`/qr/look/banners/${id}/image`, { outletId })).blob,
  /** The logo printed on the bill (Bill and receipt page), as a picture. 404 when the owner has not set one. */
  brandLogo: async () => (await coreBlob("/qr/look/logo", { outletId })).blob,
  saveLook: (patch: LookPatch, expected_version: number) => coreRequest<LookSaved>("/qr/look", { outletId, method: "PATCH", body: { ...patch, expected_version } }),
  feedback: (status: "new" | "seen" | "all", max_rating?: number) =>
    coreRequest<{ data: FeedbackRow[]; next_before: string | null }>("/qr/feedback", { outletId, query: { status, limit: 50, ...(max_rating ? { max_rating } : {}) } }),
  feedbackSummary: (days: number) => coreRequest<FeedbackSummary>("/qr/feedback/summary", { outletId, query: { days } }),
  feedbackSeen: (id: string, note?: string) => coreRequest<FeedbackRow>(`/qr/feedback/${id}/seen`, { outletId, method: "POST", body: note ? { note } : {} }),

  visits: () => coreRequest<{ data: Visit[] }>("/qr/sessions", { outletId }),
  openVisit: (tableId: string) => coreRequest<Visit>(`/qr/tables/${tableId}/session`, { outletId, method: "POST", body: {} }),
  closeVisit: (id: string, reason?: string) => coreRequest<Visit>(`/qr/sessions/${id}/close`, { outletId, method: "POST", body: reason ? { reason } : {} }),
  newCode: (id: string) => coreRequest<Visit>(`/qr/sessions/${id}/new-code`, { outletId, method: "POST" }),
  blockPhone: (id: string, participantId: string) => coreRequest<Visit>(`/qr/sessions/${id}/participants/${participantId}/block`, { outletId, method: "POST" }),
  unblockPhone: (id: string, participantId: string) => coreRequest<Visit>(`/qr/sessions/${id}/participants/${participantId}/unblock`, { outletId, method: "POST" }),

  payments: (status: "waiting" | "all" = "waiting") => coreRequest<{ data: StaffPayment[] }>("/qr/payments", { outletId, query: { status, limit: 100 } }),
  confirmPayment: (id: string, reference?: string) =>
    coreRequest<StaffPayment>(`/qr/payments/${id}/confirm`, { outletId, method: "POST", body: reference ? { reference } : {} }),
  rejectPayment: (id: string, reason: string) => coreRequest<StaffPayment>(`/qr/payments/${id}/reject`, { outletId, method: "POST", body: { reason } }),
  refunded: (id: string, note?: string) => coreRequest<StaffPayment>(`/qr/payments/${id}/refunded`, { outletId, method: "POST", body: note ? { note } : {} }),
  connection: () => coreRequest<PaymentConnection>("/qr/payments/connection", { outletId }),
  connect: (body: { key_id: string; key_secret: string; webhook_secret: string }) =>
    coreRequest<PaymentConnection>("/qr/payments/connection", { outletId, method: "PUT", body: { provider: "razorpay", ...body } }),
  disconnect: () => coreRequest<PaymentConnection>("/qr/payments/connection", { outletId, method: "DELETE" }),
});
export type QrApi = ReturnType<typeof makeQrApi>;
