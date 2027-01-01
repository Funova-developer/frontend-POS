"use client";

import type { ReactNode } from "react";
import { FaAddressBook, FaChair, FaChartBar, FaCog, FaDesktop, FaReceipt, FaRupeeSign, FaUsers, FaUtensils } from "react-icons/fa";
import type { PermissionGroup } from "../lib/permissionText";
import "../roles.css";

/** One colour and one icon per group of permissions, so the same group looks the same everywhere on the page. */
export const GROUP_LOOK: Record<string, { color: string; icon: ReactNode }> = {
  orders: { color: "#16a34a", icon: <FaReceipt size={13} /> },
  money: { color: "#d97706", icon: <FaRupeeSign size={13} /> },
  floor: { color: "#0d9488", icon: <FaChair size={13} /> },
  menu: { color: "#ea580c", icon: <FaUtensils size={13} /> },
  customers: { color: "#db2777", icon: <FaAddressBook size={13} /> },
  reports: { color: "#2563eb", icon: <FaChartBar size={13} /> },
  staff: { color: "#7c3aed", icon: <FaUsers size={13} /> },
  setup: { color: "#475569", icon: <FaCog size={13} /> },
  devices: { color: "#4f46e5", icon: <FaDesktop size={13} /> },
  other: { color: "#64748b", icon: <FaCog size={13} /> },
};
export const lookOf = (id: string) => GROUP_LOOK[id] ?? GROUP_LOOK.other;

/** Small round icon in the colour of a group. */
export function GroupIcon({ id }: { id: string }) {
  const l = lookOf(id);
  return <span className="rl-gico" style={{ "--g": l.color } as React.CSSProperties} aria-hidden>{l.icon}</span>;
}

/**
 * "Access at a glance": one tile per group with how much of it is switched on. Tiles are buttons that jump to the group.
 * `isOn` says whether a permission counts as allowed.
 */
export default function PermGlance({ groups, isOn, onPick }: { groups: PermissionGroup[]; isOn: (key: string) => boolean; onPick?: (id: string) => void }) {
  return (
    <div className="rl-glance" role="list" aria-label="Access at a glance">
      {groups.map((g) => {
        const total = g.items.length;
        const on = g.items.filter((i) => isOn(i.key)).length;
        const l = lookOf(g.id);
        return (
          <button key={g.id} type="button" role="listitem" className={`rl-tile ${on === 0 ? "off" : ""}`} style={{ "--g": l.color } as React.CSSProperties} onClick={() => onPick?.(g.id)} aria-label={`${g.title}: ${on} of ${total} allowed`}>
            <span className="rl-tile-top">
              <span className="rl-gico">{l.icon}</span>
              <span className="rl-tile-n"><b>{on}</b>/{total}</span>
            </span>
            <span className="rl-tile-name">{g.title}</span>
            <span className="rl-tile-bar" aria-hidden><i style={{ width: `${total ? (on / total) * 100 : 0}%` }} /></span>
          </button>
        );
      })}
    </div>
  );
}
