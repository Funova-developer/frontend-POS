"use client";

import Link from "next/link";
import { FaShieldAlt } from "react-icons/fa";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import AuthViews from "../components/AuthViews";
import ForcedPasswordChangeGate from "../components/ForcedPasswordChangeGate";
import ForcedTwoStepSetupGate from "../components/ForcedTwoStepSetupGate";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";
import { useAuth } from "../context/AuthContext";
import { BranchProvider, useBranch } from "../context/BranchContext";
import { SearchProvider, useSearchState } from "../context/SearchContext";
import { PAGE_PATH, PAGE_TITLE, NavPageId, pageFromPath } from "../data/navData";
import { getUserRoleLabel } from "../lib/api/types";
import { deviceAuthApi } from "../lib/api/deviceAuthApi";
import { terminalStorage } from "../lib/terminalCrypto";

function FullScreenMessage({ text }: { text: string }) {
  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center">
      <div className="d-flex flex-column align-items-center gap-3">
        <div className="spinner-border" role="status" style={{ color: "var(--accent)", width: 32, height: 32 }}>
          <span className="visually-hidden">Loading...</span>
        </div>
        <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>{text}</div>
      </div>
    </div>
  );
}

/**
 * The signed-in frame around every console page: sidebar, header, session checks and the
 * "you must do this first" screens. Each page lives at its own address under this frame.
 */
function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const { query, setQuery, available: searchAvailable } = useSearchState();
  const { activeId } = useBranch();
  const [terminalLocked, setTerminalLocked] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Not signed in: go to the sign-in page and come back to this address afterwards.
  useEffect(() => {
    if (isLoading || isAuthenticated) return;
    const here = pathname + (typeof window !== "undefined" ? window.location.search : "");
    router.replace(`/login?next=${encodeURIComponent(here)}`);
  }, [isLoading, isAuthenticated, pathname, router]);

  // Terminal heartbeat every 60s when paired and online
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

  // Idle lock for paired terminals: shows the PIN screen on top, without leaving the page.
  useEffect(() => {
    if (!isAuthenticated) return;
    const term = terminalStorage.get();
    if (!term?.device_id) return;
    const idleMinutes = term.policy?.idle_lock_minutes ?? 5;
    if (idleMinutes <= 0) return;

    let timeoutId: ReturnType<typeof setTimeout>;
    const resetIdleTimer = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => setTerminalLocked(true), idleMinutes * 60_000);
    };
    const events = ["mousedown", "keydown", "touchstart", "click"];
    events.forEach((evt) => window.addEventListener(evt, resetIdleTimer, { passive: true }));
    resetIdleTimer();
    return () => {
      clearTimeout(timeoutId);
      events.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
    };
  }, [isAuthenticated]);

  const mustChangePassword = Boolean(user?.must_change_password);
  const mustChangePin = !mustChangePassword && Boolean(user?.pin_must_change);
  const mustSetupMfa = !mustChangePassword && !mustChangePin && Boolean(user?.mfa?.setup_required);

  // A forced PIN change can only be done on the profile page.
  useEffect(() => {
    if (mustChangePin && pathname !== PAGE_PATH.profile) router.replace(`${PAGE_PATH.profile}?tab=signin`);
  }, [mustChangePin, pathname, router]);

  if (isLoading) return <FullScreenMessage text="Checking session..." />;
  if (!isAuthenticated) return <FullScreenMessage text="Taking you to sign in..." />;

  if (terminalLocked) {
    return (
      <AuthViews
        screen="terminal-pin"
        onSwitchScreen={(next) => {
          if (next === "login") router.push("/login");
        }}
        onLoginSuccess={() => setTerminalLocked(false)}
      />
    );
  }

  if (mustChangePassword) return <ForcedPasswordChangeGate />;
  if (mustSetupMfa) return <ForcedTwoStepSetupGate />;

  const handleSignOut = async () => {
    const isPaired = Boolean(terminalStorage.get()?.device_id);
    await logout();
    router.replace(isPaired ? "/terminal" : "/login");
  };

  const found = pageFromPath(pathname);
  const active: NavPageId | null = found === "invites" ? "users" : found; // invitations live inside Staff
  const goTo = (page: NavPageId) => {
    if (!mustChangePin) router.push(PAGE_PATH[page]);
  };

  // The counter takes the whole screen: no sidebar and no header, so the bill and the menu have room. It has its own menu.
  if (pathname === PAGE_PATH.pos && !mustChangePin) {
    return <Suspense fallback={null}><div key={activeId || "none"}>{children}</div></Suspense>;
  }

  return (
    <div className="d-flex min-vh-100 w-100">
      <Sidebar
        activePage={active}
        locked={mustChangePin}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        isPlatformRealm={user?.realm === "platform" || Boolean(user?.is_platform_admin)}
      />

      <div className="d-flex flex-column flex-grow-1 min-w-0">
        <Header
          title={active ? PAGE_TITLE[found as NavPageId] ?? PAGE_TITLE[active] : "Funova"}
          platform={user?.realm === "platform" || Boolean(user?.is_platform_admin)}
          searchEnabled={searchAvailable}
          searchQuery={query}
          onSearchChange={setQuery}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          userName={user?.name || "User"}
          userEmail={user?.email}
          userRole={getUserRoleLabel(user)}
          onNavigate={goTo}
          onSignOut={handleSignOut}
        />

        <main className="flex-grow-1 p-3 p-lg-4">
          {user?.mfa?.required && !user.mfa.enabled && !mustSetupMfa && (
            <div className="fv-banner fv-banner-warn mb-3" role="status">
              <FaShieldAlt size={15} className="flex-shrink-0" />
              <div className="flex-grow-1">
                <strong>Set up two-step sign-in</strong>
                <span className="d-none d-sm-inline">
                  {user.mfa.setup_deadline
                    ? ` by ${new Date(user.mfa.setup_deadline).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}. After that you can only do this until it is done.`
                    : ". Your business requires it."}
                </span>
              </div>
              <Link href={`${PAGE_PATH.profile}?tab=two-step`} className="btn btn-sm btn-dark flex-shrink-0">Set up now</Link>
            </div>
          )}
          {mustChangePin && (
            <div className="alert alert-warning py-2 px-3 mb-3" style={{ fontSize: "0.84rem" }}>
              <strong>PIN change required:</strong> Please set your personal PIN below before using other pages.
            </div>
          )}
          {/* A new branch means new data: the page starts over for it. */}
          <Suspense fallback={null}><div key={activeId || "none"}>{children}</div></Suspense>
        </main>
      </div>
    </div>
  );
}

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  // The frame reads the address. On pages with a changing part (/staff/[id]) that is only known in the browser, so it needs this boundary to build.
  return (
    <Suspense fallback={<FullScreenMessage text="Loading..." />}>
      <SearchProvider>
        <BranchProvider>
          <Shell>{children}</Shell>
        </BranchProvider>
      </SearchProvider>
    </Suspense>
  );
}
