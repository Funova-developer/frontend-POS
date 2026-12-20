"use client";

import { useState } from "react";
import UsersView from "./UsersView";
import InvitesView from "./InvitesView";

export type StaffTab = "staff" | "invitations";

/** One "Staff" screen with two tabs: the people list and the email invitations. */
export default function StaffHub({
  searchQuery,
  initialTab = "staff",
}: {
  searchQuery: string;
  initialTab?: StaffTab;
}) {
  const [tab, setTab] = useState<StaffTab>(initialTab);

  const tabs: { id: StaffTab; label: string }[] = [
    { id: "staff", label: "Staff" },
    { id: "invitations", label: "Invitations" },
  ];

  return (
    <div className="d-flex flex-column gap-3">
      <div role="tablist" aria-label="Staff sections" className="df-seg-group align-self-start">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`staff-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`staff-panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`df-seg-btn ${tab === t.id ? "active" : ""}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`staff-panel-${tab}`} aria-labelledby={`staff-tab-${tab}`}>
        {tab === "staff" ? (
          <UsersView searchQuery={searchQuery} />
        ) : (
          <div className="d-flex flex-column gap-3">
            <div className="pos-surface-muted p-3" style={{ fontSize: "0.86rem", lineHeight: 1.55 }}>
              <div className="fw-semibold mb-1">What are invitations for?</div>
              Use an invitation for managers, accountants and other back-office staff who sign in with an email. We
              email them a secure link that works for 7 days. They choose their own password, so you never have to
              create or share one. Cashiers and captains do not need an invitation: add them under the Staff tab and
              give them a PIN.
            </div>
            <InvitesView />
          </div>
        )}
      </div>
    </div>
  );
}
