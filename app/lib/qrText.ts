import type { Lane, PayPolicy, PayProvider, QrSettings, QrSettingsPatch, QrState, StaffPayment } from "./api/qrApi";
import type { ChipTone } from "../components/ui/StatusChip";

/** Plain words for the QR ordering screens. Nothing here talks to the server. */

export const LANE_LOOK: Record<Lane, { label: string; tone: ChipTone }> = {
  near: { label: "At the table", tone: "success" },
  far: { label: "Not at the restaurant", tone: "danger" },
  unknown: { label: "Place not shared", tone: "warning" },
  not_checked: { label: "Place not checked", tone: "neutral" },
  pickup: { label: "Pickup", tone: "info" },
};

export function laneText(lane: Lane | null, distanceM: number | null): { label: string; tone: ChipTone; detail: string | null } {
  if (!lane) return { label: "Place not known", tone: "neutral", detail: null };
  const look = LANE_LOOK[lane];
  const detail = distanceM === null || (lane !== "near" && lane !== "far") ? null : distanceM < 5 ? "right here" : `about ${distanceText(distanceM)} away`;
  return { ...look, detail };
}

export function distanceText(m: number): string {
  if (m < 5) return "under 5 m";
  if (m < 1000) return `${Math.round(m / 5) * 5} m`;
  return `${(m / 1000).toFixed(1)} km`;
}

export const STATE_LOOK: Record<QrState, { label: string; tone: ChipTone; help: string }> = {
  on: { label: "Taking orders", tone: "success", help: "Guests can order from this table." },
  paused: { label: "Paused", tone: "warning", help: "No orders for now. Guests can still call a captain." },
  off: { label: "Switched off", tone: "neutral", help: "The QR shows a closed message. Nothing can be sent." },
  discontinued: { label: "Retired", tone: "danger", help: "This printed QR is dead for good. Make a new QR to use the table again." },
};

export const PROVIDER_LABEL: Record<PayProvider, string> = { none: "No online payment", manual_upi: "Our own UPI id", razorpay: "Razorpay" };
export const POLICY_LABEL: Record<PayPolicy, string> = {
  off: "Guests do not pay in the app",
  optional: "Guests may pay when they order",
  required_pickup: "Pickup orders must be paid first",
  required_all: "Every order must be paid first",
};

/** Waiting time, like "3 min" or "1 h 5 min". */
export function waitText(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds < 0) return "";
  if (seconds < 60) return "just now";
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}

export function paymentLook(p: Pick<StaffPayment, "status" | "needs_refund" | "provider">): { label: string; tone: ChipTone } {
  if (p.needs_refund) return { label: "Money to give back", tone: "danger" };
  switch (p.status) {
    case "awaiting_confirmation": return { label: p.provider === "manual_upi" ? "Check your bank app" : "Waiting", tone: "warning" };
    case "paid": return { label: "Paid", tone: "success" };
    case "created": return { label: "Guest is paying", tone: "info" };
    case "failed": return { label: "Failed", tone: "danger" };
    case "expired": return { label: "Timed out", tone: "neutral" };
    default: return { label: "Cancelled", tone: "neutral" };
  }
}

export interface Coordinates { lat: number; lng: number }

/** Reads "30.0869, 78.2676" or two separate boxes. Returns null when it is not a real place on earth. */
export function parseCoordinates(latText: string, lngText: string): Coordinates | null {
  const clean = (s: string) => s.trim().replace(/,$/, "");
  const lat = Number(clean(latText));
  const lng = Number(clean(lngText));
  if (!clean(latText) || !clean(lngText) || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}

/** A pasted Google Maps pair such as "30.0869, 78.2676" goes into the two boxes. */
export function splitPastedPair(text: string): [string, string] | null {
  const m = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
  return m ? [m[1], m[2]] : null;
}

const UPI_ID = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z][a-zA-Z0-9.-]{1,30}$/;
export const isUpiId = (s: string) => UPI_ID.test(s.trim());

/** What would stop the outlet from saving these rules. Empty means fine. Mirrors the server so the guest never sees a rejected save. */
export function settingsProblems(s: QrSettings): Record<string, string> {
  const p: Record<string, string> = {};
  if (s.location_check) {
    if (s.outlet_lat === null || s.outlet_lng === null) p.location = "Set where the restaurant is, or switch the place check off.";
    if (!Number.isInteger(s.range_meters) || s.range_meters < 10 || s.range_meters > 1000) p.range = "Use a distance from 10 to 1000 metres.";
  }
  if (s.pay_provider === "manual_upi" && !(s.pay_upi_id && isUpiId(s.pay_upi_id))) p.upi = "Type your UPI id, like cafe@okbank.";
  if (s.pay_provider === "none" && s.pay_policy !== "off") p.policy = "Choose how guests pay first, or set payment to off.";
  if (s.last_order_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.last_order_time)) p.last = "Use a time like 22:30.";
  return p;
}

/** Only what changed, so a second person's save is not overwritten by stale values. */
export function settingsDiff(before: QrSettings, after: QrSettings): QrSettingsPatch {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(after) as Array<keyof QrSettings>) {
    if (key === "version" || key === "updated_at" || key === "pickup_qr_version") continue;
    if (after[key] !== before[key]) out[key] = after[key];
  }
  return out as QrSettingsPatch;
}

export function qrErrorText(code: string | undefined, fallback: string): string {
  switch (code) {
    case "SETTINGS_VERSION_CONFLICT": return "Someone else changed these rules a moment ago. The latest ones are loaded now, please check and save again.";
    case "QR_DISCONTINUED_FINAL": return "This QR was retired. Make a new QR to bring the table back.";
    case "PAYMENT_KEY_INVALID": return "Razorpay did not accept these keys. Check the Key Id and Secret.";
    case "PAYMENT_KEY_MISSING": return "Connect Razorpay first, then choose it.";
    case "PAYMENT_NOT_CONNECTED": return "Connect Razorpay first, then choose it.";
    case "LOCATION_NOT_SET": return "Set where the restaurant is first.";
    case "PAYMENTS_IN_PROGRESS": return "Guests are paying right now. Try again in a few minutes.";
    default: return fallback;
  }
}
