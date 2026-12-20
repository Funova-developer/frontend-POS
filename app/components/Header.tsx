"use client";

import { useEffect, useRef, useState } from "react";
import {
  FaBars,
  FaBell,
  FaCog,
  FaMoon,
  FaSearch,
  FaSignOutAlt,
  FaSun,
  FaUser,
} from "react-icons/fa";
import { usePreferences } from "../context/PreferencesContext";
import { NavPageId } from "../data/navData";

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onOpenMobileMenu: () => void;
  userName: string;
  userEmail?: string | null;
  userRole?: string;
  onNavigate: (page: NavPageId) => void;
  onSignOut: () => void;
}

export default function Header({
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
  userName,
  userEmail,
  userRole,
  onNavigate,
  onSignOut,
}: HeaderProps) {
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const { prefs, toggleMode, toggleSidebar } = usePreferences();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target as Node)
      ) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const initials = userName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="pos-header sticky-top px-3 px-md-4 py-2" style={{ zIndex: 1030 }}>
      <div
        className="d-flex align-items-center justify-content-between gap-3 flex-wrap"
        style={{ minHeight: 50 }}
      >
        {/* Left: Mobile Trigger + Search + Live Shift Pill */}
        <div className="d-flex align-items-center gap-3 flex-grow-1">
          <button
            type="button"
            className="d-none d-lg-flex align-items-center justify-content-center rounded-3 border"
            style={{
              width: 36,
              height: 36,
              background: "var(--header-input-bg)",
              borderColor: "var(--border-color)",
              color: "var(--header-text)",
              cursor: "pointer",
            }}
            onClick={toggleSidebar}
            title={prefs.sidebarCollapsed ? "Open sidebar" : "Close sidebar"}
            aria-label={prefs.sidebarCollapsed ? "Open sidebar" : "Close sidebar"}
          >
            <FaBars size={15} />
          </button>

          <button
            type="button"
            className="d-lg-none d-flex align-items-center justify-content-center rounded-3 border"
            style={{
              width: 38,
              height: 38,
              background: "var(--header-input-bg)",
              borderColor: "var(--border-color)",
              color: "var(--header-text)",
            }}
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
          >
            <FaBars size={16} />
          </button>

          <div className="position-relative d-none d-md-block" style={{ width: 300 }}>
            <FaSearch
              size={13}
              className="position-absolute top-50 translate-middle-y"
              style={{ left: 13, color: "var(--header-muted)" }}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search anything..."
              className="w-100 py-2 pe-3 rounded-3 border"
              style={{
                paddingLeft: 36,
                fontSize: "0.83rem",
                background: "var(--header-input-bg)",
                borderColor: "var(--border-color)",
                color: "var(--header-text)",
              }}
              aria-label="Search"
            />
          </div>

          <span
            className="d-none d-sm-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill fw-semibold"
            style={{
              background: "rgba(16, 185, 129, 0.12)",
              color: "#059669",
              border: "1px solid rgba(16, 185, 129, 0.28)",
              fontSize: "0.75rem",
            }}
          >
            <span
              className="rounded-circle d-inline-block"
              style={{ width: 7, height: 7, background: "#10b981" }}
            />
            Live
          </span>
        </div>

        {/* Right: Light/Dark Toggle + Notification Bell + Profile Dropdown */}
        <div className="d-flex align-items-center gap-2 ms-auto">
          <button
            type="button"
            onClick={toggleMode}
            className="d-flex align-items-center gap-2 px-3 rounded-3 border"
            style={{
              height: 38,
              background: "var(--header-input-bg)",
              borderColor: "var(--border-color)",
              color: "var(--header-text)",
              cursor: "pointer",
              fontSize: "0.8rem",
            }}
            title={prefs.mode === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
            aria-label="Toggle Light/Dark Mode"
          >
            {prefs.mode === "light" ? (
              <FaMoon size={13} style={{ color: "var(--accent)" }} />
            ) : (
              <FaSun size={14} style={{ color: "#f5a623" }} />
            )}
            <span className="d-none d-sm-inline fw-medium">
              {prefs.mode === "light" ? "Dark" : "Light"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("security")}
            className="position-relative d-none d-sm-flex align-items-center justify-content-center rounded-3 border"
            style={{
              width: 38,
              height: 38,
              background: "var(--header-input-bg)",
              borderColor: "var(--border-color)",
              color: "var(--header-text)",
              cursor: "pointer",
            }}
            title="Audit & Security Alerts"
            aria-label="Audit and security alerts"
          >
            <FaBell size={14} />
            <span
              className="position-absolute rounded-circle"
              style={{
                width: 7,
                height: 7,
                top: 8,
                right: 9,
                background: "var(--accent)",
              }}
            />
          </button>

          <div className="position-relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
              className="border-0 bg-transparent d-flex align-items-center gap-2 p-1"
              style={{ color: "var(--header-text)", cursor: "pointer" }}
              aria-expanded={profileOpen}
              aria-label="Account menu"
            >
              <div className="d-none d-sm-block text-end lh-sm">
                <div className="fw-semibold" style={{ fontSize: "0.82rem" }}>
                  {userName}
                </div>
                <div style={{ fontSize: "0.7rem", color: "var(--header-muted)" }}>
                  {userRole || userEmail || "Staff"}
                </div>
              </div>
              <div
                className="rounded-circle d-flex align-items-center justify-content-center fw-bold"
                style={{
                  width: 34,
                  height: 34,
                  fontSize: "0.78rem",
                  background: "linear-gradient(135deg, #0a3326 0%, #16795a 100%)",
                  color: "#ffffff",
                }}
              >
                {initials}
              </div>
            </button>

            {profileOpen && (
              <div
                className="pos-surface position-absolute end-0 mt-2 p-2"
                style={{
                  width: 215,
                  zIndex: 1060,
                  boxShadow: "var(--shadow-md)",
                  color: "var(--text-primary)",
                }}
              >
                <div
                  className="px-2 py-2 mb-1 border-bottom"
                  style={{ borderColor: "var(--border-color)" }}
                >
                  <div className="fw-semibold" style={{ fontSize: "0.84rem" }}>
                    {userName}
                  </div>
                  <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>
                    {userEmail || "Authenticated"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate("profile");
                    setProfileOpen(false);
                  }}
                  className="w-100 text-start px-2 py-2 rounded-2 border-0 d-flex align-items-center gap-2"
                  style={{
                    background: "transparent",
                    color: "var(--text-primary)",
                    fontSize: "0.82rem",
                    cursor: "pointer",
                  }}
                >
                  <FaUser size={12} style={{ color: "var(--text-secondary)" }} />
                  <span>My Profile</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate("settings");
                    setProfileOpen(false);
                  }}
                  className="w-100 text-start px-2 py-2 rounded-2 border-0 d-flex align-items-center gap-2"
                  style={{
                    background: "transparent",
                    color: "var(--text-primary)",
                    fontSize: "0.82rem",
                    cursor: "pointer",
                  }}
                >
                  <FaCog size={12} style={{ color: "var(--text-secondary)" }} />
                  <span>Settings</span>
                </button>
                <div
                  className="my-1 border-top"
                  style={{ borderColor: "var(--border-color)" }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onSignOut();
                  }}
                  className="w-100 text-start px-2 py-2 rounded-2 border-0 d-flex align-items-center gap-2 text-danger"
                  style={{
                    background: "transparent",
                    fontSize: "0.82rem",
                    cursor: "pointer",
                  }}
                >
                  <FaSignOutAlt size={12} />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Search Bar */}
      <div className="position-relative d-md-none mt-2">
        <FaSearch
          size={13}
          className="position-absolute top-50 translate-middle-y"
          style={{ left: 12, color: "#a6cab8" }}
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search staff, outlets, or audit logs..."
          className="w-100 py-2 pe-3 rounded-3 border"
          style={{
            paddingLeft: 34,
            fontSize: "0.84rem",
            background: "rgba(255,255,255,0.1)",
            borderColor: "rgba(255,255,255,0.18)",
            color: "#ffffff",
          }}
          aria-label="Search"
        />
      </div>
    </header>
  );
}
