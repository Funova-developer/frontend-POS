"use client";

import { useEffect, useRef, useState } from "react";
import {
  FaArrowRight,
  FaBars,
  FaBell,
  FaCheck,
  FaCheckCircle,
  FaChevronDown,
  FaChevronRight,
  FaCog,
  FaExclamationTriangle,
  FaInfoCircle,
  FaMoon,
  FaPalette,
  FaSearch,
  FaSignOutAlt,
  FaSun,
  FaUndo,
  FaUser,
} from "react-icons/fa";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { NavPageId } from "../data/navData";
import { THEME_OPTIONS } from "../lib/themes";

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
  const [notifOpen, setNotifOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [notifications, setNotifications] = useState([
    { id: "n1", tone: "success" as const, title: "Audit log updated", desc: "New entry found in Security Log", time: "2m ago", unread: true },
    { id: "n2", tone: "info" as const, title: "New device login", desc: "Session active on console", time: "10m ago", unread: true },
    { id: "n3", tone: "warning" as const, title: "Security rule changed", desc: "Login policy updated", time: "1h ago", unread: true },
  ]);
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { prefs, updatePrefs, toggleMode, toggleSidebar, resetTheme } = usePreferences();
  const toast = useToast();
  const [customPrimary, setCustomPrimary] = useState(prefs.customPrimary);
  const [customAccent, setCustomAccent] = useState(prefs.customAccent);

  const unreadCount = notifications.filter((n) => n.unread).length;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
      if (themeRef.current && !themeRef.current.contains(event.target as Node)) {
        setThemeOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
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
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search anything... (Ctrl + K)"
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
        </div>

        {/* Right: Theme Selector + Light/Dark Toggle + Notification Bell + Profile Dropdown */}
        <div className="d-flex align-items-center gap-2 ms-auto">
          <div className="position-relative" ref={themeRef}>
            <button
              type="button"
              onClick={() => {
                setCustomPrimary(prefs.customPrimary);
                setCustomAccent(prefs.customAccent);
                setThemeOpen((prev) => !prev);
              }}
              className="d-flex align-items-center gap-2 px-3 rounded-3 border"
              style={{
                height: 38,
                background: "var(--header-input-bg)",
                borderColor: themeOpen ? "var(--accent)" : "var(--border-color)",
                color: "var(--header-text)",
                cursor: "pointer",
                fontSize: "0.8rem",
              }}
              title="Choose Theme"
              aria-label="Choose Theme"
              aria-expanded={themeOpen}
            >
              <FaPalette size={13} style={{ color: "var(--accent)" }} />
              <span className="d-none d-sm-inline fw-semibold">Theme</span>
              <FaChevronDown size={10} style={{ color: "var(--header-muted)" }} />
            </button>

            {themeOpen && (
              <div
                className="pos-surface position-absolute end-0 mt-2 p-3"
                style={{
                  width: 316,
                  zIndex: 1060,
                  boxShadow: "var(--shadow-md)",
                  color: "var(--text-primary)",
                }}
              >
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div className="d-flex align-items-center gap-2 fw-bold" style={{ fontSize: "0.9rem" }}>
                    <FaPalette size={13} style={{ color: "var(--accent)" }} />
                    <span>Choose Theme</span>
                  </div>
                  {prefs.themeId !== "green" && (
                    <button
                      type="button"
                      onClick={() => {
                        resetTheme();
                        toast.success("Theme saved successfully!");
                      }}
                      className="btn btn-link p-0 text-decoration-none d-inline-flex align-items-center gap-1 fw-semibold"
                      style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}
                    >
                      <FaUndo size={10} />
                      <span>Reset</span>
                    </button>
                  )}
                </div>

                <div className="row g-2 mb-3">
                  {THEME_OPTIONS.map((t) => {
                    const selected = prefs.themeId === t.id;
                    return (
                      <div key={t.id} className="col-4">
                        <button
                          type="button"
                          onClick={() => {
                            updatePrefs({ themeId: t.id });
                            toast.success("Theme saved successfully!");
                          }}
                          className="w-100 position-relative p-2 rounded-3 d-flex flex-column align-items-center text-center theme-transition"
                          style={{
                            background: selected ? "var(--accent-soft)" : "var(--bg-surface)",
                            border: selected ? "1.5px solid var(--accent)" : "1px solid var(--border-color)",
                            cursor: "pointer",
                          }}
                        >
                          {selected && (
                            <span
                              className="position-absolute top-0 end-0 m-1 rounded-circle d-flex align-items-center justify-content-center text-white"
                              style={{ width: 16, height: 16, backgroundColor: "var(--accent)" }}
                            >
                              <FaCheck size={8} />
                            </span>
                          )}
                          <span
                            className="rounded-circle mb-1 shadow-sm"
                            style={{ width: 26, height: 26, backgroundColor: t.swatch }}
                          />
                          <span className="fw-semibold lh-sm" style={{ fontSize: "0.78rem", color: "var(--text-primary)" }}>
                            {t.name}
                          </span>
                          <span style={{ fontSize: "0.66rem", color: "var(--text-secondary)" }}>
                            ({t.subtitle})
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="border-top pt-2 mb-2" style={{ borderColor: "var(--border-color)" }}>
                  <button
                    type="button"
                    onClick={() => setCustomizeOpen((prev) => !prev)}
                    className="w-100 border-0 bg-transparent px-1 py-1 d-flex align-items-center justify-content-between fw-semibold"
                    style={{ fontSize: "0.82rem", color: "var(--text-primary)", cursor: "pointer" }}
                  >
                    <span className="d-inline-flex align-items-center gap-2">
                      <FaCog size={12} style={{ color: "var(--text-secondary)" }} />
                      <span>Customize Theme</span>
                    </span>
                    {customizeOpen ? <FaChevronDown size={10} /> : <FaChevronRight size={10} />}
                  </button>

                  {customizeOpen && (
                    <div className="pos-surface-muted p-2 rounded-3 mt-2 d-flex flex-column gap-2">
                      <div className="d-flex align-items-center justify-content-between gap-2">
                        <label className="small fw-medium mb-0" style={{ fontSize: "0.76rem" }}>Primary</label>
                        <input
                          type="color"
                          value={customPrimary}
                          onChange={(e) => setCustomPrimary(e.target.value)}
                          className="border rounded p-0"
                          style={{ width: 34, height: 24, cursor: "pointer" }}
                          aria-label="Custom primary color"
                        />
                      </div>
                      <div className="d-flex align-items-center justify-content-between gap-2">
                        <label className="small fw-medium mb-0" style={{ fontSize: "0.76rem" }}>Accent</label>
                        <input
                          type="color"
                          value={customAccent}
                          onChange={(e) => setCustomAccent(e.target.value)}
                          className="border rounded p-0"
                          style={{ width: 34, height: 24, cursor: "pointer" }}
                          aria-label="Custom accent color"
                        />
                      </div>
                      <div className="d-flex gap-2 mt-1">
                        <button
                          type="button"
                          onClick={() => {
                            updatePrefs({
                              themeId: "custom",
                              customPrimary,
                              customAccent,
                            });
                            toast.success("Theme saved successfully!");
                          }}
                          className="pos-btn-primary flex-grow-1 py-1"
                          style={{ fontSize: "0.76rem" }}
                        >
                          Apply
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            resetTheme();
                            toast.success("Theme saved successfully!");
                          }}
                          className="pos-btn-icon px-2 py-1"
                          style={{ fontSize: "0.76rem" }}
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div
                  className="rounded-3 p-2 d-flex align-items-start gap-2"
                  style={{ backgroundColor: "var(--accent-soft)", fontSize: "0.74rem", color: "var(--text-primary)" }}
                >
                  <FaCheckCircle size={13} className="flex-shrink-0 mt-1" style={{ color: "var(--accent)" }} />
                  <span>Theme will be saved and remain after page refresh or logout.</span>
                </div>
              </div>
            )}
          </div>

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

          <div className="position-relative d-none d-sm-block" ref={notifRef}>
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              className="position-relative d-flex align-items-center justify-content-center rounded-circle border"
              style={{
                width: 38,
                height: 38,
                background: "var(--header-input-bg)",
                borderColor: "var(--border-color)",
                color: "var(--header-text)",
                cursor: "pointer",
              }}
              title="Notifications"
              aria-label="Notifications"
              aria-expanded={notifOpen}
            >
              <FaBell size={14} />
              {unreadCount > 0 && (
                <span
                  className="position-absolute top-0 end-0 translate-middle-y rounded-circle d-flex align-items-center justify-content-center fw-bold text-white"
                  style={{
                    width: 17,
                    height: 17,
                    fontSize: "0.62rem",
                    backgroundColor: "#ef4444",
                    marginTop: 4,
                    marginRight: -3,
                  }}
                >
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div
                className="pos-surface position-absolute end-0 mt-2 overflow-hidden"
                style={{
                  width: 310,
                  zIndex: 1060,
                  boxShadow: "var(--shadow-md)",
                  color: "var(--text-primary)",
                }}
              >
                <div
                  className="d-flex align-items-center justify-content-between px-3 py-2 border-bottom"
                  style={{ borderColor: "var(--border-color)" }}
                >
                  <div className="d-flex align-items-center gap-2 fw-bold" style={{ fontSize: "0.86rem" }}>
                    <FaBell size={12} />
                    <span>Notifications</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })))}
                    className="btn btn-link p-0 text-decoration-none fw-semibold"
                    style={{ fontSize: "0.75rem", color: "var(--accent)" }}
                  >
                    Mark all read
                  </button>
                </div>

                <div className="d-flex flex-column">
                  {notifications.map((n) => {
                    const iconColor =
                      n.tone === "success"
                        ? { bg: "var(--fv-green-100)", fg: "var(--fv-green-800)", icon: <FaCheckCircle size={13} /> }
                        : n.tone === "info"
                          ? { bg: "var(--fv-blue-soft)", fg: "var(--fv-blue)", icon: <FaInfoCircle size={13} /> }
                          : { bg: "var(--fv-amber-soft)", fg: "var(--fv-amber)", icon: <FaExclamationTriangle size={12} /> };
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, unread: false } : item)));
                          setNotifOpen(false);
                          onNavigate("security");
                        }}
                        className="w-100 text-start px-3 py-2 border-0 border-bottom d-flex align-items-start gap-2"
                        style={{
                          background: "transparent",
                          borderColor: "var(--border-color)",
                          cursor: "pointer",
                        }}
                      >
                        <span
                          className="rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0 mt-1"
                          style={{ width: 26, height: 26, background: iconColor.bg, color: iconColor.fg }}
                        >
                          {iconColor.icon}
                        </span>
                        <div className="flex-grow-1 min-w-0">
                          <div className="d-flex align-items-center justify-content-between gap-2">
                            <span className="fw-semibold text-truncate" style={{ fontSize: "0.8rem", color: "var(--text-primary)" }}>
                              {n.title}
                            </span>
                            <span className="d-inline-flex align-items-center gap-1 flex-shrink-0" style={{ fontSize: "0.7rem", color: "var(--text-secondary)" }}>
                              {n.time}
                              {n.unread && (
                                <span className="rounded-circle d-inline-block" style={{ width: 6, height: 6, backgroundColor: "var(--accent)" }} />
                              )}
                            </span>
                          </div>
                          <div className="text-truncate" style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                            {n.desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    onNavigate("security");
                  }}
                  className="w-100 border-0 py-2 px-3 d-flex align-items-center justify-content-center gap-1 fw-semibold"
                  style={{
                    background: "var(--bg-surface-muted)",
                    color: "var(--accent)",
                    fontSize: "0.78rem",
                    cursor: "pointer",
                  }}
                >
                  <span>View all notifications</span>
                  <FaArrowRight size={10} />
                </button>
              </div>
            )}
          </div>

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
                  {userRole || userEmail || "Team member"}
                </div>
              </div>
              <div
                className="rounded-circle d-flex align-items-center justify-content-center fw-bold"
                style={{
                  width: 34,
                  height: 34,
                  fontSize: "0.78rem",
                  background: "var(--hero-gradient)",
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
                  <span>My profile</span>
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
                  <span>Sign out</span>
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
