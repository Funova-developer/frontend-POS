"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import UsersView from "./UsersView";
import InvitesView from "./InvitesView";
import { useAuth } from "../context/AuthContext";
import { usersApi } from "../lib/api/usersApi";

export type StaffTab = "staff" | "invitations";

/** One "Staff" screen: the people, and the email invitations that bring new back-office people in. */
export default function StaffHub({ searchQuery }: { searchQuery: string }) {
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const tab: StaffTab = pathname.startsWith("/staff/invitations") ? "invitations" : "staff";
  const setTab = (next: StaffTab) => router.push(next === "invitations" ? "/staff/invitations" : "/staff");
  const [pending, setPending] = useState<number | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    let alive = true;
    usersApi
      .listInvites({ limit: 100, status: "pending" })
      .then((res) => {
        if (!alive) return;
        const list = Array.isArray(res) ? res : res.data || res.items || [];
        setPending(list.length);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [isAuthenticated, tab]);

  const tabs: { id: StaffTab; label: string; count?: number | null }[] = [
    { id: "staff", label: "Staff" },
    { id: "invitations", label: "Invitations", count: pending },
  ];

  return (
    <div className="d-flex flex-column gap-3">
      <header>
        <h1 className="h4 fw-bold mb-1" style={{ color: "var(--text-primary)" }}>
          Staff
        </h1>
        <p className="mb-0" style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>
          {tab === "staff"
            ? "Everyone who works with you: what they can do, where they work and how they sign in."
            : "Invite managers, accountants and other back-office staff by email. They choose their own password."}
        </p>
      </header>

      <div role="tablist" aria-label="Staff sections" className="fv-tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`staff-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`staff-panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className="fv-tab"
          >
            {t.label}
            {t.count ? <span className="fv-count">{t.count}</span> : null}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`staff-panel-${tab}`} aria-labelledby={`staff-tab-${tab}`}>
        {tab === "staff" ? (
          <UsersView searchQuery={searchQuery} />
        ) : (
          <div className="d-flex flex-column gap-3">
            <div className="pos-surface-muted p-3" style={{ fontSize: "0.86rem", lineHeight: 1.55 }}>
              <div className="fw-semibold mb-1">When to use an invitation</div>
              Use it for people who sign in on the website with an email. We send a secure link that works for 7 days,
              and they choose their own password, so you never create or share one. Cashiers and captains do not need an
              invitation: add them under the Staff tab and give them a counter PIN.
            </div>
            <InvitesView />
          </div>
        )}
      </div>
    </div>
  );
}
