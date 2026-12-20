"use client";

import { FaCheckCircle, FaExclamationTriangle } from "react-icons/fa";
import { SCOPE_LABEL } from "../lib/scopeText";
import type { OffboardingPreview } from "../lib/api/types";

interface RoleEnded {
  role_name?: string;
  role_key?: string;
  scope_type?: string;
  scope_name?: string | null;
}
interface WillHappen {
  sessions_signed_out?: number;
  terminals_signed_in?: number;
  roles_ended?: RoleEnded[];
  pin_removed?: boolean;
  two_step_verification_removed?: boolean;
  phone_unconfirmed?: boolean;
  pending_email_change_cancelled?: string | null;
  email_freed?: string | null;
}

/** Shows what archiving a person would do, as a short checklist instead of raw data. */
export default function OffboardingSummary({ preview }: { preview: OffboardingPreview }) {
  const p = preview as unknown as { can_archive?: boolean; blockers?: { message: string }[]; will_happen?: WillHappen };
  const w = p.will_happen ?? {};
  const lines: string[] = [];
  const roles = w.roles_ended ?? [];
  if (roles.length)
    lines.push(
      `${roles.length} role${roles.length === 1 ? "" : "s"} end: ${roles
        .map((r) => {
          const name = r.role_name || (r.role_key ?? "role").replace(/_/g, " ");
          const where = r.scope_type === "tenant" ? "whole business" : r.scope_name || SCOPE_LABEL[r.scope_type ?? ""] || "";
          return where ? `${name} (${where})` : name;
        })
        .join(", ")}`
    );
  if (w.sessions_signed_out) lines.push(`${w.sessions_signed_out} signed-in device${w.sessions_signed_out === 1 ? " is" : "s are"} signed out`);
  if (w.terminals_signed_in) lines.push(`Signed out of ${w.terminals_signed_in} counter${w.terminals_signed_in === 1 ? "" : "s"}`);
  if (w.pin_removed) lines.push("Counter PIN is removed");
  if (w.two_step_verification_removed) lines.push("Two-step sign-in is removed");
  if (w.pending_email_change_cancelled) lines.push(`Pending email change to ${w.pending_email_change_cancelled} is cancelled`);
  if (w.email_freed) lines.push(`${w.email_freed} becomes free to use for someone else`);
  if (lines.length === 0) lines.push("Nothing else is affected.");

  return (
    <div className="pos-surface-muted p-3 d-flex flex-column gap-2" style={{ fontSize: "0.84rem" }}>
      <div className="fw-semibold">If you archive this person</div>
      <ul className="list-unstyled mb-0 d-flex flex-column gap-1">
        {lines.map((l) => (
          <li key={l} className="d-flex gap-2 align-items-start">
            <FaCheckCircle size={13} style={{ marginTop: 3, color: "var(--accent)" }} aria-hidden="true" />
            <span>{l}</span>
          </li>
        ))}
      </ul>
      {p.blockers && p.blockers.length > 0 && (
        <div className="d-flex flex-column gap-1 mt-1" style={{ color: "#b42318" }}>
          <div className="fw-semibold">They cannot be archived yet</div>
          {p.blockers.map((b) => (
            <div key={b.message} className="d-flex gap-2 align-items-start">
              <FaExclamationTriangle size={12} style={{ marginTop: 3 }} aria-hidden="true" />
              <span>{b.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
