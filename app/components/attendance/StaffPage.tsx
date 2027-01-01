"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import "../../attendance.css";
import { useAuth } from "../../context/AuthContext";
import { makeAttendanceApi, type AttendanceApi, type Settings, type Shift, type Staff } from "../../lib/api/attendanceApi";
import { useOutletChoice } from "../../lib/useOutletChoice";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import StaffDetailDialog from "./StaffDetailDialog";
import StaffForm from "./StaffForm";
import { errText } from "./shared";
import { useRankView } from "./useRankView";

/** One person on a page of his own: details, attendance by month, pay and history, with room to breathe. */
export default function StaffPage({ id }: { id: string }) {
  const params = useSearchParams();
  const { outlets, outletId: chosen, error, loading } = useOutletChoice(["attendance.view", "attendance.mark", "attendance.manage"]);
  const wanted = params.get("outlet");
  const outletId = wanted && outlets.some((o) => o.id === wanted) ? wanted : chosen;
  const api = useMemo(() => (outletId ? makeAttendanceApi(outletId) : null), [outletId]);
  if (loading) return <LoadingState label="Opening..." />;
  if (error || !outletId || !api) return <ErrorState message={error ?? "No outlet to show."} />;
  return <Inner id={id} api={api} outletId={outletId} />;
}

function Inner({ id, api, outletId }: { id: string; api: AttendanceApi; outletId: string }) {
  const router = useRouter();
  const { can } = useAuth();
  const [tick, setTick] = useState(0);
  const changed = useCallback(() => setTick((n) => n + 1), []);
  const rank = useRankView(api, tick);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [form, setForm] = useState<Staff | null>(null);

  useEffect(() => {
    let live = true;
    void Promise.all([api.settings(), api.shifts(true)]).then(([s, sh]) => { if (live) { setSettings(s); setShifts(sh); setProblem(null); } }).catch((e) => { if (live) setProblem(errText(e)); });
    return () => { live = false; };
  }, [api, tick]);

  const back = () => router.push("/attendance?tab=team");
  if (problem) return <ErrorState message={problem} />;
  if (rank.state === "error") return <ErrorState message={rank.message} onRetry={rank.retry} />;
  if (!settings || rank.state === "loading") return <LoadingState label="Opening..." />;
  if (rank.hidden.has(id)) {
    return <EmptyState title="You cannot open this person" description="His access is above yours, so he is not shown to you. Ask the owner if you need something from his record." action={<button type="button" className="btn btn-sm btn-outline-secondary" onClick={back}>Back to Team</button>} />;
  }
  const manage = can("attendance.manage", outletId);
  const payOn = settings.feat_payroll && can("payroll.view", outletId);
  return (
    <>
      <StaffDetailDialog key={`${id}-${tick}`} api={api} id={id} canManage={manage} canErase={can("attendance.employee.erase", outletId)} payrollOn={payOn}
        ways={{ counter: settings.allow_kiosk, device: settings.allow_device, app: settings.allow_self }} outletId={outletId} onClose={back} onEdit={(s) => setForm(s)} onChanged={changed} />
      {form && <StaffForm api={api} outletId={outletId} editing={form} shifts={shifts} defaultWeeklyOff={settings.weekly_off ?? [0]} payrollOn={payOn && can("payroll.manage", outletId)} onClose={() => setForm(null)} onSaved={() => { setForm(null); changed(); }} />}
    </>
  );
}
