"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FaChevronLeft, FaChevronRight, FaExternalLinkAlt } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { makeAttendanceApi, type LeaveBalance, type PersonTotals, type Register, type Staff } from "../../lib/api/attendanceApi";
import { ApiError } from "../../lib/apiClient";
import { addMonths, monthLabel, monthOf } from "../../lib/attendanceText";
import Select from "../ui/Select";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import AttendancePicture from "./AttendancePicture";
import type { StaffCtx } from "./shared";

/** The person's attendance for one month: numbers, a calendar in colours, hours worked each day and leave left. */
export default function AttendanceTab({ ctx }: { ctx: StaffCtx }) {
  const { user, outlets } = ctx;
  const { can } = useAuth();

  // Outlets where this person works (or all outlets for somebody with a role for the whole business), limited to those the viewer may look at.
  const outletChoices = useMemo(() => {
    const lines = (user.assignments ?? user.roles ?? []) as Array<string | { scope_type?: string; scope_id?: string | null }>;
    const assigned = new Set(lines.flatMap((a) => (typeof a !== "string" && a.scope_type === "outlet" && a.scope_id ? [String(a.scope_id)] : [])));
    const pool = assigned.size > 0 ? outlets.filter((o) => assigned.has(o.id)) : outlets;
    return pool.filter((o) => can("attendance.view", o.id));
  }, [user.assignments, user.roles, outlets, can]);

  const [outletId, setOutletId] = useState("");
  const [month, setMonth] = useState(() => monthOf(new Date().toLocaleDateString("en-CA")));
  const chosen = outletId && outletChoices.some((o) => o.id === outletId) ? outletId : outletChoices[0]?.id ?? "";

  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [employee, setEmployee] = useState<Staff | null>(null);
  const [register, setRegister] = useState<Register | null>(null);
  const [balance, setBalance] = useState<LeaveBalance | null>(null);

  const load = useCallback(async () => {
    if (!chosen) return;
    setState("loading");
    try {
      const api = makeAttendanceApi(chosen);
      let emp = (await api.staff({ status: "all", q: user.name, limit: 100 })).data.find((s) => s.user_id === user.id) ?? null;
      if (!emp) emp = (await api.staff({ status: "all", limit: 100 })).data.find((s) => s.user_id === user.id) ?? null;
      setEmployee(emp);
      if (emp) {
        const [reg, bal] = await Promise.all([api.register(month, "all"), api.balance(emp.id).catch(() => null)]);
        setRegister(reg);
        setBalance(bal);
      } else {
        setRegister(null);
        setBalance(null);
      }
      setState("ready");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load the attendance.");
      setState("error");
    }
  }, [chosen, month, user.id, user.name]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  if (outletChoices.length === 0) {
    return <EmptyState title="Attendance is not available here" description="You need permission to see attendance at the outlet where this person works." />;
  }

  const person: (PersonTotals & { cells: Register["people"][number]["cells"] }) | null = register?.people.find((p) => p.employee_id === employee?.id) ?? null;

  return (
    <div className="sp-att">
      <div className="sp-att-bar">
        <div className="sp-month" role="group" aria-label="Month">
          <button type="button" onClick={() => setMonth((m) => addMonths(m, -1))} aria-label="Previous month"><FaChevronLeft size={11} /></button>
          <strong>{monthLabel(month)}</strong>
          <button type="button" onClick={() => setMonth((m) => addMonths(m, 1))} aria-label="Next month"><FaChevronRight size={11} /></button>
        </div>
        {outletChoices.length > 1 && (
          <div style={{ minWidth: 220 }}>
            <Select value={chosen} onValueChange={setOutletId} options={outletChoices.map((o) => ({ value: o.id, label: o.name }))} size="sm" aria-label="Outlet" />
          </div>
        )}
        <Link className="sp-ghostlink ms-auto" href="/attendance"><FaExternalLinkAlt size={10} /> Open Attendance</Link>
      </div>

      {state === "loading" && <LoadingState label="Loading attendance..." />}
      {state === "error" && <ErrorState message={error} onRetry={() => void load()} />}
      {state === "ready" && !employee && (
        <EmptyState
          title={`${user.name.split(" ")[0]} is not on the attendance list here`}
          description="Add them from the Attendance page (Setup, “People from logins”) and their days will show up on this tab."
          action={<Link className="btn btn-sm btn-outline-secondary" href="/attendance">Go to Attendance</Link>}
        />
      )}
      {state === "ready" && employee && !person && <EmptyState title="No attendance for this month" description={`${user.name.split(" ")[0]} was not on the list in ${monthLabel(month)}.`} />}
      {state === "ready" && employee && person && register && <AttendancePicture person={person} register={register} balance={balance} shiftName={employee.shift_name} />}
    </div>
  );
}
