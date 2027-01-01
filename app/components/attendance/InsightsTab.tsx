"use client";

import { useState } from "react";
import type { AttendanceApi } from "../../lib/api/attendanceApi";
import OverviewTab from "./OverviewTab";
import PunchesTab from "./PunchesTab";
import ReportsTab from "./ReportsTab";

export type InsightPart = "charts" | "download" | "punches";
const TEXT: Record<InsightPart, string> = { charts: "Charts", download: "Reports to download", punches: "Every punch" };
const INTRO: Record<InsightPart, string> = {
  charts: "How attendance is going: who comes, which days people miss.",
  download: "Take a report away as Excel, CSV or a printed page.",
  punches: "Every time someone punched. Remove a wrong one, or add one that was missed.",
};

/** The three "look back" screens in one place, so the owner has one tab instead of three. Each shows only if it is switched on and allowed. */
export default function InsightsTab({ api, refreshKey, today, outletName, parts, first, canMark, canManage, punching, hidden, onChanged }: {
  api: AttendanceApi; refreshKey: number; today: string; outletName: string; parts: InsightPart[]; first: InsightPart; canMark: boolean; canManage: boolean; punching: boolean; hidden: ReadonlySet<string>; onChanged: () => void;
}) {
  const [picked, setPicked] = useState<InsightPart>(first);
  const part = parts.includes(picked) ? picked : parts[0];
  return (
    <div className="d-flex flex-column gap-3">
      {parts.length > 1 && <div className="at-seg" role="group" aria-label="What to look at">{parts.map((p) => <button key={p} type="button" aria-pressed={part === p} onClick={() => setPicked(p)}>{TEXT[p]}</button>)}</div>}
      <p className="at-intro mb-0">{INTRO[part]}</p>
      {part === "charts" && <OverviewTab api={api} refreshKey={refreshKey} today={today} punching={punching} hidden={hidden} />}
      {part === "download" && <ReportsTab api={api} refreshKey={refreshKey} today={today} outletName={outletName} />}
      {part === "punches" && <PunchesTab api={api} refreshKey={refreshKey} canMark={canMark} canManage={canManage} hidden={hidden} onChanged={onChanged} />}
    </div>
  );
}
