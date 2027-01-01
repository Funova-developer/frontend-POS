"use client";

import { useState } from "react";
import type { AttendanceApi, Settings } from "../../lib/api/attendanceApi";
import { HolidaysPanel, ShiftsPanel } from "./ListsPanel";
import { DevicesPanel, QrPanel } from "./QrDevicesPanel";
import SettingsPanel from "./SettingsPanel";

const PARTS = ["ways", "shifts", "holidays", "qr", "machines"] as const;
type Part = (typeof PARTS)[number];
const LABEL: Record<Part, string> = { ways: "Basics", shifts: "Shifts", holidays: "Holidays", qr: "QR code", machines: "Machines" };

/** Everything a manager sets once: how staff punch, shifts, holidays, the QR code and the machines. */
export default function SetupTab({ api, settings, outletName, canManage, canBusiness, canPayroll, onSettings, onChanged }: {
  api: AttendanceApi; settings: Settings; outletName: string; canManage: boolean; canBusiness: boolean; canPayroll: boolean; onSettings: (s: Settings) => void; onChanged: () => void;
}) {
  // QR and machines appear only when that way of punching is switched on.
  const parts = PARTS.filter((p) => (canManage || p === "ways" || p === "shifts" || p === "holidays") && (p !== "qr" || settings.allow_qr) && (p !== "machines" || settings.allow_device));
  const [picked, setPart] = useState<Part>("ways");
  const part = parts.includes(picked) ? picked : "ways";
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap gap-2" role="tablist" aria-label="Setup">
        {parts.map((p) => <button key={p} type="button" role="tab" aria-selected={part === p} className={`pos-pill ${part === p ? "active" : ""}`} onClick={() => setPart(p)}>{LABEL[p]}</button>)}
      </div>
      {part === "ways" && <SettingsPanel key={settings.revision} api={api} settings={settings} canManage={canManage} canPayroll={canPayroll} onSaved={onSettings} />}
      {part === "shifts" && <ShiftsPanel api={api} canManage={canManage} onChanged={onChanged} />}
      {part === "holidays" && <HolidaysPanel api={api} canManage={canManage} canBusiness={canBusiness} />}
      {part === "qr" && canManage && <QrPanel api={api} settings={settings} outletName={outletName} />}
      {part === "machines" && canManage && <DevicesPanel api={api} settings={settings} />}
    </div>
  );
}
