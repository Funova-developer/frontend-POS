"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaFileCsv, FaFileExcel, FaPrint } from "react-icons/fa";
import type { AttendanceApi, Summary } from "../../lib/api/attendanceApi";
import { minutesText } from "../../lib/attendanceText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import RangePicker, { type Range } from "./RangePicker";
import { errText, Note, saveBlob } from "./shared";

type Kind = "summary" | "daywise";
const KIND_TEXT: Record<Kind, { title: string; help: string }> = {
  summary: { title: "Summary", help: "One line for each person with the totals." },
  daywise: { title: "Day-wise", help: "One line for each person for each day: status, in, out, hours." },
};
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** Reports to read here and to take away: Excel, CSV, or a printed page (save it as PDF from the print window). */
export default function ReportsTab({ api, refreshKey, today, outletName, hidden }: { api: AttendanceApi; refreshKey: number; today: string; outletName: string; hidden: ReadonlySet<string> }) {
  const { busy, run } = useAction();
  const [range, setRange] = useState<Range>({ from: `${today.slice(0, 7)}-01`, to: today });
  const [kind, setKind] = useState<Kind>("summary");
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setData(await api.summary(range.from, range.to)); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, range]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  const people = useMemo(() => (data?.people ?? []).filter((p) => !hidden.has(p.employee_id)), [data, hidden]);
  const download = (format: "xlsx" | "csv") => run(() => api.reportFile({ ...range, kind, format }), { errorTitle: "Could not download" }).then((r) => { if (r) saveBlob(r.blob, r.filename || `attendance-${kind}.${format}`); });
  const print = () => {
    if (!data || people.length === 0) return;
    const w = window.open("", "_blank");
    if (!w) return;
    const rows = people.map((p) => { const t = p.totals; return `<tr><td>${esc(p.code)}</td><td>${esc(p.name)}</td><td>${t.present}</td><td>${t.half_day}</td><td>${t.absent}</td><td>${t.leave_paid + t.leave_sick + t.leave_casual + t.leave_unpaid}</td><td>${t.late_count}</td><td>${esc(minutesText(t.overtime_minutes))}</td><td>${t.payable_days}</td></tr>`; }).join("");
    w.document.write(`<!doctype html><title>Attendance ${esc(range.from)} to ${esc(range.to)}</title><style>body{font:13px system-ui,sans-serif;margin:24px;color:#14201b}h1{font-size:18px;margin:0}p{color:#5b6b63;margin:4px 0 16px}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #dde3dc;padding:7px 8px;text-align:left}th{background:#e3f4ec}</style><h1>${esc(outletName)}: attendance</h1><p>${esc(range.from)} to ${esc(range.to)}</p><table><tr><th>Code</th><th>Name</th><th>Present</th><th>Half days</th><th>Absent</th><th>Leave</th><th>Late</th><th>Overtime</th><th>Payable days</th></tr>${rows}</table>`);
    w.document.close(); w.focus(); w.print();
  };

  return (
    <div className="d-flex flex-column gap-3">
      <div className="at-tools"><div className="at-field"><span className="at-lbl">Period</span><RangePicker today={today} value={range} onChange={(r) => { setData(null); setRange(r); }} /></div></div>
      <div className="at-kinds" role="radiogroup" aria-label="Kind of report">
        {(Object.keys(KIND_TEXT) as Kind[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>
            <b>{KIND_TEXT[k].title}</b><small>{KIND_TEXT[k].help}</small>
          </button>
        ))}
      </div>
      <div className="d-flex flex-wrap align-items-center gap-2">
        <span className="fw-semibold me-auto">Take it away</span>
        <Button variant="secondary" leftIcon={<FaPrint />} onClick={print} disabled={!data || people.length === 0}>Print or PDF</Button>
        <Button variant="secondary" leftIcon={<FaFileCsv />} onClick={() => void download("csv")} disabled={busy}>CSV</Button>
        <Button leftIcon={<FaFileExcel />} onClick={() => void download("xlsx")} loading={busy}>Excel</Button>
      </div>
      {kind === "daywise" && <Note tone="info">The day-wise report is in the downloaded file. The table below always shows the totals.</Note>}
      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : !data ? <LoadingState label="Preparing the report..." /> : people.length === 0 ? (
        <EmptyState title="Nobody in this period" description="Pick other dates or add staff first." />
      ) : (
        <div className="at-tbl table-responsive">
          <table className="pos-table w-100 at-table">
            <thead><tr><th>Person</th><th className="text-end">Present</th><th className="text-end">Half</th><th className="text-end">Absent</th><th className="text-end">Leave</th><th className="text-end">Late</th><th className="text-end">Overtime</th><th className="text-end">Payable days</th></tr></thead>
            <tbody>
              {people.map((p) => { const t = p.totals; return (
                <tr key={p.employee_id}>
                  <td><div className="fw-semibold">{p.name}</div><div className="text-secondary" style={{ fontSize: "0.76rem" }}>{p.code}{p.designation ? ` · ${p.designation}` : ""}</div></td>
                  <td className="text-end at-num">{t.present + t.on_duty}</td><td className="text-end at-num">{t.half_day}</td>
                  <td className="text-end at-num" style={{ color: t.absent ? "var(--fv-red)" : undefined, fontWeight: t.absent ? 700 : undefined }}>{t.absent}</td>
                  <td className="text-end at-num">{t.leave_paid + t.leave_sick + t.leave_casual + t.leave_unpaid}</td>
                  <td className="text-end at-num">{t.late_count}</td><td className="text-end at-num">{t.overtime_minutes ? minutesText(t.overtime_minutes) : "-"}</td><td className="text-end at-num fw-bold">{t.payable_days}</td>
                </tr>
              ); })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
