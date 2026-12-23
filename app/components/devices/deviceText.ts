import type { DeviceKindKey, PosDevice } from "../../lib/api/types";

export const KINDS: { key: DeviceKindKey; label: string; description: string; short: string }[] = [
  { key: "pos", label: "POS counter", short: "Counter", description: "Billing and orders at the counter. Staff sign in with their PIN." },
  { key: "waiter", label: "Captain / waiter handheld", short: "Captain", description: "Takes orders at the table on a phone or tablet. Staff sign in with their PIN." },
  { key: "kds", label: "Kitchen display", short: "Kitchen", description: "Shows tickets in the kitchen. Runs as a station (grill, bar...), no personal sign-in." },
  { key: "manager", label: "Manager tablet", short: "Manager", description: "For managers: password, or a PIN for a quick unlock." },
  { key: "kiosk", label: "Self-order kiosk", short: "Kiosk", description: "Customer-facing. Nobody signs in; orders belong to the device." },
  { key: "hub", label: "Local hub", short: "Hub", description: "One device in the restaurant that passes orders between devices when the internet is down." },
];
export const kindLabel = (k?: string | null) => KINDS.find((x) => x.key === k)?.label ?? "Device";
export const kindShort = (k?: string | null) => KINDS.find((x) => x.key === k)?.short ?? "Device";

export type DeviceState = { label: string; tone: "success" | "warning" | "danger" | "neutral" | "info" };
export function deviceState(d: Pick<PosDevice, "status" | "online" | "wipe_requested">): DeviceState {
  if (d.status === "revoked") return { label: "Removed", tone: "neutral" };
  if (d.status === "suspended") return { label: "Paused", tone: "warning" };
  if (d.wipe_requested) return { label: "Waiting to reset", tone: "info" };
  return d.online ? { label: "Online", tone: "success" } : { label: "Offline", tone: "neutral" };
}

/** "K7QM4TXD" -> "K7QM-4TXD" */
export const prettyCode = (c: string) => c.replace(/[^A-Za-z0-9]/g, "").toUpperCase().replace(/(.{4})(?=.)/g, "$1-");

/** Reads a pairing code out of what a QR holds: a link like funova://pair?code=..., or the plain code. */
export function codeFromScan(text: string): string | null {
  const t = text.trim();
  let candidate = t;
  try {
    const u = new URL(t);
    candidate = u.searchParams.get("code") ?? u.pathname.split("/").filter(Boolean).pop() ?? "";
  } catch { /* not a link */ }
  const plain = candidate.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return /^[A-HJKMNP-Z2-9]{8}$/.test(plain) ? plain : null;
}
