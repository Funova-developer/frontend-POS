"use client";

import {
  FaBuilding,
  FaChevronLeft,
  FaChevronRight,
  FaCog,
  FaDesktop,
  FaShieldAlt,
  FaThLarge,
  FaTimes,
  FaUser,
  FaUserPlus,
  FaUserShield,
  FaUsers,
  FaUtensils,
} from "react-icons/fa";
import { usePreferences } from "../context/PreferencesContext";
import { NavPageId } from "../data/navData";

interface SidebarProps {
  activePage: NavPageId;
  onSelectPage: (page: NavPageId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  isPlatformRealm?: boolean;
}

interface NavItem {
  id: NavPageId;
  label: string;
  icon: React.ReactNode;
  group: "main" | "manage";
  platformOnly?: boolean;
}

export default function Sidebar({
  activePage,
  onSelectPage,
  mobileOpen,
  onCloseMobile,
  isPlatformRealm = false,
}: SidebarProps) {
  const { prefs, toggleSidebar } = usePreferences();
  const collapsed = prefs.sidebarCollapsed;

  const navItems: NavItem[] = [
    {
      id: "dashboard",
      label: "Dashboard",
      icon: <FaThLarge size={15} />,
      group: "main",
    },
    {
      id: "users",
      label: "Staff Users",
      icon: <FaUsers size={15} />,
      group: "main",
    },
    {
      id: "invites",
      label: "Invites",
      icon: <FaUserPlus size={15} />,
      group: "main",
    },
    {
      id: "organization",
      label: "Organization",
      icon: <FaBuilding size={15} />,
      group: "main",
    },
    {
      id: "devices",
      label: "POS Devices",
      icon: <FaDesktop size={15} />,
      group: "main",
    },
    {
      id: "security",
      label: "Security & Audit",
      icon: <FaShieldAlt size={15} />,
      group: "manage",
    },
    {
      id: "platform-users",
      label: "Platform Admins",
      icon: <FaUserShield size={15} />,
      group: "manage",
      platformOnly: true,
    },
    {
      id: "profile",
      label: "Profile",
      icon: <FaUser size={15} />,
      group: "manage",
    },
    {
      id: "settings",
      label: "Settings",
      icon: <FaCog size={15} />,
      group: "manage",
    },
  ];

  const handleSelect = (id: NavPageId) => {
    onSelectPage(id);
    onCloseMobile();
  };

  const renderSidebarContent = (isCollapsed: boolean) => (
    <div className="d-flex flex-column h-100 p-3">
      {/* Brand + Collapse Toggle */}
      <div
        className={`d-flex align-items-center ${isCollapsed ? "justify-content-center" : "justify-content-between"
          } mb-4`}
      >
        <div className="d-flex align-items-center gap-2 overflow-hidden">
          <div
            className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
            style={{
              width: 34,
              height: 34,
              background: "#f5a623",
              color: "#11221b",
            }}
          >
            <FaUtensils size={15} />
          </div>
          {!isCollapsed && (
            <div className="text-nowrap">
              <div className="fw-bold lh-1" style={{ fontSize: "1rem" }}>
                DineFlow
              </div>
              <div
                className="mt-1"
                style={{
                  fontSize: "0.68rem",
                  color: "var(--text-sidebar-muted)",
                }}
              >
                Captain &amp; Identity
              </div>
            </div>
          )}
        </div>

        {/* Desktop Collapse Button */}
        {!isCollapsed && (
          <button
            type="button"
            onClick={toggleSidebar}
            className="btn btn-sm d-none d-lg-flex align-items-center justify-content-center rounded-2 border-0 p-1"
            style={{
              color: "var(--text-sidebar-muted)",
              background: "rgba(255,255,255,0.08)",
              width: 26,
              height: 26,
            }}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <FaChevronLeft size={11} />
          </button>
        )}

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

      {isCollapsed && (
        <button
          type="button"
          onClick={toggleSidebar}
          className="btn btn-sm d-none d-lg-flex align-items-center justify-content-center rounded-2 border-0 mb-3 mx-auto"
          style={{
            color: "var(--text-sidebar-muted)",
            background: "rgba(255,255,255,0.08)",
            width: 34,
            height: 30,
          }}
          title="Expand sidebar"
          aria-label="Expand sidebar"
        >
          <FaChevronRight size={11} />
        </button>
      )}

      {/* Main Nav */}
      {!isCollapsed && (
        <div
          className="text-uppercase fw-semibold px-2 mb-2"
          style={{
            fontSize: "0.68rem",
            letterSpacing: "0.06em",
            color: "var(--text-sidebar-muted)",
          }}
        >
          Workspace
        </div>
      )}
      <nav className="d-flex flex-column gap-1 mb-4">
        {navItems
          .filter((item) => item.group === "main")
          .map((item) => (
            <button
              key={item.id}
              type="button"
              title={isCollapsed ? item.label : undefined}
              className={`pos-nav-btn ${activePage === item.id ? "active" : ""} ${isCollapsed ? "justify-content-center px-2" : ""
                }`}
              onClick={() => handleSelect(item.id)}
            >
              <span className="d-flex align-items-center gap-2">
                {item.icon}
                {!isCollapsed && <span>{item.label}</span>}
              </span>
            </button>
          ))}
      </nav>

      {/* Governance & Account Nav */}
      {!isCollapsed && (
        <div
          className="text-uppercase fw-semibold px-2 mb-2"
          style={{
            fontSize: "0.68rem",
            letterSpacing: "0.06em",
            color: "var(--text-sidebar-muted)",
          }}
        >
          Governance
        </div>
      )}
      <nav className="d-flex flex-column gap-1 mb-auto">
        {navItems
          .filter(
            (item) =>
              item.group === "manage" && (!item.platformOnly || isPlatformRealm)
          )
          .map((item) => (
            <button
              key={item.id}
              type="button"
              title={isCollapsed ? item.label : undefined}
              className={`pos-nav-btn ${activePage === item.id ? "active" : ""} ${isCollapsed ? "justify-content-center px-2" : ""
                }`}
              onClick={() => handleSelect(item.id)}
            >
              <span className="d-flex align-items-center gap-2">
                {item.icon}
                {!isCollapsed && <span>{item.label}</span>}
              </span>
            </button>
          ))}
      </nav>

      {/* Live Status Card */}
      {!isCollapsed && (
        <div
          className="p-3 rounded-3 mt-3"
          style={{
            background: "rgba(255, 255, 255, 0.08)",
            border: "1px solid rgba(255, 255, 255, 0.14)",
          }}
        >
          <div className="d-flex align-items-center gap-2 mb-1">
            <span
              className="rounded-circle d-inline-block"
              style={{ width: 8, height: 8, background: "#4ade80" }}
            />
            <span className="fw-semibold" style={{ fontSize: "0.8rem" }}>
              Service Connected
            </span>
          </div>
          <div style={{ fontSize: "0.71rem", color: "var(--text-sidebar-muted)" }}>
            Outlet-Managed Session
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside
        className="pos-sidebar d-none d-lg-block flex-shrink-0"
        style={{ width: collapsed ? 72 : 232, minHeight: "100vh" }}
      >
        <div className="sticky-top" style={{ height: "100vh" }}>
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
            className="pos-sidebar position-relative h-100"
            style={{ width: 256, zIndex: 1051 }}
          >
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}
    </>
  );
}
