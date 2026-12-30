"use client";

import Link from "next/link";
import {
  FaBoxes, FaBuilding, FaCalendarCheck, FaClock, FaEnvelope, FaMotorcycle, FaChartBar, FaFileExport, FaMoneyCheckAlt, FaCashRegister, FaChair, FaCity, FaClipboardList, FaCog, FaDesktop, FaFileInvoiceDollar, FaGift,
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
  offers: <FaGift />, "qr-ordering": <FaQrcode />, cash: <FaMoneyBillWave />, "day-close": <FaCalendarCheck />, reports: <FaChartBar />, payments: <FaMoneyCheckAlt />, accounting: <FaFileExport />, messages: <FaEnvelope />, delivery: <FaMotorcycle />, "report-schedules": <FaClock />, expenses: <FaReceipt />, invoices: <FaFileInvoiceDollar />, stock: <FaBoxes />,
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

  const initials = (user?.name || "U").split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();

  const content = (isCollapsed: boolean) => (
    <div className="df-side">
      <div className={`df-side-brand ${isCollapsed ? "is-collapsed" : ""}`}>
        <BrandMark size={34} />
        {!isCollapsed && (
          <div className="text-nowrap">
            <div className="df-side-name">{BRAND_NAME}</div>
            <div className="df-side-tag">POS &amp; Management</div>
          </div>
        )}
        <button type="button" className="df-side-close d-lg-none" onClick={onCloseMobile} aria-label="Close navigation menu">
          <FaTimes size={16} />
        </button>
      </div>

      <nav className="df-side-nav fv-scroll-y" aria-label="Main">
        {sections.map((section, si) => (
          <div key={section.title} className="df-side-section">
            {isCollapsed ? (si > 0 ? <div className="df-side-rule" aria-hidden="true" /> : null) : <div className="df-side-label">{section.title}</div>}
            {section.items.map((id) => {
              const isActive = activePage === id;
              const blocked = locked && id !== "profile";
              return (
                <Link
                  key={id}
                  href={PAGE_PATH[id]}
                  title={isCollapsed ? PAGE_TITLE[id] : undefined}
                  aria-label={isCollapsed ? PAGE_TITLE[id] : undefined}
                  aria-current={isActive ? "page" : undefined}
                  aria-disabled={blocked ? true : undefined}
                  className={`df-nav ${isActive ? "is-active" : ""} ${isCollapsed ? "is-collapsed" : ""} ${blocked ? "is-blocked" : ""}`}
                  onClick={(e) => {
                    if (blocked) e.preventDefault();
                    else onCloseMobile();
                  }}
                >
                  <span className="df-nav-icon">{ICON[id]}</span>
                  {!isCollapsed && <span className="df-nav-text">{PAGE_TITLE[id]}</span>}
                  {id === "appearance" && hasUnseenNew && <span className="df-nav-dot" role="img" aria-label="New themes" title="New themes" />}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className={`df-side-foot ${isCollapsed ? "is-collapsed" : ""}`} title={isCollapsed ? `${user?.name ?? ""}` : undefined}>
        <div className="df-side-avatar" aria-hidden="true">{initials}</div>
        {!isCollapsed && (
          <div className="min-w-0">
            <div className="df-side-user text-truncate">{user?.name || "Signed in"}</div>
            <div className="df-side-status">
              <span className={`df-dot ${backendReachable ? "is-on" : "is-off"}`} aria-hidden="true" />
              {backendReachable ? "Connected" : "No connection"}
            </div>
          </div>
        )}
        {isCollapsed && <span className={`df-dot df-dot-corner ${backendReachable ? "is-on" : "is-off"}`} aria-label={backendReachable ? "Connected" : "No connection"} />}
      </div>
    </div>
  );

  return (
    <>
      <aside className="pos-sidebar d-none d-lg-block flex-shrink-0" style={{ width: collapsed ? 76 : 244 }}>
        <div className="sticky-top" style={{ height: "100vh" }}>{content(collapsed)}</div>
      </aside>

      {mobileOpen && (
        <div className="d-lg-none position-fixed top-0 start-0 w-100 h-100" style={{ zIndex: 1050 }}>
          <div className="position-absolute top-0 start-0 w-100 h-100" style={{ background: "rgba(0, 0, 0, 0.5)" }} onClick={onCloseMobile} />
          <aside className="pos-sidebar position-relative h-100" style={{ width: 272, zIndex: 1051 }}>{content(false)}</aside>
        </div>
      )}
    </>
  );
}
