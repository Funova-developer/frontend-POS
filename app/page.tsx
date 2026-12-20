"use client";

import { useEffect, useState } from "react";
import AuthViews from "./components/AuthViews";
import DashboardView from "./components/DashboardView";
import DevicesView from "./components/DevicesView";
import ForcedPasswordChangeGate from "./components/ForcedPasswordChangeGate";
import ForcedTwoStepSetupGate from "./components/ForcedTwoStepSetupGate";
import Header from "./components/Header";
import OrganizationView from "./components/OrganizationView";
import PlatformUsersView from "./components/PlatformUsersView";
import PosCounterView from "./components/pos/PosCounterView";
import ProfileView from "./components/ProfileView";
import SecurityAndAuditView from "./components/SecurityAndAuditView";
import SettingsView from "./components/SettingsView";
import Sidebar from "./components/Sidebar";
import StaffHub from "./components/StaffHub";
import PermissionGuard from "./components/ui/PermissionGuard";
import { useAuth } from "./context/AuthContext";
import { NavPageId } from "./data/navData";
import { getUserRoleLabel } from "./lib/api/types";
import { deviceAuthApi } from "./lib/api/deviceAuthApi";
import { terminalStorage } from "./lib/terminalCrypto";

export default function Home() {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const [authScreen, setAuthScreen] = useState<
    "login" | "forgot-password" | "accept-invite" | "terminal-pin"
  >("login");
  const [terminalLocked, setTerminalLocked] = useState(false);
  const [activePage, setActivePage] = useState<NavPageId>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Terminal heartbeat every 60s when paired & online
  useEffect(() => {
    if (!isAuthenticated) return;
    const term = terminalStorage.get();
    if (!term?.terminal_token) return;
    const timer = setInterval(() => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      const latest = terminalStorage.get();
      if (latest?.terminal_token) {
        void deviceAuthApi.sendHeartbeat(latest.terminal_token, "1.0.0").catch(() => {});
      }
    }, 60_000);
    return () => clearInterval(timer);
  }, [isAuthenticated]);

  // Idle lock for paired terminal sessions
  useEffect(() => {
    if (!isAuthenticated) return;
    const term = terminalStorage.get();
    if (!term?.device_id) return;
    const idleMinutes = term.policy?.idle_lock_minutes ?? 5;
    if (idleMinutes <= 0) return;

    let timeoutId: ReturnType<typeof setTimeout>;
    const resetIdleTimer = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        setTerminalLocked(true);
        setAuthScreen("terminal-pin");
      }, idleMinutes * 60_000);
    };

    const events = ["mousedown", "keydown", "touchstart", "click"];
    events.forEach((evt) => window.addEventListener(evt, resetIdleTimer, { passive: true }));
    resetIdleTimer();
    return () => {
      clearTimeout(timeoutId);
      events.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
    };
  }, [isAuthenticated]);

  if (isLoading) {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center">
        <div className="d-flex flex-column align-items-center gap-3">
          <div
            className="spinner-border"
            role="status"
            style={{ color: "var(--accent)", width: 32, height: 32 }}
          >
            <span className="visually-hidden">Loading...</span>
          </div>
          <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
            Checking session...
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || terminalLocked) {
    return (
      <AuthViews
        screen={terminalLocked ? "terminal-pin" : authScreen}
        onSwitchScreen={(next) => {
          if (next !== "terminal-pin") setTerminalLocked(false);
          setAuthScreen(next);
        }}
        onLoginSuccess={() => {
          setTerminalLocked(false);
          setAuthScreen("login");
          setActivePage("dashboard");
        }}
      />
    );
  }

  const handleSignOut = async () => {
    const isPaired = Boolean(terminalStorage.get()?.device_id);
    await logout();
    setTerminalLocked(false);
    setAuthScreen(isPaired ? "terminal-pin" : "login");
  };

  const mustChangePassword = Boolean(user?.must_change_password);
  const mustChangePin = !mustChangePassword && Boolean(user?.pin_must_change);
  const mustSetupMfa =
    !mustChangePassword && !mustChangePin && Boolean(user?.mfa?.setup_required);

  if (mustChangePassword) {
    return <ForcedPasswordChangeGate />;
  }

  if (mustSetupMfa) {
    return <ForcedTwoStepSetupGate />;
  }

  const isForcedSecurityStep = mustChangePin;
  const effectivePage: NavPageId = isForcedSecurityStep ? "profile" : activePage;

  return (
    <div className="d-flex min-vh-100 w-100">
      <Sidebar
        activePage={effectivePage === "invites" ? "users" : effectivePage}
        onSelectPage={(next) => {
          if (!isForcedSecurityStep) setActivePage(next);
        }}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        isPlatformRealm={user?.realm === "platform" || Boolean(user?.is_platform_admin)}
      />

      <div className="d-flex flex-column flex-grow-1 min-w-0">
        <Header
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          userName={user?.name || "User"}
          userEmail={user?.email}
          userRole={getUserRoleLabel(user)}
          onNavigate={(next) => {
            if (!isForcedSecurityStep) setActivePage(next);
          }}
          onSignOut={handleSignOut}
        />

        <main className="flex-grow-1 p-3 p-lg-4">
          {mustChangePassword && (
            <div
              className="alert alert-warning d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 px-3 mb-3"
              style={{ fontSize: "0.84rem" }}
            >
              <span>
                <strong>Password change required:</strong> Please set your own password below before accessing other pages.
              </span>
            </div>
          )}
          {mustChangePin && (
            <div
              className="alert alert-warning d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 px-3 mb-3"
              style={{ fontSize: "0.84rem" }}
            >
              <span>
                <strong>PIN change required:</strong> Please set your personal PIN below before accessing other pages.
              </span>
            </div>
          )}
          {mustSetupMfa && (
            <div
              className="alert alert-warning d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 px-3 mb-3"
              style={{ fontSize: "0.84rem" }}
            >
              <span>
                <strong>Two-step verification required:</strong> Business policy requires setting up 2FA below before accessing other pages.
              </span>
            </div>
          )}
          {effectivePage === "dashboard" && (
            <DashboardView onNavigate={setActivePage} />
          )}

          {effectivePage === "pos" && (
            <PermissionGuard
              anyOf={[
                "order.create",
                "order.view",
                "table.operate",
                "bill.create",
                "payment.take",
                "shift.operate",
                "catalog.view",
              ]}
              onFallback={() => setActivePage("dashboard")}
            >
              <PosCounterView />
            </PermissionGuard>
          )}

          {effectivePage === "users" && (
            <PermissionGuard
              anyOf={["user.view", "user.manage"]}
              onFallback={() => setActivePage("dashboard")}
            >
              <StaffHub key="staff" searchQuery={searchQuery} />
            </PermissionGuard>
          )}

          {effectivePage === "invites" && (
            <PermissionGuard
              anyOf={["user.view", "user.manage"]}
              onFallback={() => setActivePage("dashboard")}
            >
              <StaffHub key="invites" searchQuery={searchQuery} initialTab="invitations" />
            </PermissionGuard>
          )}

          {effectivePage === "organization" && (
            <PermissionGuard
              anyOf={[
                "org.manage",
                "role.view",
                "role.manage",
                "outlet.manage",
                "property.manage",
                "user.manage",
              ]}
              onFallback={() => setActivePage("dashboard")}
            >
              <OrganizationView />
            </PermissionGuard>
          )}

          {effectivePage === "devices" && (
            <PermissionGuard
              anyOf={["device.view", "device.manage"]}
              onFallback={() => setActivePage("dashboard")}
            >
              <DevicesView />
            </PermissionGuard>
          )}

          {effectivePage === "security" && (
            <PermissionGuard
              anyOf={["audit.view", "session.view", "policy.manage"]}
              onFallback={() => setActivePage("dashboard")}
            >
              <SecurityAndAuditView />
            </PermissionGuard>
          )}

          {effectivePage === "platform-users" && (
            <PermissionGuard platformOnly onFallback={() => setActivePage("dashboard")}>
              <PlatformUsersView searchQuery={searchQuery} />
            </PermissionGuard>
          )}

          {effectivePage === "profile" && <ProfileView onSignOut={handleSignOut} />}

          {effectivePage === "settings" && (
            <PermissionGuard
              anyOf={["policy.manage", "org.manage", "user.manage", "device.manage"]}
              onFallback={() => setActivePage("dashboard")}
            >
              <SettingsView />
            </PermissionGuard>
          )}
        </main>
      </div>
    </div>
  );
}
