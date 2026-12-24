"use client";

import { useCallback, useEffect, useState } from "react";
import { FaArchive, FaChartLine, FaDesktop, FaShieldAlt } from "react-icons/fa";
import { orgApi } from "../lib/api/orgApi";
import { UserSession } from "../lib/api/types";
import { useTabParam } from "../lib/useTabParam";
import AuditKeepPanel from "./audit/AuditKeepPanel";
import AuditLogPanel from "./audit/AuditLogPanel";
import PageHeader from "./PageHeader";
import SessionRules from "./rules/SessionRules";
import TerminalRules from "./rules/TerminalRules";
import TwoStepRules from "./security/TwoStepRules";

interface SecurityAndAuditViewProps {
  initialTab?: "audit" | "sessions" | "policies" | "keeping";
}

const SECURITY_TABS = ["audit", "sessions", "policies", "keeping"] as const;

function SecurityShieldIllustration() {
  return (
    <div
      className="rounded-circle d-flex align-items-center justify-content-center"
      style={{
        width: 74,
        height: 74,
        background: "radial-gradient(circle at 30% 30%, rgba(76, 199, 154, 0.25), rgba(16, 185, 129, 0.08))",
        border: "1px solid rgba(16, 185, 129, 0.2)",
      }}
      aria-hidden="true"
    >
      <svg width="46" height="46" viewBox="0 0 48 48" fill="none">
        <defs>
          <linearGradient id="fvShieldGrad" x1="8" y1="4" x2="40" y2="44" gradientUnits="userSpaceOnUse">
            <stop stopColor="#2ecc8d" />
            <stop offset="1" stopColor="#0f6b4a" />
          </linearGradient>
        </defs>
        <path
          d="M24 4L8 10.5V22.5C8 33.1 14.8 42.1 24 45C33.2 42.1 40 33.1 40 22.5V10.5L24 4Z"
          fill="url(#fvShieldGrad)"
        />
        <path
          d="M17.5 24.5L22 29L31 19.5"
          stroke="#ffffff"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export default function SecurityAndAuditView({ initialTab = "audit" }: SecurityAndAuditViewProps) {
  const [tab, setTab] = useTabParam(SECURITY_TABS, initialTab);
  const [sessions, setSessions] = useState<UserSession[]>([]);

  const loadSessions = useCallback(async () => {
    try {
      setSessions(await orgApi.listTenantSessions());
    } catch {
      setSessions([]);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => { void loadSessions(); }, 0);
    return () => clearTimeout(id);
  }, [loadSessions]);

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        variant="hero"
        badge="Compliance & Governance"
        title="Security & Audit"
        subtitle="See everything that happened in your business, who is signed in, and the security rules."
        icon={<FaShieldAlt size={11} />}
        illustration={<SecurityShieldIllustration />}
      />

      <div className="d-flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab("audit")} className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === "audit" ? "active" : ""}`}>
          <FaChartLine size={12} /> Activity Log
        </button>
        <button type="button" onClick={() => setTab("keeping")} className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === "keeping" ? "active" : ""}`}>
          <FaArchive size={12} /> Keeping the Log
        </button>
        <button type="button" onClick={() => setTab("sessions")} className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === "sessions" ? "active" : ""}`}>
          <FaDesktop size={12} /> Signed-in Devices ({sessions.length})
        </button>
        <button type="button" onClick={() => setTab("policies")} className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === "policies" ? "active" : ""}`}>
          <FaShieldAlt size={12} /> Security Rules
        </button>
      </div>

      {tab === "audit" && <AuditLogPanel />}
      {tab === "keeping" && <AuditKeepPanel />}

      {tab === "sessions" && (
        <div className="pos-surface p-4">
          <h2 className="h6 fw-bold mb-3">All Active Tenant Sessions</h2>
          <div className="d-flex flex-column gap-2">
            {sessions.length === 0 ? (
              <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>No active sessions.</div>
            ) : (
              sessions.map((s) => (
                <div key={s.id} className="pos-surface-muted p-3 d-flex justify-content-between align-items-center">
                  <div>
                    <div className="fw-semibold" style={{ fontSize: "0.85rem" }}>
                      {s.device_name || s.user_agent || s.id}
                      {s.device_kind ? ` (${s.device_kind})` : ""}
                    </div>
                    <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                      {s.ip || s.ip_address || "—"}
                      {s.auth_method ? ` · ${s.auth_method}` : ""} ·{" "}
                      {s.last_active_at ? new Date(s.last_active_at).toLocaleString() : "Active"}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "policies" && (
        <div className="d-flex flex-column gap-3">
          <TwoStepRules />
          <SessionRules />
          <TerminalRules />
        </div>
      )}
    </div>
  );
}
