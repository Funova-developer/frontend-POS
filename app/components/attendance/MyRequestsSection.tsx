"use client";

import { useCallback, useEffect, useState } from "react";
import { FaCalendarPlus, FaEdit } from "react-icons/fa";
import type { AttendanceApi, MyRequests } from "../../lib/api/attendanceApi";
import { balanceLine, LEAVE_KIND_TEXT, LEAVE_KINDS, rangeText, REQUEST_STATUS_TEXT, shortDay, STATUS_TEXT } from "../../lib/attendanceText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import StatusChip from "../ui/StatusChip";
import CorrectionDialog from "./CorrectionDialog";
import LeaveDialog from "./LeaveDialog";
import { errText } from "./shared";

/** For a staff member: his leave left this year, a way to ask for leave or say a day is wrong, and what he asked before. */
export default function MyRequestsSection({ api, today, refreshKey, requestsOn = true, onChanged }: { api: AttendanceApi; today: string; refreshKey: number; requestsOn?: boolean; onChanged: () => void }) {
  const { busy, run } = useAction();
  const [data, setData] = useState<MyRequests | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false); const [corrOpen, setCorrOpen] = useState(false);
  const [back, setBack] = useState<{ kind: "leave" | "correction"; id: string; text: string } | null>(null);
  const [backError, setBackError] = useState<string | null>(null);

  const load = useCallback(async () => { try { setData(await api.myRequests()); } catch { setData(null); } }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  if (!data || !data.linked) return null;

  const done = () => { onChanged(); void load(); };
  const takeBack = async (reason: string) => {
    if (!back) return;
    setBackError(null);
    const ok = await run(async () => { if (back.kind === "leave") await api.myLeaveCancel(back.id, reason); else await api.myCorrectionCancel(back.id, reason); return true; }, { silent: true, onError: setBackError, success: "Taken back" });
    if (ok) { setBack(null); done(); }
  };
  const rows = [
    ...data.leave.map((r) => ({ id: r.id, kind: "leave" as const, at: r.requested_at, status: r.status, title: `${LEAVE_KIND_TEXT[r.kind].title}, ${rangeText(r.from_date, r.to_date)}`, reason: r.reason, answer: r.decision_note, by: r.decided_by_name })),
    ...data.corrections.map((r) => ({ id: r.id, kind: "correction" as const, at: r.requested_at, status: r.status, title: `${shortDay(r.work_date)} should be ${STATUS_TEXT[r.wanted_status].title}`, reason: r.reason, answer: r.decision_note, by: r.decided_by_name })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);

  return (
    <section aria-label="Leave and corrections" className="d-flex flex-column gap-3">
      {data.balance && (
        <section className="at-pcard" aria-label="Leave this year">
          <h3>Your leave in {data.balance.year}</h3>
          <div className="at-meters">
            {LEAVE_KINDS.map((k) => { const b = data.balance!.kinds.find((x) => x.kind === k); if (!b) return null;
              const total = b.allowance ?? 0; const pct = total > 0 ? Math.min(100, (b.used / total) * 100) : 0; const wait = total > 0 ? Math.min(100 - pct, (b.pending / total) * 100) : 0;
              return (
                <div key={k} className="at-meter">
                  <span className="t">{LEAVE_KIND_TEXT[k].title}</span>
                  <b>{balanceLine(b)}</b>
                  {total > 0 && <span className="bar" aria-hidden="true"><i className="used" style={{ width: `${pct}%` }} /><i className="wait" style={{ width: `${wait}%` }} /></span>}
                </div>
              ); })}
          </div>
        </section>
      )}
      {requestsOn && (
        <div className="at-bigbtns">
          <button type="button" onClick={() => setLeaveOpen(true)}><FaCalendarPlus aria-hidden="true" /><span><b>Ask for leave</b><small>Tell your manager which days you will not come</small></span></button>
          <button type="button" onClick={() => setCorrOpen(true)}><FaEdit aria-hidden="true" /><span><b>My day is wrong</b><small>A day was marked wrong or a punch is missing</small></span></button>
        </div>
      )}
      {rows.length > 0 && (
        <div>
          <h3 className="at-h3 mb-2">What you asked</h3>
          <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
            {rows.map((r) => (
              <li key={`${r.kind}-${r.id}`} className="at-soft d-flex flex-column gap-1">
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2"><strong style={{ fontSize: "0.9rem" }}>{r.title}</strong><StatusChip tone={REQUEST_STATUS_TEXT[r.status].tone}>{REQUEST_STATUS_TEXT[r.status].title}</StatusChip></div>
                <div className="text-secondary" style={{ fontSize: "0.82rem" }}>{r.reason}</div>
                {r.status !== "pending" && r.status !== "cancelled" && <div style={{ fontSize: "0.82rem" }}>{r.by ?? "Your manager"}: {r.answer || (r.status === "approved" ? "Approved." : "Refused.")}</div>}
                {r.status === "pending" && <div><Button size="sm" variant="ghost" onClick={() => { setBackError(null); setBack({ kind: r.kind, id: r.id, text: r.title }); }}>Take back</Button></div>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {leaveOpen && <LeaveDialog today={today} balance={data.balance} onClose={() => setLeaveOpen(false)} onSend={async (v) => { try { await api.myLeave({ kind: v.kind, from_date: v.from_date, to_date: v.to_date, reason: v.reason }); done(); return null; } catch (e) { return errText(e); } }} />}
      {corrOpen && <CorrectionDialog today={today} onClose={() => setCorrOpen(false)} onSend={async (v) => { try { await api.myCorrection(v); done(); return null; } catch (e) { return errText(e); } }} />}
      <ConfirmDialog open={!!back} title="Take this request back?" description={back?.text ?? ""} confirmLabel="Take back" requireReason reasonSuggestions={["Asked by mistake", "Plans changed"]} submitting={busy} error={backError} onCancel={() => setBack(null)} onConfirm={(x) => void takeBack(x.reason ?? "")} />
    </section>
  );
}
