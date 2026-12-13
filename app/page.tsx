"use client";

import { useState } from "react";
import AuthViews from "./components/AuthViews";
import DashboardView from "./components/DashboardView";
import DevicesView from "./components/DevicesView";
import Header from "./components/Header";
import InvitesView from "./components/InvitesView";
import OrganizationView from "./components/OrganizationView";
import PlatformUsersView from "./components/PlatformUsersView";
import ProfileView from "./components/ProfileView";
import SecurityAndAuditView from "./components/SecurityAndAuditView";
import SettingsView from "./components/SettingsView";
import Sidebar from "./components/Sidebar";
import UsersView from "./components/UsersView";
import { useAuth } from "./context/AuthContext";
import { NavPageId } from "./data/navData";
import { formatUserRoles } from "./lib/api/types";

export default function Home() {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const [authScreen, setAuthScreen] = useState<
    "login" | "forgot-password" | "accept-invite"
  >("login");
  const [activePage, setActivePage] = useState<NavPageId>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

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

  if (!isAuthenticated) {
    return (
      <AuthViews
        screen={authScreen}
        onSwitchScreen={setAuthScreen}
        onLoginSuccess={() => setAuthScreen("login")}
      />
    );
  }

  const handleSignOut = async () => {
    await logout();
    setAuthScreen("login");
  };

  return (
    <div className="d-flex min-vh-100 w-100">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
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
          userRole={formatUserRoles(user?.roles) || user?.realm}
          onNavigate={setActivePage}
          onSignOut={handleSignOut}
        />

        <main className="flex-grow-1 p-3 p-lg-4">
          {user?.must_change_password && (
            <div
              className="alert alert-warning d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 px-3 mb-3"
              style={{ fontSize: "0.84rem" }}
            >
              <span>Your account requires a password update before continuing normal operations.</span>
              <button
                type="button"
                onClick={() => setActivePage("profile")}
                className="pos-btn-primary px-3 py-1"
                style={{ fontSize: "0.78rem" }}
              >
                Change Password
              </button>
            </div>
          )}
          {activePage === "dashboard" && (
            <DashboardView onNavigate={setActivePage} />
          )}

          {activePage === "users" && <UsersView searchQuery={searchQuery} />}

          {activePage === "invites" && <InvitesView />}

          {activePage === "organization" && <OrganizationView />}

          {activePage === "devices" && <DevicesView />}

          {activePage === "security" && <SecurityAndAuditView />}

          {activePage === "platform-users" && (
            <PlatformUsersView searchQuery={searchQuery} />
          )}

          {activePage === "profile" && <ProfileView onSignOut={handleSignOut} />}

          {activePage === "settings" && <SettingsView />}
        </main>
      </div>
    </div>
  );
}
