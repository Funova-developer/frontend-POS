"use client";

import { useEffect, useRef, useState } from "react";
import {
  FaBars,
  FaCheck,
  FaChevronDown,
  FaCog,
  FaMoon,
  FaPalette,
  FaSearch,
  FaSignOutAlt,
  FaSun,
  FaUser,
} from "react-icons/fa";
import { useTheme } from "../context/ThemeContext";
import { NavPageId } from "../data/navData";
import { QUICK_PRESETS, THEME_PALETTES } from "../data/themes";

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
  const { mode, palette, activePaletteMeta, toggleMode, setPalette, applyPreset } =
    useTheme();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setPaletteOpen(false);
      }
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

  const firstName = userName.split(" ")[0] || "Ankit";
  const initials = userName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const currentThemeName =
    mode === "light" ? activePaletteMeta.lightName : activePaletteMeta.darkName;

  return (
    <header className="pos-header sticky-top px-3 px-md-4 py-3" style={{ zIndex: 1030 }}>
      <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap">
        {/* Left: Mobile Trigger + Greeting */}
        <div className="d-flex align-items-center gap-3">
          <button
            type="button"
            className="pos-btn-icon d-lg-none d-flex align-items-center justify-content-center"
            style={{ width: 38, height: 38 }}
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
          >
            <FaBars size={16} />
          </button>
          <div>
            <h1 className="h5 fw-bold mb-0" style={{ letterSpacing: "-0.01em" }}>
              Welcome, {firstName}
            </h1>
            <div
              style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}
            >
              {userEmail || "Authenticated Session"} · {userRole || "Staff"}
            </div>
          </div>
        </div>

        {/* Right: Search + Theme Controls + Profile */}
        <div className="d-flex align-items-center gap-2 ms-auto">
          {/* Search Bar (Desktop & Tablet) */}
          <div className="position-relative d-none d-md-block" style={{ width: 230 }}>
            <FaSearch
              size={13}
              className="position-absolute top-50 translate-middle-y"
              style={{ left: 12, color: "var(--text-secondary)" }}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search dishes..."
              className="pos-input w-100 py-2 pe-3"
              style={{ paddingLeft: 34, fontSize: "0.84rem" }}
              aria-label="Search dishes"
            />
          </div>

          {/* A. Light / Dark Mode Toggle */}
          <button
            type="button"
            onClick={toggleMode}
            className="pos-btn-icon d-flex align-items-center justify-content-center gap-2 px-2 px-sm-3"
            style={{ height: 38 }}
            aria-label={`Switch to ${mode === "light" ? "dark" : "light"} mode`}
            title={`Switch to ${mode === "light" ? "Dark" : "Light"} Mode`}
          >
            {mode === "light" ? (
              <FaMoon size={14} />
            ) : (
              <FaSun size={15} className="text-warning" />
            )}
            <span className="d-none d-xl-inline fw-medium" style={{ fontSize: "0.82rem" }}>
              {mode === "light" ? "Dark" : "Light"}
            </span>
          </button>

          {/* B. Change Theme / Color Palette Button */}
          <div className="position-relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setPaletteOpen((prev) => !prev)}
              className="pos-btn-icon d-flex align-items-center gap-2 px-2 px-sm-3"
              style={{
                height: 38,
                borderColor: paletteOpen ? "var(--accent)" : undefined,
                background: paletteOpen ? "var(--accent-soft)" : undefined,
              }}
              aria-expanded={paletteOpen}
              aria-label="Change color theme"
              title="Change Theme & Color Palette"
            >
              <FaPalette size={14} style={{ color: "var(--accent)" }} />
              <span
                className="d-none d-sm-inline fw-medium"
                style={{ fontSize: "0.82rem" }}
                suppressHydrationWarning
              >
                {currentThemeName}
              </span>
              <span
                className="rounded-circle d-inline-block"
                style={{
                  width: 10,
                  height: 10,
                  background: "var(--accent)",
                  border: "1px solid var(--border-color)",
                }}
              />
            </button>

            {/* Theme Palette Popover */}
            {paletteOpen && (
              <div
                className="pos-surface position-absolute end-0 mt-2 p-3"
                style={{
                  width: 340,
                  maxWidth: "calc(100vw - 24px)",
                  zIndex: 1060,
                  boxShadow: "var(--shadow-md)",
                }}
              >
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <div>
                    <div className="fw-bold" style={{ fontSize: "0.88rem" }}>
                      Theme &amp; Color Palette
                    </div>
                    <div
                      style={{
                        fontSize: "0.73rem",
                        color: "var(--text-secondary)",
                      }}
                    >
                      Active: {currentThemeName} ({mode})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={toggleMode}
                    className="pos-pill d-flex align-items-center gap-1 py-1 px-2"
                    style={{ fontSize: "0.73rem" }}
                  >
                    {mode === "light" ? <FaMoon size={11} /> : <FaSun size={11} />}
                    <span>{mode === "light" ? "Dark" : "Light"}</span>
                  </button>
                </div>

                {/* Color Themes Grid */}
                <div
                  className="text-uppercase fw-semibold mb-2 mt-3"
                  style={{
                    fontSize: "0.68rem",
                    letterSpacing: "0.05em",
                    color: "var(--text-secondary)",
                  }}
                >
                  Color Themes (Works in Light &amp; Dark)
                </div>
                <div className="d-flex flex-column gap-1 mb-3">
                  {THEME_PALETTES.map((option) => {
                    const swatches =
                      mode === "light"
                        ? option.lightSwatches
                        : option.darkSwatches;
                    const isSelected = palette === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setPalette(option.id)}
                        className="d-flex align-items-center justify-content-between w-100 p-2 rounded-3 text-start theme-transition"
                        style={{
                          background: isSelected
                            ? "var(--accent-soft)"
                            : "transparent",
                          border: isSelected
                            ? "1px solid var(--accent)"
                            : "1px solid transparent",
                          color: "var(--text-primary)",
                          cursor: "pointer",
                        }}
                      >
                        <div className="d-flex align-items-center gap-2">
                          {/* 3-color 60-30-10 swatch */}
                          <div className="d-flex align-items-center">
                            <span
                              className="rounded-circle border"
                              style={{
                                width: 14,
                                height: 14,
                                background: swatches.bg,
                                borderColor: "var(--border-color)",
                              }}
                            />
                            <span
                              className="rounded-circle border"
                              style={{
                                width: 14,
                                height: 14,
                                marginLeft: -4,
                                background: swatches.surface,
                                borderColor: "var(--border-color)",
                              }}
                            />
                            <span
                              className="rounded-circle border"
                              style={{
                                width: 14,
                                height: 14,
                                marginLeft: -4,
                                background: swatches.accent,
                                borderColor: "var(--border-color)",
                              }}
                            />
                          </div>
                          <div>
                            <div className="fw-semibold" style={{ fontSize: "0.8rem" }}>
                              {option.label} ·{" "}
                              <span className="fw-normal" style={{ color: "var(--text-secondary)" }}>
                                {mode === "light" ? option.lightName : option.darkName}
                              </span>
                            </div>
                          </div>
                        </div>
                        {isSelected && (
                          <FaCheck size={12} style={{ color: "var(--accent)" }} />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Quick Reference Presets */}
                <div
                  className="text-uppercase fw-semibold mb-2"
                  style={{
                    fontSize: "0.68rem",
                    letterSpacing: "0.05em",
                    color: "var(--text-secondary)",
                  }}
                >
                  Reference Presets
                </div>
                <div className="d-flex flex-wrap gap-1">
                  {QUICK_PRESETS.map((preset) => {
                    const isMatch =
                      mode === preset.mode && palette === preset.palette;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset.mode, preset.palette)}
                        className={`pos-pill py-1 px-2 ${isMatch ? "active" : ""}`}
                        style={{ fontSize: "0.72rem" }}
                        title={preset.tag}
                      >
                        {preset.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Profile Dropdown */}
          <div className="position-relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
              className="pos-btn-icon d-flex align-items-center gap-2 px-2 py-1"
              style={{ height: 38, borderRadius: 999 }}
              aria-expanded={profileOpen}
              aria-label="Account menu"
            >
              <div
                className="rounded-circle d-flex align-items-center justify-content-center fw-bold"
                style={{
                  width: 26,
                  height: 26,
                  fontSize: "0.72rem",
                  background: "var(--accent)",
                  color: "var(--accent-contrast)",
                }}
              >
                {initials}
              </div>
              <span className="d-none d-sm-inline fw-medium" style={{ fontSize: "0.82rem" }}>
                {firstName}
              </span>
              <FaChevronDown
                size={10}
                className="d-none d-sm-inline me-1"
                style={{ color: "var(--text-secondary)" }}
              />
            </button>

            {profileOpen && (
              <div
                className="pos-surface position-absolute end-0 mt-2 p-2"
                style={{
                  width: 200,
                  zIndex: 1060,
                  boxShadow: "var(--shadow-md)",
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
                    Store Manager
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
          style={{ left: 12, color: "var(--text-secondary)" }}
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search dishes..."
          className="pos-input w-100 py-2 pe-3"
          style={{ paddingLeft: 34, fontSize: "0.84rem" }}
          aria-label="Search dishes"
        />
      </div>
    </header>
  );
}
