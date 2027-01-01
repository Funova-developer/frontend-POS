"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaPlus, FaSearch } from "react-icons/fa";
import type { AttendanceApi, Shift, Staff, StaffPage } from "../../lib/api/attendanceApi";
import { staffLine, STAFF_STATUS_TEXT, weeklyOffText } from "../../lib/attendanceText";
import Button from "../ui/Button";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";
import StatusChip from "../ui/StatusChip";
import { useRouter } from "next/navigation";
import LoginPicker from "./LoginPicker";
import StaffForm from "./StaffForm";
import { errText, PersonCell } from "./shared";

type Show = "active" | "disabled" | "left" | "all";
const SHOW_TEXT: Record<Show, string> = { active: "Working", disabled: "Switched off", left: "Left", all: "Everyone" };

/** The people who work at the outlet: add, change, switch off, mark as left, move, delete. */
export default function StaffTab({ api, refreshKey, outletId, shifts, defaultWeeklyOff, canManage, payrollOn, ways, canPayManage, hidden, people, onChanged }: {
  api: AttendanceApi; refreshKey: number; outletId: string; shifts: Shift[]; defaultWeeklyOff: number[]; canManage: boolean; canErase: boolean; payrollOn: boolean; ways: { counter: boolean; device: boolean; app: boolean }; canPayManage: boolean; hidden: ReadonlySet<string>; people: ReadonlyArray<{ status: string }>; onChanged: () => void;
}) {
  const [show, setShow] = useState<Show>("active");
  const [q, setQ] = useState(""); const [qNow, setQNow] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<StaffPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ editing: Staff | null } | null>(null);
  const router = useRouter();
  const go = (staffId: string) => router.push(`/attendance/staff/${staffId}?outlet=${outletId}`);
  const [picker, setPicker] = useState(false);

  useEffect(() => { const t = setTimeout(() => { setQNow(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  const load = useCallback(async () => {
    try { setData(await api.staff({ status: show, q: qNow || undefined, page })); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, show, qNow, page]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  // Staff above this person are not listed, and the numbers on the buttons count only the people who are.
  const counts = useMemo<Record<string, number>>(() => {
    if (hidden.size === 0) return data?.meta.counts ?? {};
    const c: Record<string, number> = { all: people.length };
    for (const p of people) c[p.status] = (c[p.status] ?? 0) + 1;
    return c;
  }, [data, hidden, people]);
  const changed = () => { onChanged(); void load(); };

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center gap-2">
        <div className="d-flex flex-wrap gap-2 flex-grow-1" role="group" aria-label="Show">
          {(Object.keys(SHOW_TEXT) as Show[]).map((s) => (
            <button key={s} type="button" aria-pressed={show === s} className={`pos-pill ${show === s ? "active" : ""}`} onClick={() => { setShow(s); setPage(1); }}>
              {SHOW_TEXT[s]}{counts[s] !== undefined ? ` (${counts[s]})` : ""}
            </button>
          ))}
        </div>
        <div className="position-relative" style={{ width: 230 }}>
          <FaSearch className="position-absolute text-secondary" style={{ left: 12, top: 13 }} size={12} aria-hidden="true" />
          <input type="search" className="fv-input w-100" style={{ paddingLeft: 32 }} placeholder="Name, code or phone" aria-label="Search staff" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {canManage && <span className="d-inline-flex gap-2"><Button variant="secondary" onClick={() => setPicker(true)}>Add from logins</Button><Button leftIcon={<FaPlus />} onClick={() => setForm({ editing: null })}>Add staff</Button></span>}
      </div>

      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : !data ? <LoadingState label="Loading staff..." /> : data.data.length === 0 ? (
        <EmptyState title={qNow ? "No one matches" : show === "active" ? "No staff yet" : "No one here"} description={qNow ? "Try another name or code." : show === "active" ? "Add the people who work at this outlet. Cooks and cleaners who never log in can be added too." : "Nobody is in this list."}
          action={canManage && !qNow && show === "active" ? <Button onClick={() => setForm({ editing: null })}>Add the first person</Button> : undefined} />
      ) : (
        <div className="table-responsive">
          <table className="pos-table w-100">
            <thead><tr><th>Person</th><th>Shift</th><th>Day off</th>{ways.counter && <th>Counter PIN</th>}<th>Status</th></tr></thead>
            <tbody>
              {data.data.filter((s) => !hidden.has(s.id)).map((s) => (
                <tr key={s.id} onClick={() => go(s.id)} style={{ cursor: "pointer" }}>
                  <td><PersonCell name={s.name} code={s.code} line={staffLine(s)} dim={s.status !== "active"} tone={s.status === "active" ? "success" : "neutral"} /></td>
                  <td className="text-nowrap">{s.shift_name ?? <span className="text-secondary">No fixed shift</span>}</td>
                  <td className="text-nowrap">{weeklyOffText(s.weekly_off)}</td>
                  {ways.counter && <td>{s.has_pin ? <StatusChip tone="success" dot={false}>Set</StatusChip> : <StatusChip tone="warning" dot={false}>Not set</StatusChip>}</td>}
                  <td><StatusChip tone={STAFF_STATUS_TEXT[s.status].tone}>{STAFF_STATUS_TEXT[s.status].title}</StatusChip></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && data.meta.pages > 1 && <PagedControls page={page} pages={data.meta.pages} total={data.meta.total} limit={data.meta.limit} onPageChange={setPage} />}

      {picker && <LoginPicker api={api} outletId={outletId} onClose={() => setPicker(false)} onChanged={changed} />}
      {form && <StaffForm api={api} outletId={outletId} editing={form.editing} shifts={shifts} defaultWeeklyOff={defaultWeeklyOff} payrollOn={payrollOn && canPayManage} onClose={() => setForm(null)}
        onSaved={(s) => { setForm(null); changed(); go(s.id); }} />}
    </div>
  );
}
