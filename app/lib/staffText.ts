import { distinctRoleNames } from "./api/types.ts";
import type { IdentityUser, UserRoleSummary } from "./api/types.ts";

/** "Manager", or "Manager +1" when a person holds more than one role. The full list is for the tooltip. */
export function roleLabel(u: Pick<IdentityUser, "roles">): { short: string; full: string } {
  const names = distinctRoleNames(u.roles);
  if (names.length === 0) return { short: "No role", full: "No role" };
  return { short: names.length === 1 ? names[0] : `${names[0]} +${names.length - 1}`, full: names.join(", ") };
}

/** Where somebody works: "All outlets", or the outlets and properties their roles cover ("Lobby Cafe, Rooftop +1"). */
export function placeLabel(u: Pick<IdentityUser, "roles">): { short: string; full: string } {
  const roles = (u.roles ?? []).filter((r): r is UserRoleSummary => typeof r !== "string");
  if (roles.length === 0) return { short: "No place yet", full: "No place yet" };
  if (roles.some((r) => r.scope_type === "tenant")) return { short: "All outlets", full: "All outlets" };
  const names = Array.from(new Set(roles.map((r) => r.scope_name).filter((n): n is string => Boolean(n))));
  if (names.length === 0) return { short: "No place yet", full: "No place yet" };
  const short = names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
  return { short, full: names.join(", ") };
}

/** How somebody signs in, in words: "Email", "Counter PIN", "Email and PIN" or "Not set up". */
export function signInLabel(u: Pick<IdentityUser, "email" | "has_pin">): string {
  if (u.email && u.has_pin) return "Email and PIN";
  if (u.email) return "Email";
  if (u.has_pin) return "Counter PIN";
  return "Not set up";
}

/** The ways somebody can sign in, for the little icon pills: an email with a password, a counter PIN, or both. */
export function signInMethods(u: Pick<IdentityUser, "email" | "has_pin">): ("email" | "pin")[] {
  const out: ("email" | "pin")[] = [];
  if (u.email) out.push("email");
  if (u.has_pin) out.push("pin");
  return out;
}

/** What to look at for somebody who can sign in today. Mirrors the server's "needs attention" rule, so the card and the row agree. */
export function riskOf(u: Pick<IdentityUser, "status" | "email" | "has_pin" | "mfa_enabled">): { label: string; hint: string } | null {
  if (u.status !== "active" && u.status !== "locked") return null;
  if (u.email && !u.mfa_enabled) return { label: "No two-step", hint: "Two-step sign-in is off. Ask them to switch it on in My profile." };
  if (!u.email && !u.has_pin) return { label: "No PIN set", hint: "They have no counter PIN yet, so they cannot sign in. Use Reset counter PIN." };
  return null;
}

/** "Online now" only when the server says so; otherwise how long ago, or "Never signed in". */
export function lastSeenLabel(u: Pick<IdentityUser, "signed_in_now" | "last_login_at">, ago: (v?: string | null) => string): string {
  if (u.signed_in_now) return "Signed in now";
  return u.last_login_at ? ago(u.last_login_at) : "Never signed in";
}
