"use client";

import { useEffect, useRef, useState } from "react";
import { FaBell, FaCog, FaMoon, FaSearch, FaSignOutAlt, FaSun, FaUser } from "react-icons/fa";
import { usePreferences } from "../context/PreferencesContext";
import { NavPageId } from "../data/navData";
import BranchSwitcher from "./BranchSwitcher";

interface HeaderProps {
  /** The name of the page that is open. */
  title: string;
  /** The open page can be searched. */
  searchEnabled: boolean;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  /** Platform admins work across businesses: no search, no branch. */
  platform?: boolean;
  onOpenMobileMenu: () => void;
  userName: string;
  userEmail?: string | null;
  userRole?: string;
  onNavigate: (page: NavPageId) => void;
  onSignOut: () => void;
}

export default function Header({ title, searchEnabled, searchQuery, onSearchChange, platform = false, onOpenMobileMenu, userName, userEmail, userRole, onNavigate, onSignOut }: HeaderProps) {
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const { prefs, toggleMode, toggleSidebar } = usePreferences();

  useEffect(() => {
    if (!profileOpen) return;
    const away = (e: MouseEvent) => { if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setProfileOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", key); };
  }, [profileOpen]);

  const initials = userName.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  const dark = prefs.mode === "dark";

  const menuItem = (label: string, icon: React.ReactNode, onClick: () => void, danger = false) => (
    <button type="button" role="menuitem" onClick={() => { setProfileOpen(false); onClick(); }} className={`df-menu-item ${danger ? "is-danger" : ""}`}>
      {icon}<span>{label}</span>
    </button>
  );

  return (
    <header className="pos-header sticky-top px-3 px-md-4" style={{ zIndex: 1030 }}>
      <div className="d-flex align-items-center gap-2 gap-md-3" style={{ minHeight: 60 }}>
        <button type="button" className="df-iconbtn d-none d-lg-grid" onClick={toggleSidebar} aria-label={prefs.sidebarCollapsed ? "Open sidebar" : "Close sidebar"} title={prefs.sidebarCollapsed ? "Open sidebar" : "Close sidebar"}>
          <span className="df-burger" data-open={!prefs.sidebarCollapsed} aria-hidden="true"><i /><i /><i /></span>
        </button>
        <button type="button" className="df-iconbtn d-lg-none" onClick={onOpenMobileMenu} aria-label="Open navigation menu">
          <span className="df-burger" aria-hidden="true"><i /><i /><i /></span>
        </button>

        <div className="min-w-0 me-auto">
          <h1 className="df-head-title mb-0 text-truncate">{title}</h1>
        </div>

        {!platform && searchEnabled && (
          <div className="position-relative d-none d-md-block" style={{ width: "min(280px, 22vw)" }}>
            <FaSearch size={12} className="position-absolute top-50 translate-middle-y" style={{ left: 13, color: "var(--header-muted)" }} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search this page…"
              className="w-100 rounded-3 border"
              style={{ height: 40, paddingLeft: 34, paddingRight: 12, fontSize: "0.83rem", background: "var(--header-input-bg)", borderColor: "var(--border-color)", color: "var(--header-text)" }}
              aria-label="Search this page"
            />
          </div>
        )}

        {!platform && <BranchSwitcher />}

        <button type="button" onClick={toggleMode} className="df-iconbtn" title={dark ? "Switch to light mode" : "Switch to dark mode"} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>
          {dark ? <FaSun size={14} style={{ color: "#f5a623" }} /> : <FaMoon size={14} style={{ color: "var(--accent)" }} />}
        </button>

        <button type="button" onClick={() => onNavigate("security")} className="df-iconbtn d-none d-sm-grid" title="Security and audit log" aria-label="Open security and audit log">
          <FaBell size={14} />
        </button>

        <div className="position-relative" ref={profileRef}>
          <button type="button" onClick={() => setProfileOpen((p) => !p)} className="border-0 bg-transparent d-flex align-items-center gap-2 p-1" style={{ color: "var(--header-text)" }} aria-haspopup="menu" aria-expanded={profileOpen} aria-label="Account menu">
            <div className="d-none d-xl-block text-end lh-sm">
              <div className="fw-semibold" style={{ fontSize: "0.82rem" }}>{userName}</div>
              <div className="df-head-sub">{userRole || userEmail || "Team member"}</div>
            </div>
            <div className="rounded-circle d-flex align-items-center justify-content-center fw-bold" style={{ width: 36, height: 36, fontSize: "0.78rem", background: "var(--hero-fill)", color: "#ffffff" }}>{initials}</div>
          </button>
          {profileOpen && (
            <div className="df-menu" role="menu">
              <div className="df-menu-head">
                <div className="fw-semibold" style={{ fontSize: "0.86rem" }}>{userName}</div>
                <div className="df-head-sub text-break">{userEmail || userRole || "Signed in"}</div>
              </div>
              {menuItem("My profile", <FaUser size={12} />, () => onNavigate("profile"))}
              {menuItem("Settings", <FaCog size={12} />, () => onNavigate("settings"))}
              <div className="df-menu-rule" />
              {menuItem("Sign out", <FaSignOutAlt size={12} />, onSignOut, true)}
            </div>
          )}
        </div>
      </div>

      {!platform && searchEnabled && (
        <div className="position-relative d-md-none pb-2">
          <FaSearch size={12} className="position-absolute top-50 translate-middle-y" style={{ left: 13, marginTop: -4, color: "var(--header-muted)" }} aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search this page…"
            className="w-100 rounded-3 border"
            style={{ height: 38, paddingLeft: 34, paddingRight: 12, fontSize: "0.84rem", background: "var(--header-input-bg)", borderColor: "var(--border-color)", color: "var(--header-text)" }}
            aria-label="Search this page"
          />
        </div>
      )}
    </header>
  );
}
