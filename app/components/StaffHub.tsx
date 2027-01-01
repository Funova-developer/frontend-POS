"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import UsersView from "./UsersView";
import InvitesView from "./InvitesView";
import { useAuth } from "../context/AuthContext";
import { usersApi } from "../lib/api/usersApi";
import Button from "./ui/Button";
import { FaPaperPlane, FaUserPlus } from "react-icons/fa";
import "../staff.css";

export type StaffTab = "staff" | "invitations";

/** One "Staff" screen: the people, and the email invitations that bring new back-office people in. */
export default function StaffHub({ searchQuery }: { searchQuery: string }) {
  const { isAuthenticated, hasPerm } = useAuth();
  // Each click on a header button counts up; the screen below opens its form once per number.
  const [addSignal, setAddSignal] = useState(0);
  const [inviteSignal, setInviteSignal] = useState(0);
  const canManage = hasPerm("user.manage");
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
      <header className="d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div>
          <h1 className="h4 fw-bold mb-1" style={{ color: "var(--text-primary)" }}>
            Staff
          </h1>
          <p className="mb-0" style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>
            {tab === "staff"
              ? "Everyone who works with you: what they can do, where they work and how they sign in."
              : "Invite managers, accountants and other back-office staff by email. They choose their own password."}
          </p>
        </div>
        {canManage &&
          (tab === "staff" ? (
            <Button leftIcon={<FaUserPlus size={12} />} onClick={() => setAddSignal((n) => n + 1)}>
              Add staff
            </Button>
          ) : (
            <Button leftIcon={<FaPaperPlane size={12} />} onClick={() => setInviteSignal((n) => n + 1)}>
              Invite by email
            </Button>
          ))}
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
          <UsersView searchQuery={searchQuery} pendingInvites={pending} addSignal={addSignal} />
        ) : (
          <div className="d-flex flex-column gap-3">
            <div className="sf-callout" style={{ fontSize: "0.86rem", lineHeight: 1.55 }}>
              <div>
              <div className="fw-semibold mb-1" style={{ color: "var(--text-primary)" }}>When to use an invitation</div>
              Use it for people who sign in on the website with an email. We send a secure link that works for 7 days,
              and they choose their own password, so you never create or share one. Cashiers and captains do not need an
              invitation: add them under the Staff tab and give them a counter PIN.
              </div>
            </div>
            <InvitesView inviteSignal={inviteSignal} />
          </div>
        )}
      </div>
    </div>
  );
}
