"use client";

import Link from "next/link";
import {
  FaBoxes, FaBuilding, FaCashRegister, FaChair, FaCity, FaClipboardList, FaCog, FaDesktop, FaFileInvoiceDollar, FaGift,
  FaMoneyBillWave, FaPalette, FaPrint, FaQrcode, FaReceipt, FaShieldAlt, FaSlidersH, FaStore, FaSyncAlt, FaThLarge, FaTimes,
  FaUser, FaUserClock, FaUserFriends, FaUserShield, FaUsers, FaUserTag, FaUtensils, FaFire,
} from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { usePreferences } from "../context/PreferencesContext";
import { useTheme } from "../context/ThemeContext";
import { NAV_SECTIONS, NavPageId, PAGE_PATH, PAGE_PERMS, PAGE_TITLE } from "../data/navData";
import BrandMark from "./ui/BrandMark";
import { BRAND_NAME } from "../lib/brand";

interface SidebarProps {
  activePage: NavPageId | null;
  /** True while a forced step (like changing a PIN) must be finished first. */
  locked?: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  isPlatformRealm?: boolean;
}

const ICON: Partial<Record<NavPageId, React.ReactNode>> = {
  dashboard: <FaThLarge />, pos: <FaCashRegister />, kitchen: <FaFire />, tables: <FaChair />, menu: <FaUtensils />, customers: <FaUserFriends />,
  offers: <FaGift />, "qr-ordering": <FaQrcode />, cash: <FaMoneyBillWave />, expenses: <FaReceipt />, invoices: <FaFileInvoiceDollar />, stock: <FaBoxes />,
  users: <FaUsers />, roles: <FaUserTag />, attendance: <FaUserClock />, organization: <FaBuilding />, "outlet-settings": <FaStore />, printing: <FaPrint />,
  devices: <FaDesktop />, sync: <FaSyncAlt />, "platform-businesses": <FaCity />, "platform-users": <FaUserShield />, "platform-rules": <FaSlidersH />,
  "platform-themes": <FaPalette />, "platform-audit": <FaClipboardList />, security: <FaShieldAlt />, appearance: <FaPalette />, profile: <FaUser />, settings: <FaCog />,
};

export default function Sidebar({ activePage, locked = false, mobileOpen, onCloseMobile, isPlatformRealm = false }: SidebarProps) {
  const { canAnywhere, user, backendReachable } = useAuth();
  const { hasUnseenNew } = useTheme();
  const { prefs } = usePreferences();
  const collapsed = prefs.sidebarCollapsed;

  const visible = (id: NavPageId, platformOnly?: boolean) => {
    if (platformOnly) return isPlatformRealm;
    const needs = PAGE_PERMS[id];
    return !needs || needs.length === 0 || needs.some((p) => canAnywhere(p));
  };

  const sections = NAV_SECTIONS
    .filter((s) => (s.platformOnly ? isPlatformRealm : true))
    // A platform admin works on businesses, not on one outlet's counter, so the daily-work groups are hidden for them.
    .filter((s) => !(isPlatformRealm && ["Daily work", "Money and stock", "People", "Set up"].includes(s.title)))
    .map((s) => ({ ...s, items: s.items.filter((id) => visible(id, s.platformOnly)) }))
    .filter((s) => s.items.length > 0);


  const renderSidebarContent = (isCollapsed: boolean) => (
    <div className="d-flex flex-column h-100">
      {/* Brand + Collapse Toggle (fixed at top) */}
      <div
        className={`d-flex align-items-center flex-shrink-0 px-3 pt-3 pb-3 border-bottom ${isCollapsed ? "justify-content-center" : "justify-content-between"
          }`}
        style={{ borderColor: "var(--sidebar-border)" }}
      >
        <div className="d-flex align-items-center gap-2 overflow-hidden">
          <BrandMark size={34} />
          {!isCollapsed && (
            <div className="text-nowrap">
              <div className="fw-bold lh-1" style={{ fontSize: "1rem" }}>
                {BRAND_NAME}
              </div>
              <div
                className="mt-1"
                style={{
                  fontSize: "0.68rem",
                  color: "var(--text-sidebar-muted)",
                }}
              >
                POS &amp; Management
              </div>
            </div>
          )}
        </div>

        {/* Mobile Close Button */}
        <button
          type="button"
          className="btn btn-sm d-lg-none border-0 p-1"
          style={{ color: "var(--text-sidebar)" }}
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
        >
          <FaTimes size={18} />
        </button>
      </div>

      {/* Scrollable Navigation + Status Card */}
      <div
        className="flex-grow-1 overflow-y-auto px-3 py-3 d-flex flex-column"
        style={{ overscrollBehavior: "contain" }}
      >
        {sections.map((section) => (
          <div key={section.title} className="mb-3">
            {!isCollapsed && (
              <div
                className="text-uppercase fw-semibold px-2 mb-2"
                style={{
                  fontSize: "0.68rem",
                  letterSpacing: "0.06em",
                  color: "var(--text-sidebar-muted)",
                }}
              >
                {section.title}
              </div>
            )}
            <nav className="d-flex flex-column gap-1">
              {section.items.map((id) => {
                const label = PAGE_TITLE[id] ?? id;
                const badge = id === "appearance" && hasUnseenNew ? "New" : null;
                return (
                  <Link
                    key={id}
                    href={PAGE_PATH[id]}
                    title={isCollapsed ? label : undefined}
                    aria-current={activePage === id ? "page" : undefined}
                    aria-disabled={locked && id !== "profile" ? true : undefined}
                    className={`pos-nav-btn ${activePage === id ? "active" : ""} ${isCollapsed ? "justify-content-center px-2" : ""} ${locked && id !== "profile" ? "opacity-50" : ""}`}
                    style={{ textDecoration: "none" }}
                    onClick={(e) => {
                      if (locked && id !== "profile") e.preventDefault();
                      else onCloseMobile();
                    }}
                  >
                    <span className="d-flex align-items-center gap-2 min-w-0">
                      {ICON[id] ?? <FaThLarge />}
                      {!isCollapsed && <span className="text-truncate">{label}</span>}
                    </span>
                    {!isCollapsed && badge && (
                      <span className="badge rounded-pill" style={{ fontSize: "0.65rem", background: "rgba(255,255,255,0.2)", color: "#fff" }}>
                        {badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}

        {/* Live Status Card */}
        {!isCollapsed && (
          <div
            className="p-3 rounded-3 mt-auto"
            style={{
              background: "rgba(255, 255, 255, 0.08)",
              border: "1px solid rgba(255, 255, 255, 0.14)",
            }}
          >
            <div className="d-flex align-items-center gap-2 mb-1">
              <span
                className="rounded-circle d-inline-block"
                style={{ width: 8, height: 8, background: backendReachable ? "#4ade80" : "#f87171" }}
              />
              <span className="fw-semibold" style={{ fontSize: "0.8rem" }}>
                {backendReachable ? "Service Connected" : "Offline"}
              </span>
            </div>
            <div style={{ fontSize: "0.71rem", color: "var(--text-sidebar-muted)" }}>
              {user?.realm === "platform" ? "Platform Console" : "Outlet-Managed Session"}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside
        className="pos-sidebar d-none d-lg-block flex-shrink-0"
        style={{ width: collapsed ? 72 : 268, minHeight: "100vh" }}
      >
        <div className="sticky-top" style={{ height: "100vh", overflow: "hidden" }}>
          {renderSidebarContent(collapsed)}
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="d-lg-none position-fixed top-0 start-0 w-100 h-100"
          style={{ zIndex: 1050 }}
        >
          <div
            className="position-absolute top-0 start-0 w-100 h-100"
            style={{ background: "rgba(0, 0, 0, 0.45)" }}
            onClick={onCloseMobile}
          />
          <aside
            className="pos-sidebar position-relative h-100 overflow-hidden"
            style={{ width: 280, zIndex: 1051 }}
          >
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}
    </>
  );
}
