"use client";

import {
  FaBuilding,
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
import { NavPageId } from "../data/navData";
import { API_BASE_URL } from "../lib/apiClient";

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

  const renderSidebarContent = () => (
    <div className="d-flex flex-column h-100 p-3">
      {/* Brand */}
      <div className="d-flex align-items-center justify-content-between mb-4 px-1">
        <div className="d-flex align-items-center gap-2">
          <div
            className="d-flex align-items-center justify-content-center rounded-3"
            style={{
              width: 34,
              height: 34,
              background: "var(--btn-primary-bg)",
              color: "var(--btn-primary-text)",
            }}
          >
            <FaUtensils size={15} />
          </div>
          <div>
            <div className="fw-bold lh-1" style={{ fontSize: "1rem" }}>
              FoodPilot
            </div>
            <div
              className="mt-1"
              style={{
                fontSize: "0.68rem",
                color: "var(--text-sidebar-muted)",
              }}
            >
              Identity &amp; POS Console
            </div>
          </div>
        </div>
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

      {/* Main Nav */}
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
      <nav className="d-flex flex-column gap-1 mb-4">
        {navItems
          .filter((item) => item.group === "main")
          .map((item) => (
            <button
              key={item.id}
              type="button"
              className={`pos-nav-btn ${activePage === item.id ? "active" : ""}`}
              onClick={() => handleSelect(item.id)}
            >
              <span className="d-flex align-items-center gap-2">
                {item.icon}
                <span>{item.label}</span>
              </span>
            </button>
          ))}
      </nav>

      {/* Governance & Account Nav */}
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
      <nav className="d-flex flex-column gap-1 mb-auto">
        {navItems
          .filter((item) => item.group === "manage" && (!item.platformOnly || isPlatformRealm))
          .map((item) => (
            <button
              key={item.id}
              type="button"
              className={`pos-nav-btn ${activePage === item.id ? "active" : ""}`}
              onClick={() => handleSelect(item.id)}
            >
              <span className="d-flex align-items-center gap-2">
                {item.icon}
                <span>{item.label}</span>
              </span>
            </button>
          ))}
      </nav>

      {/* Live API Gateway Card */}
      <div
        className="p-3 rounded-3 mt-3"
        style={{
          background: "var(--accent-soft)",
          border: "1px solid color-mix(in srgb, var(--accent) 20%, transparent)",
        }}
      >
        <div className="d-flex align-items-center gap-2 mb-1">
          <span
            className="rounded-circle d-inline-block"
            style={{ width: 8, height: 8, background: "#22c55e" }}
          />
          <span className="fw-semibold" style={{ fontSize: "0.8rem" }}>
            Gateway Connected
          </span>
        </div>
        <div
          className="text-truncate"
          style={{
            fontSize: "0.71rem",
            color: "var(--text-sidebar-muted)",
          }}
          title={API_BASE_URL}
        >
          {API_BASE_URL}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className="pos-sidebar d-none d-lg-block flex-shrink-0"
        style={{ width: 236, minHeight: "100vh" }}
      >
        <div className="sticky-top" style={{ height: "100vh" }}>
          {renderSidebarContent()}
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
            {renderSidebarContent()}
          </aside>
        </div>
      )}
    </>
  );
}
