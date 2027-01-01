import { formatDateTime, ipLabel } from "./format";

/**
 * Turns the raw audit record the server keeps ("user.password_temporary_set", an id, an IP)
 * into a sentence a restaurant owner can read ("Olivia set a temporary password for Vivek").
 * Every screen that shows activity (Dashboard, Staff profile, Security and audit) uses this,
 * so the wording is the same everywhere and nobody sees a raw key.
 */
export interface AuditLike {
  data?: Record<string, unknown> | null;
  action: string;
  category?: string;
  actor_name?: string | null;
  target_name?: string | null;
  target_type?: string | null;
  ip?: string | null;
  ip_address?: string | null;
  created_at?: string;
}

export type AuditTone = "success" | "info" | "warning" | "danger" | "neutral";

interface Rule {
  /** `a` = who did it, `t` = who or what it was done to. */
  say: (a: string, t: string) => string;
  /** Short heading for lists and tables. */
  label: string;
  tone?: AuditTone;
}

const RULES: Record<string, Rule> = {
  // Staff accounts
  "user.created": { label: "Account created", say: (a, t) => `${a} created the account for ${t}`, tone: "success" },
  "user.updated": { label: "Details updated", say: (a, t) => `${a} updated the details of ${t}` },
  "user.profile_updated": { label: "Profile updated", say: (a, t) => `${a} updated the profile of ${t}` },
  "user.enabled": { label: "Account enabled", say: (a, t) => `${a} enabled the account of ${t}`, tone: "success" },
  "user.disabled": { label: "Account disabled", say: (a, t) => `${a} disabled the account of ${t}`, tone: "warning" },
  "user.archived": { label: "Account archived", say: (a, t) => `${a} archived the account of ${t}`, tone: "warning" },
  "user.restored": { label: "Account restored", say: (a, t) => `${a} restored the account of ${t}`, tone: "success" },
  "user.unlocked": { label: "Account unlocked", say: (a, t) => `${a} unlocked the account of ${t}`, tone: "success" },
  "user.exported": { label: "Staff list exported", say: (a) => `${a} exported the staff list` },
  "user.bulk": { label: "Bulk change", say: (a) => `${a} changed several staff accounts at once` },
  "user.transferred": { label: "Moved to another outlet", say: (a, t) => `${a} moved ${t} to another outlet` },
  "user.role_assigned": { label: "Role given", say: (a, t) => `${a} gave a role to ${t}`, tone: "info" },
  "user.role_removed": { label: "Role removed", say: (a, t) => `${a} removed a role from ${t}`, tone: "warning" },
  "user.access_changed": { label: "Access changed", say: (a, t) => `${a} changed the access of ${t}`, tone: "info" },
  "user.access_expiring": { label: "Access ending soon", say: (_a, t) => `Access for ${t} ends soon`, tone: "warning" },
  "user.access_expired": { label: "Access ended", say: (_a, t) => `Access for ${t} has ended`, tone: "warning" },
  "user.password_reset_sent": { label: "Reset link sent", say: (a, t) => `${a} sent a password reset link to ${t}`, tone: "info" },
  "user.password_temporary_set": { label: "Temporary password set", say: (a, t) => `${a} set a temporary password for ${t}`, tone: "info" },
  "user.pin_changed": { label: "PIN changed", say: (a, t) => `${a} changed the PIN of ${t}` },
  "user.pin_reset": { label: "PIN reset", say: (a, t) => `${a} reset the PIN of ${t}`, tone: "info" },
  "user.email_change_requested": { label: "Email change requested", say: (a, t) => `${a} asked to change the email of ${t}`, tone: "info" },
  "user.email_change_cancelled": { label: "Email change cancelled", say: (a, t) => `${a} cancelled the email change for ${t}` },
  "user.email_changed": { label: "Email changed", say: (a, t) => `${a} changed the email of ${t}` },
  "user.phone_verified": { label: "Phone verified", say: (_a, t) => `The phone number of ${t} was verified`, tone: "success" },
  "user.phone_removed": { label: "Phone removed", say: (a, t) => `${a} removed the phone number of ${t}` },

  // Invitations
  "invite.created": { label: "Invitation sent", say: (a, t) => `${a} invited ${t}`, tone: "info" },
  "invite.resent": { label: "Invitation re-sent", say: (a, t) => `${a} sent the invitation to ${t} again`, tone: "info" },
  "invite.cancelled": { label: "Invitation cancelled", say: (a, t) => `${a} cancelled the invitation for ${t}`, tone: "warning" },
  "invite.accepted": { label: "Invitation accepted", say: (_a, t) => `${t} accepted the invitation and joined`, tone: "success" },

  // Signing in
  "auth.login": { label: "Signed in", say: (a) => `${a} signed in`, tone: "success" },
  "auth.pin_login": { label: "Signed in with PIN", say: (a) => `${a} signed in at a counter with a PIN`, tone: "success" },
  "auth.login_throttled": { label: "Sign-in paused", say: (a) => `Sign-in for ${a} was paused because of too many tries`, tone: "warning" },
  "auth.account_locked": { label: "Account locked", say: (a) => `The account of ${a} was locked after too many wrong passwords`, tone: "warning" },
  "auth.pin_failed_repeatedly": { label: "Wrong PIN", say: (a) => `Wrong PIN entered several times for ${a}`, tone: "warning" },
  "auth.pin_collision": { label: "PIN already used", say: (a) => `${a} tried a PIN that a colleague already uses`, tone: "warning" },
  "auth.pin_terminal_blocked": { label: "Counter blocked", say: () => "A counter was blocked after many wrong PINs", tone: "danger" },
  "auth.password_changed": { label: "Password changed", say: (a) => `${a} changed their password`, tone: "info" },
  "auth.password_reset_requested": { label: "Password reset requested", say: (a) => `${a} asked to reset their password`, tone: "info" },
  "auth.password_reset_completed": { label: "Password reset", say: (a) => `${a} reset their password`, tone: "success" },
  "auth.otp_requested": { label: "Code requested", say: (a) => `${a} asked for a one-time code` },

  // Two-step verification
  "auth.mfa_setup_started": { label: "Two-step setup started", say: (a) => `${a} started setting up two-step verification`, tone: "info" },
  "auth.mfa_enabled": { label: "Two-step turned on", say: (a) => `${a} turned on two-step verification`, tone: "success" },
  "auth.mfa_disabled": { label: "Two-step turned off", say: (a) => `${a} turned off two-step verification`, tone: "warning" },
  "auth.mfa_reset": { label: "Two-step reset", say: (a, t) => `${a} reset two-step verification for ${t}`, tone: "warning" },
  "auth.mfa_code_failed": { label: "Wrong two-step code", say: (a) => `A wrong two-step code was entered for ${a}`, tone: "warning" },
  "auth.mfa_locked": { label: "Two-step locked", say: (a) => `Two-step verification for ${a} was locked after wrong codes`, tone: "warning" },
  "auth.mfa_recovery_used": { label: "Recovery code used", say: (a) => `${a} signed in with a recovery code`, tone: "warning" },
  "auth.mfa_recovery_codes_regenerated": { label: "New recovery codes", say: (a) => `${a} created new recovery codes`, tone: "info" },
  "auth.mfa_step_up": { label: "Code confirmed", say: (a) => `${a} confirmed a sensitive action with a two-step code` },
  "mfa_policy.chosen_changed": { label: "Two-step rules changed", say: (a) => `${a} changed who must use two-step verification`, tone: "info" },

  // Sessions and devices
  "session.revoked": { label: "Signed out", say: (a, t) => (t === "a session" ? `${a} was signed out of a device` : `${a} signed out a session of ${t}`), tone: "warning" },
  "session.limit_blocked": { label: "Sign-in blocked", say: (a) => `Sign-in for ${a} was blocked: too many devices at once`, tone: "warning" },
  "session.policy.updated": { label: "Session rules changed", say: (a) => `${a} changed the session rules`, tone: "info" },
  "session.policy.cleared": { label: "Session rules reset", say: (a) => `${a} reset the session rules`, tone: "info" },
  "session.settings.updated": { label: "Session settings changed", say: (a) => `${a} changed session settings`, tone: "info" },
  "device.pairing_code_created": { label: "Pairing code created", say: (a) => `${a} created a code to connect a counter`, tone: "info" },
  "device.pairing_cancelled": { label: "Pairing cancelled", say: (a) => `${a} cancelled a counter pairing` },
  "device.paired": { label: "Counter connected", say: (_a, t) => `Counter ${t} was connected`, tone: "success" },
  "device.updated": { label: "Counter updated", say: (a, t) => `${a} updated counter ${t}` },
  "device.suspended": { label: "Counter paused", say: (a, t) => `${a} paused counter ${t}`, tone: "warning" },
  "device.resumed": { label: "Counter resumed", say: (a, t) => `${a} resumed counter ${t}`, tone: "success" },
  "device.revoked": { label: "Counter removed", say: (a, t) => `${a} removed counter ${t}`, tone: "warning" },
  "device.wipe_confirmed": { label: "Counter wiped", say: (_a, t) => `Counter ${t} confirmed it cleared its data`, tone: "info" },
  "device.auth_failed": { label: "Counter check failed", say: (_a, t) => `Counter ${t} could not prove who it is`, tone: "danger" },
  "device_policy.chosen_changed": { label: "Counter rules changed", say: (a) => `${a} changed the counter sign-in rules`, tone: "info" },

  // Business setup
  "role.customized": { label: "Own version of a role", say: (a, t) => `${a} made the business's own version of the role ${t}`, tone: "info" },
  "role.reset_to_standard": { label: "Role back to standard", say: (a, t) => `${a} put the role ${t} back to the standard one`, tone: "info" },
  "user.permissions_set": { label: "Personal access changed", say: (a, t) => `${a} changed what ${t} can do, for them only`, tone: "info" },
  "user.permissions_reset": { label: "Back to their roles", say: (a, t) => `${a} put ${t} back to exactly what their roles give`, tone: "info" },
  "outlet.updated": { label: "Outlet changed", say: (a, t) => `${a} changed the outlet ${t}`, tone: "info" },
  "outlet.deactivated": { label: "Outlet switched off", say: (a, t) => `${a} switched off the outlet ${t}`, tone: "warning" },
  "outlet.reactivated": { label: "Outlet switched on", say: (a, t) => `${a} switched the outlet ${t} on again`, tone: "success" },
  "property.updated": { label: "Property changed", say: (a, t) => `${a} changed the property ${t}`, tone: "info" },
  "property.deactivated": { label: "Property switched off", say: (a, t) => `${a} switched off the property ${t}`, tone: "warning" },
  "property.reactivated": { label: "Property switched on", say: (a, t) => `${a} switched the property ${t} on again`, tone: "success" },
  "role.created": { label: "Role created", say: (a, t) => `${a} created the role ${t}`, tone: "info" },
  "role.updated": { label: "Role updated", say: (a, t) => `${a} updated the role ${t}`, tone: "info" },
  "outlet.created": { label: "Outlet added", say: (a, t) => `${a} added the outlet ${t}`, tone: "success" },
  "property.created": { label: "Property added", say: (a, t) => `${a} added the property ${t}`, tone: "success" },
  "tenant.created": { label: "Business created", say: (a, t) => `${a} created the business ${t}`, tone: "success" },
  "platform.tenant_created": { label: "Business created", say: (a, t) => `${a} created the business ${t}`, tone: "success" },
  "order.voided": { label: "Order cancelled", say: (a) => `${a} cancelled an order`, tone: "warning" },

  // Audit log
  "audit.exported": { label: "Audit log exported", say: (a) => `${a} exported the audit log` },
  "audit.archive_downloaded": { label: "Audit archive downloaded", say: (a) => `${a} downloaded an audit archive` },
  "audit.verified": { label: "Audit log checked", say: (a) => `${a} checked that the audit log is untouched`, tone: "success" },
  "audit.segment_sealed": { label: "Old entries archived", say: () => "Old entries were sealed into an archive file", tone: "info" },
  "audit.archive_expired": { label: "Archive file removed", say: () => "An old archive file was removed because its time was up", tone: "info" },
  "audit_policy.chosen_changed": { label: "Log keeping rule changed", say: (a) => `${a} changed how long the audit log is kept`, tone: "info" },
  "audit_policy.hold_changed": { label: "Legal hold changed", say: (a) => `${a} changed the legal hold on the audit log`, tone: "warning" },
  "audit.integrity_failed": { label: "Audit check failed", say: () => "The audit log check found a problem", tone: "danger" },
};

function humanizeKey(key: string): string {
  const text = key.replace(/[._]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export interface AuditDescription {
  /** Extra readable lines, e.g. "Changed: name, phone". */
  details: string[];
  /** Short heading, e.g. "Account disabled". */
  label: string;
  /** Full sentence, e.g. "Olivia Owner disabled the account of Vivek". */
  sentence: string;
  tone: AuditTone;
  /** "20 Dec 2026, 6:38 pm" */
  when: string;
  /** "This computer" or an address; empty when unknown. */
  where: string;
}

export function describeAudit(entry: AuditLike): AuditDescription {
  const rule = RULES[entry.action];
  const actor = entry.actor_name?.trim() || "The system";
  const target = entry.target_name?.trim() || defaultTarget(entry.target_type);
  const label = rule?.label ?? humanizeKey(entry.action);
  const sentence = rule ? rule.say(actor, target) : `${actor}: ${label.toLowerCase()}`;
  return {
    label,
    sentence,
    tone: rule?.tone ?? "neutral",
    when: formatDateTime(entry.created_at),
    where: ipLabel(entry.ip || entry.ip_address),
    details: detailLines(entry),
  };
}

const FIELD_LABEL: Record<string, string> = {
  is_active: "on or off",
  type: "type",
  address: "address",
  gstin: "GST number",
  name: "name",
  phone: "phone number",
  email: "email",
  password: "password",
  password_changed: "password",
};

function list(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** Turns the extra data the backend stores with an entry into short readable lines. Ids are never shown. */
export function detailLines(entry: AuditLike): string[] {
  const d = entry.data;
  if (!d || typeof d !== "object") return [];
  const out: string[] = [];
  const str = (k: string) => (typeof d[k] === "string" && (d[k] as string).trim() ? (d[k] as string).trim() : null);

  if (Array.isArray(d.fields) && d.fields.length) {
    const names = (d.fields as unknown[]).map((f) => FIELD_LABEL[String(f)] ?? String(f).replace(/_/g, " "));
    if (d.password_changed === true && !names.includes("password")) names.push("password");
    out.push(`Changed: ${list(names)}`);
  }
  // { changes: { name: { from, to } } } as written by outlet and property edits
  if (d.changes && typeof d.changes === "object") {
    for (const [field, v] of Object.entries(d.changes as Record<string, { from?: unknown; to?: unknown }>)) {
      const label = FIELD_LABEL[field] ?? field.replace(/_/g, " ");
      const show = (x: unknown) => (x === null || x === undefined || x === "" ? "empty" : typeof x === "boolean" ? (x ? "on" : "off") : String(x));
      out.push(`${label.charAt(0).toUpperCase() + label.slice(1)}: ${show(v?.from)} → ${show(v?.to)}`);
    }
  }
  // personal access (user.permissions_set): what was added and taken away
  const countOf = (k: string) => (Array.isArray(d[k]) ? (d[k] as unknown[]).length : 0);
  if (entry.action === "user.permissions_set") {
    if (countOf("added")) out.push(`${countOf("added")} added`);
    if (countOf("removed")) out.push(`${countOf("removed")} taken away`);
    if (countOf("limits")) out.push(`${countOf("limits")} limit${countOf("limits") === 1 ? "" : "s"} changed`);
  }
  if (entry.action === "user.permissions_reset" && typeof d.exceptions_removed === "number")
    out.push(`${d.exceptions_removed} personal change${d.exceptions_removed === 1 ? "" : "s"} removed`);
  if (str("reason")) out.push(`Reason: ${str("reason")}`);
  const role = str("role_name") || str("role_key") || str("role");
  if (role) out.push(`Role: ${role.replace(/_/g, " ")}`);
  if (str("scope_type") && str("scope_type") !== "platform")
    out.push(`Applies to: ${str("scope_type") === "tenant" ? "whole business" : str("scope_type")}`);
  if (str("from_outlet") && str("to_outlet")) out.push(`Moved from ${str("from_outlet")} to ${str("to_outlet")}`);
  if (str("email") && /^invite\./.test(entry.action)) out.push(`Email: ${str("email")}`);
  if (str("phone")) out.push(`Phone: ${str("phone")}`);
  if (typeof d.sessions_ended === "number" && d.sessions_ended > 0)
    out.push(`${d.sessions_ended} active sign-in${d.sessions_ended === 1 ? "" : "s"} ended`);
  if (d.generated === true) out.push("A new PIN was created for them");
  if (d.by_platform === true) out.push("Done by the Funova team");
  return out;
}

function defaultTarget(type?: string | null): string {
  switch (type) {
    case "user":
      return "a staff member";
    case "device":
      return "a counter";
    case "session":
      return "a session";
    case "role":
      return "a role";
    case "outlet":
      return "an outlet";
    case "invite":
      return "a new person";
    default:
      return "this item";
  }
}
