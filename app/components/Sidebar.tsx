"use client";

import Link from "next/link";
import {
  FaBuilding,
  FaClipboardList,
  FaCity,
  FaSlidersH,
  FaCashRegister,
  FaChair,
  FaGift,
  FaQrcode,
  FaSyncAlt,
  FaBoxes,
  FaMoneyBillWave,
  FaPalette,
  FaReceipt,
  FaUserClock,
  FaFileInvoiceDollar,
  FaUserFriends,
  FaCog,
  FaUtensils,
  FaStore,
  FaDesktop,
  FaPrint,
  FaShieldAlt,
  FaThLarge,
  FaTimes,
  FaUser,
  FaUserShield,
  FaUsers,
  FaUserTag,
} from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { usePreferences } from "../context/PreferencesContext";
import { useTheme } from "../context/ThemeContext";
import { NavPageId, PAGE_PATH, PAGE_PERMS } from "../data/navData";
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
  locked = false,
  mobileOpen,
  onCloseMobile,
  isPlatformRealm = false,
}: SidebarProps) {
  const { canAnywhere } = useAuth();
  const { hasUnseenNew } = useTheme();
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
      requiredAnyPerms: PAGE_PERMS.pos,
    },
    {
      id: "users",
      label: "Staff",
      icon: <FaUsers size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.users,
    },
    {
      id: "organization",
      label: "Organization",
      icon: <FaBuilding size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.organization,
    },
    {
      id: "roles",
      label: "Roles & Access",
      icon: <FaUserTag size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.roles,
    },
    {
      id: "devices",
      label: "POS Devices",
      icon: <FaDesktop size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.devices,
    },
    {
      id: "menu",
      label: "Menu",
      icon: <FaUtensils size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.menu,
    },
    {
      id: "tables",
      label: "Tables",
      icon: <FaChair size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.tables,
    },
    {
      id: "customers",
      label: "Customers",
      icon: <FaUserFriends size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.customers,
    },
    {
      id: "offers",
      label: "Offers",
      icon: <FaGift size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.offers,
    },
    {
      id: "qr-ordering",
      label: "QR ordering",
      icon: <FaQrcode size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS["qr-ordering"],
    },
    {
      id: "kitchen",
      label: "Kitchen",
      icon: <FaUtensils size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.kitchen,
    },
    {
      id: "sync",
      label: "Offline and sync",
      icon: <FaSyncAlt size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.sync,
    },
    {
      id: "stock",
      label: "Stock",
      icon: <FaBoxes size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.stock,
    },
    {
      id: "cash",
      label: "Cash",
      icon: <FaMoneyBillWave size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.cash,
    },
    {
      id: "expenses",
      label: "Expenses",
      icon: <FaReceipt size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.expenses,
    },
    {
      id: "attendance",
      label: "Attendance",
      icon: <FaUserClock size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.attendance,
    },
    {
      id: "invoices",
      label: "GST invoices",
      icon: <FaFileInvoiceDollar size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.invoices,
    },
    {
      id: "outlet-settings",
      label: "Outlet settings",
      icon: <FaStore size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS["outlet-settings"],
    },
    {
      id: "printing",
      label: "Printing",
      icon: <FaPrint size={15} />,
      group: "main",
      requiredAnyPerms: PAGE_PERMS.printing,
    },
    {
      id: "security",
      label: "Security & Audit",
      icon: <FaShieldAlt size={15} />,
      group: "manage",
      requiredAnyPerms: PAGE_PERMS.security,
    },
    {
      id: "platform-users",
      label: "Platform Admins",
      icon: <FaUserShield size={15} />,
      group: "manage",
      platformOnly: true,
    },
    {
      id: "platform-businesses",
      label: "Businesses",
      icon: <FaCity size={15} />,
      group: "manage",
      platformOnly: true,
    },
    {
      id: "platform-audit",
      label: "Platform Audit",
      icon: <FaClipboardList size={15} />,
      group: "manage",
      platformOnly: true,
    },
    {
      id: "platform-rules",
      label: "Platform Rules",
      icon: <FaSlidersH size={15} />,
      group: "manage",
      platformOnly: true,
    },
    {
      id: "platform-themes",
      label: "Platform Themes",
      icon: <FaPalette size={15} />,
      group: "manage",
      platformOnly: true,
    },
    {
      id: "appearance",
      label: "Appearance",
      icon: <FaPalette size={15} />,
      group: "manage",
      requiredAnyPerms: PAGE_PERMS.appearance,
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
      requiredAnyPerms: PAGE_PERMS.settings,
    },
  ];

  const isNavItemVisible = (item: NavItem) => {
    if (item.platformOnly) return isPlatformRealm;
    if (item.requiredAnyPerms && item.requiredAnyPerms.length > 0) {
      return item.requiredAnyPerms.some((p) => canAnywhere(p));
    }
    return true;
  };


  const renderSidebarContent = (isCollapsed: boolean) => (
    <div className="d-flex flex-column p-3" style={{ minHeight: "100%" }}>
      {/* Brand + Collapse Toggle */}
      <div
        className={`d-flex align-items-center ${isCollapsed ? "justify-content-center" : "justify-content-between"
          } mb-4`}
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
            <Link
              key={item.id}
              href={PAGE_PATH[item.id]}
              title={isCollapsed ? item.label : undefined}
              aria-current={activePage === item.id ? "page" : undefined}
              aria-disabled={locked && item.id !== "profile" ? true : undefined}
              className={`pos-nav-btn ${activePage === item.id ? "active" : ""} ${isCollapsed ? "justify-content-center px-2" : ""} ${locked && item.id !== "profile" ? "opacity-50" : ""}`}
              style={{ textDecoration: "none" }}
              onClick={(e) => {
                if (locked && item.id !== "profile") e.preventDefault();
                else onCloseMobile();
              }}
            >
              <span className="d-flex align-items-center gap-2">
                {item.icon}
                {!isCollapsed && <span>{item.label}</span>}
              </span>
            </Link>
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
            <Link
              key={item.id}
              href={PAGE_PATH[item.id]}
              title={isCollapsed ? item.label : undefined}
              aria-current={activePage === item.id ? "page" : undefined}
              aria-disabled={locked && item.id !== "profile" ? true : undefined}
              className={`pos-nav-btn ${activePage === item.id ? "active" : ""} ${isCollapsed ? "justify-content-center px-2" : ""} ${locked && item.id !== "profile" ? "opacity-50" : ""}`}
              style={{ textDecoration: "none" }}
              onClick={(e) => {
                if (locked && item.id !== "profile") e.preventDefault();
                else onCloseMobile();
              }}
            >
              <span className="d-flex align-items-center gap-2">
                {item.icon}
                {!isCollapsed && <span>{item.label}</span>}
                {item.id === "appearance" && hasUnseenNew && (
                  <span
                    role="img"
                    aria-label="New themes"
                    title="New themes"
                    style={{ width: 8, height: 8, borderRadius: 999, background: "var(--nav-bar)", display: "inline-block", marginLeft: isCollapsed ? -6 : 2, marginTop: isCollapsed ? -10 : 0 }}
                  />
                )}
              </span>
            </Link>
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
        <div className="sticky-top" style={{ height: "100vh", overflowY: "auto", overscrollBehavior: "contain" }}>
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
            style={{ width: 256, zIndex: 1051, overflowY: "auto" }}
          >
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}
    </>
  );
}
