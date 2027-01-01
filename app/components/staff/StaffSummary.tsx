"use client";

import Link from "next/link";
import { FaEnvelopeOpenText, FaExclamationTriangle, FaUserCheck, FaUsers } from "react-icons/fa";
import type { ReactNode } from "react";
import type { UserSummary } from "../../lib/api/types";

export type SummaryPick = "all" | "active" | "attention";

/**
 * Four cards above the staff list. The first three filter the list (the numbers count the same people the list shows you),
 * the fourth opens the Invitations tab. While the numbers load the cards still show, so the page does not jump.
 */
export default function StaffSummary({
  summary,
  pendingInvites,
  picked,
  onPick,
  canInvite,
}: {
  summary: UserSummary | null;
  pendingInvites: number | null;
  picked: SummaryPick | null;
  onPick: (p: SummaryPick) => void;
  canInvite: boolean;
}) {
  const num = (n: number | null | undefined) => (n == null ? <span className="sf-stat-skel" aria-label="Loading" /> : n);
  const card = (
    key: SummaryPick,
    icon: ReactNode,
    label: string,
    value: number | null | undefined,
    opts: { warn?: boolean; title: string }
  ) => (
    <button
      key={key}
      type="button"
      className={`sf-stat is-${key} ${opts.warn ? "is-warn" : ""} ${opts.warn && value ? "has-items" : ""} ${picked === key ? "is-on" : ""}`}
      aria-pressed={picked === key}
      title={opts.title}
      onClick={() => onPick(key)}
    >
      <span className="sf-stat-icon" aria-hidden="true">{icon}</span>
      <span>
        <span className="sf-stat-num d-block">{num(value)}</span>
        <span className="sf-stat-label d-block">{label}</span>
      </span>
    </button>
  );

  return (
    <div className="sf-stats" role="group" aria-label="Staff at a glance">
      {card("all", <FaUsers />, "All staff", summary?.total, { title: "Show everyone" })}
      {card("active", <FaUserCheck />, "Active", summary?.active, { title: "Show people who can sign in" })}
      {card("attention", <FaExclamationTriangle />, "Need a look", summary?.attention, {
        warn: true,
        title: "Locked people, and active people with no two-step sign-in or no PIN",
      })}
      {canInvite ? (
        <Link href="/staff/invitations" className="sf-stat is-mail" title="Open the Invitations tab">
          <span className="sf-stat-icon" aria-hidden="true"><FaEnvelopeOpenText /></span>
          <span>
            <span className="sf-stat-num d-block">{num(pendingInvites)}</span>
            <span className="sf-stat-label d-block">Waiting to join</span>
          </span>
        </Link>
      ) : null}
    </div>
  );
}
