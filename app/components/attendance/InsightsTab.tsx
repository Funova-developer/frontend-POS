"use client";

import { useState } from "react";
import { FaChartPie, FaFingerprint, FaFileDownload } from "react-icons/fa";
import type { AttendanceApi } from "../../lib/api/attendanceApi";
import OverviewTab from "./OverviewTab";
import PunchesTab from "./PunchesTab";
import ReportsTab from "./ReportsTab";

export type InsightPart = "charts" | "download" | "punches";
const TEXT: Record<InsightPart, { title: string; help: string; icon: React.ReactNode }> = {
  charts: { title: "How it is going", help: "Rates, charts, who is regular, which days people miss", icon: <FaChartPie /> },
  download: { title: "Reports", help: "Take a report away as Excel, CSV or a printed page", icon: <FaFileDownload /> },
  punches: { title: "Every punch", help: "Remove a wrong punch, or add one that was missed", icon: <FaFingerprint /> },
};

/** The three "look back" screens in one place, so the owner has one tab instead of three. Each shows only if it is switched on and allowed. */
export default function InsightsTab({ api, refreshKey, today, outletName, parts, first, canMark, canManage, punching, hidden, onChanged }: {
  api: AttendanceApi; refreshKey: number; today: string; outletName: string; parts: InsightPart[]; first: InsightPart; canMark: boolean; canManage: boolean; punching: boolean; hidden: ReadonlySet<string>; onChanged: () => void;
}) {
  const [picked, setPicked] = useState<InsightPart>(first);
  const part = parts.includes(picked) ? picked : parts[0];
  return (
    <div className="d-flex flex-column gap-3">
      {parts.length > 1 && (
        <div className="at-tiles-nav" role="tablist" aria-label="What to look at">
          {parts.map((p) => (
            <button key={p} type="button" role="tab" aria-selected={part === p} className={part === p ? "on" : ""} onClick={() => setPicked(p)}>
              <span className="ico" aria-hidden="true">{TEXT[p].icon}</span><span><b>{TEXT[p].title}</b><small>{TEXT[p].help}</small></span>
            </button>
          ))}
        </div>
      )}
      {part === "charts" && <OverviewTab api={api} refreshKey={refreshKey} today={today} punching={punching} hidden={hidden} />}
      {part === "download" && <ReportsTab api={api} refreshKey={refreshKey} today={today} outletName={outletName} hidden={hidden} />}
      {part === "punches" && <PunchesTab api={api} refreshKey={refreshKey} canMark={canMark} canManage={canManage} hidden={hidden} onChanged={onChanged} />}
    </div>
  );
}
