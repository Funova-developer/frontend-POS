"use client";

import {
  FaBuilding,
  FaCashRegister,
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
import { useAuth } from "../context/AuthContext";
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
  requiredAnyPerms?: string[];
}

export default function Sidebar({
  activePage,
  onSelectPage,
  mobileOpen,
  onCloseMobile,
  isPlatformRealm = false,
}: SidebarProps) {
  const { canAnywhere } = useAuth();
  const { prefs } = usePreferences();
  const collapsed = prefs.sidebarCollapsed;

  const navItems: NavItem[] = [
    {
      id: "dashboard",
      label: "Dashboard",
      icon: <FaThLarge size={15} />,
      group: "main",
    },
    {
      id: "pos",
      label: "Counter POS",
      icon: <FaCashRegister size={15} />,
      group: "main",
      requiredAnyPerms: [
        "order.create",
        "order.view",
        "table.operate",
        "bill.create",
        "payment.take",
        "shift.operate",
        "catalog.view",
      ],
    },
    {
      id: "users",
      label: "Staff Users",
      icon: <FaUsers size={15} />,
      group: "main",
      requiredAnyPerms: ["user.view", "user.manage"],
    },
    {
      id: "invites",
      label: "Invites",
      icon: <FaUserPlus size={15} />,
      group: "main",
      requiredAnyPerms: ["user.view", "user.manage"],
    },
    {
      id: "organization",
      label: "Organization",
      icon: <FaBuilding size={15} />,
      group: "main",
      requiredAnyPerms: [
        "org.manage",
        "role.view",
        "role.manage",
        "outlet.manage",
        "property.manage",
        "user.manage",
      ],
    },
    {
      id: "devices",
      label: "POS Devices",
      icon: <FaDesktop size={15} />,
      group: "main",
      requiredAnyPerms: ["device.view", "device.manage"],
    },
    {
      id: "security",
      label: "Security & Audit",
      icon: <FaShieldAlt size={15} />,
      group: "manage",
      requiredAnyPerms: ["audit.view", "session.view", "policy.manage"],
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
      requiredAnyPerms: ["policy.manage", "org.manage", "user.manage", "device.manage"],
    },
  ];

  const isNavItemVisible = (item: NavItem) => {
    if (item.platformOnly) return isPlatformRealm;
    if (item.requiredAnyPerms && item.requiredAnyPerms.length > 0) {
      return item.requiredAnyPerms.some((p) => canAnywhere(p));
    }
    return true;
  };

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
              background: "linear-gradient(135deg, #7c3aed 0%, #635bff 100%)",
              color: "#ffffff",
              boxShadow: "0 4px 12px rgba(99, 91, 255, 0.35)",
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
          .filter((item) => item.group === "main" && isNavItemVisible(item))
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
          .filter((item) => item.group === "manage" && isNavItemVisible(item))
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
