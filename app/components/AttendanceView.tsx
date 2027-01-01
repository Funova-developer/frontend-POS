"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaCalendarCheck, FaCalendarAlt, FaChartLine, FaClipboardList, FaCog, FaIdBadge, FaMoneyCheckAlt, FaUserClock, FaUsers, FaFingerprint } from "react-icons/fa";
import "../attendance.css";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { makeAttendanceApi, type Settings, type Shift } from "../lib/api/attendanceApi";
import { todayYmd } from "../lib/cashText";
import { useOutletChoice } from "../lib/useOutletChoice";
import { useRankView } from "./attendance/useRankView";
import LoginSync from "./attendance/LoginSync";
import KioskPanel from "./attendance/KioskPanel";
import MyPanel from "./attendance/MyPanel";
import InsightsTab, { type InsightPart } from "./attendance/InsightsTab";
import PayrollTab from "./attendance/PayrollTab";
import RegisterTab from "./attendance/RegisterTab";
import RequestsTab from "./attendance/RequestsTab";
import SetupTab from "./attendance/SetupTab";
import StaffTab from "./attendance/StaffTab";
import TodayTab from "./attendance/TodayTab";
import { errText } from "./attendance/shared";
import PageHeader from "./PageHeader";
import Select from "./ui/Select";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

const TABS = ["today", "month", "team", "requests", "insights", "payroll", "setup", "counter", "me"] as const;
type Tab = (typeof TABS)[number];
const LABEL: Record<Tab, string> = { today: "Today", month: "Month", team: "Team", requests: "Requests", insights: "Insights", payroll: "Payroll", setup: "Setup", counter: "Counter punch", me: "My day" };
const ICON: Record<Tab, React.ReactNode> = { today: <FaCalendarCheck />, month: <FaCalendarAlt />, team: <FaUsers />, requests: <FaClipboardList />, insights: <FaChartLine />, payroll: <FaMoneyCheckAlt />, setup: <FaCog />, counter: <FaFingerprint />, me: <FaIdBadge /> };
/** One plain line under the tabs saying what the screen is for. */
const INTRO: Partial<Record<Tab, string>> = {
  today: "Tap Present, Half day or Absent next to a name. Everything else is optional.",
  month: "The whole month for everyone. Tap a square to see or fix a day.",
  team: "The people who work here.",
  requests: "Leave and day-fix requests that wait for your answer.",
  payroll: "Work the salary out from attendance, check it, then mark it paid.",
  setup: "Set these once. You can change them any time.",
};
/** Old links and bookmarks keep working. */
const ALIAS: Record<string, { tab: Tab; part?: InsightPart }> = { register: { tab: "month" }, staff: { tab: "team" }, overview: { tab: "insights", part: "charts" }, reports: { tab: "insights", part: "download" }, punches: { tab: "insights", part: "punches" } };

/** Who came to work: the board of the day, the monthly register, staff, every punch, and how the outlet takes attendance. */
export default function AttendanceView() {
  const { outlets, outletId, setOutletId, error, loading } = useOutletChoice(["attendance.view", "attendance.mark", "attendance.manage", "attendance.kiosk"]);
  let body: React.ReactNode;
  if (loading) body = <LoadingState label="Opening attendance..." />;
  else if (error) body = <ErrorState message={error} />;
  else if (!outletId) body = <div className="pos-surface p-3 p-md-4"><EmptyState title="No outlet to show" description="You are not set up for any outlet yet. Ask the owner." /></div>;
  else body = <Inner key={outletId} outletId={outletId} outletName={outlets.find((o) => o.id === outletId)?.name ?? "this outlet"} />;
  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Attendance" title="Who came to work" icon={<FaUserClock />} subtitle="See who is in, who is late and who did not come. Staff punch with a code and PIN, a QR code, the app or a machine. A manager can fix any day, with a reason, and nothing is ever erased." />
      {outlets.length > 1 && <div style={{ maxWidth: 320 }}><Select value={outletId} onValueChange={setOutletId} options={outlets.map((o) => ({ value: o.id, label: o.name }))} aria-label="Outlet" /></div>}
      {body}
    </div>
  );
}

function Inner({ outletId, outletName }: { outletId: string; outletName: string }) {
  const { can } = useAuth();
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const api = useMemo(() => makeAttendanceApi(outletId), [outletId]);
  const caps = {
    view: can("attendance.view", outletId), mark: can("attendance.mark", outletId), manage: can("attendance.manage", outletId), kiosk: can("attendance.kiosk", outletId),
    erase: can("attendance.employee.erase", outletId), lock: can("attendance.month.lock", outletId), business: can("attendance.manage"),
    payView: can("payroll.view", outletId), payManage: can("payroll.manage", outletId), payPay: can("payroll.pay", outletId), payEnable: can("payroll.enable", outletId),
  };
  const [refresh, setRefresh] = useState(0);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [waiting, setWaiting] = useState({ leave: 0, corrections: 0 });
  const changed = useCallback(() => setRefresh((n) => n + 1), []);
  const punching = settings ? settings.allow_kiosk || settings.allow_qr || settings.allow_self || settings.allow_device : true;
  const on = (k: "feat_requests" | "feat_punches" | "feat_overview" | "feat_reports" | "feat_payroll" | "allow_kiosk") => (settings ? settings[k] : false);
  const rank = useRankView(api, refresh);
  const hidden = rank.state === "ready" ? rank.hidden : null;
  const [linked, setLinked] = useState<boolean | null>(null);
  useEffect(() => { let live = true; void api.me().then((m) => { if (live) setLinked(m.linked); }).catch(() => { if (live) setLinked(false); }); return () => { live = false; }; }, [api]);
  // Each tab shows only to people whose role allows it, and only if the owner switched the feature on.
  const insightParts: InsightPart[] = [caps.manage && on("feat_overview") ? "charts" : null, caps.manage && on("feat_reports") ? "download" : null, caps.mark && on("feat_punches") && punching ? "punches" : null].filter((x): x is InsightPart => x !== null);
  const allowed: Record<Tab, boolean> = {
    today: caps.view, month: caps.view, team: caps.view, requests: caps.mark && on("feat_requests"), insights: insightParts.length > 0,
    payroll: on("feat_payroll") && caps.payView, setup: caps.manage, counter: caps.kiosk && on("allow_kiosk"), me: false,
  };
  const others = TABS.filter((t) => allowed[t]);
  allowed.me = linked === true || others.length === 0;
  const visible = TABS.filter((t) => allowed[t]);
  const raw = params.get("tab"); const legacy = raw ? ALIAS[raw] : undefined;
  const wanted = (legacy?.tab ?? raw ?? "") as string;
  const tab: Tab = (visible as readonly string[]).includes(wanted) ? (wanted as Tab) : visible[0] ?? "me";
  const today = todayYmd();


  useEffect(() => {
    if (!caps.view) return;
    let live = true;
    void Promise.all([api.settings(), api.shifts(true)]).then(([s, sh]) => { if (live) { setSettings(s); setShifts(sh); setProblem(null); } }).catch((e) => { if (live) setProblem(errText(e)); });
    return () => { live = false; };
  }, [api, caps.view, refresh]);

  useEffect(() => {
    if (!caps.view) return;
    let live = true;
    void api.pending().then((p) => { if (live) setWaiting({ leave: p.leave, corrections: p.corrections }); }).catch(() => undefined);
    return () => { live = false; };
  }, [api, caps.view, refresh]);

  const go = useCallback((next: Tab) => {
    const sp = new URLSearchParams(params.toString());
    if (next === visible[0]) sp.delete("tab"); else sp.set("tab", next);
    const qs = sp.toString(); router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, pathname, router, visible]);


  return (
    <div className="pos-surface p-3 p-md-4">
      <div className="at-tabs" role="tablist">
        {visible.map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} className={`at-tab ${tab === t ? "on" : ""}`} onClick={() => go(t)}><span aria-hidden="true">{ICON[t]}</span>{LABEL[t]}{t === "requests" && waiting.leave + waiting.corrections > 0 && <span className="at-tab-count">{waiting.leave + waiting.corrections}</span>}</button>)}
      </div>
      {problem && <div className="alert alert-danger py-2 px-3" role="alert" style={{ fontSize: "0.85rem" }}>{problem}</div>}

      {caps.manage && <LoginSync api={api} outletId={outletId} onChanged={changed} />}
      {INTRO[tab] && <p className="at-intro">{INTRO[tab]}</p>}
      {["today", "month", "team", "requests", "insights"].includes(tab) && rank.state === "loading" && <LoadingState label="Opening..." />}
      {["today", "month", "team", "requests", "insights"].includes(tab) && rank.state === "error" && <ErrorState message={rank.message} onRetry={rank.retry} />}
      {hidden && tab === "today" && <TodayTab api={api} outletId={outletId} refreshKey={refresh} canMark={caps.mark} canManage={caps.manage} today={today} punching={punching} hidden={hidden} onChanged={changed} onGo={go} />}
      {hidden && tab === "month" && <RegisterTab hidden={hidden} api={api} outletId={outletId} outletName={outletName} punching={punching} refreshKey={refresh} canMark={caps.mark} canLock={caps.lock} today={today} onChanged={changed} />}
      {hidden && tab === "team" && <StaffTab hidden={hidden} api={api} refreshKey={refresh} outletId={outletId} shifts={shifts} defaultWeeklyOff={settings?.weekly_off ?? [0]} canManage={caps.manage} canErase={caps.erase} payrollOn={on("feat_payroll") && caps.payView} ways={{ counter: !!settings?.allow_kiosk, device: !!settings?.allow_device, app: !!settings?.allow_self }} canPayManage={caps.payManage} people={rank.state === "ready" ? rank.people : []} onChanged={changed} />}
      {hidden && tab === "requests" && <RequestsTab hidden={hidden} api={api} refreshKey={refresh} canMark={caps.mark} today={today} waiting={waiting} onChanged={changed} />}
      {hidden && tab === "insights" && <InsightsTab hidden={hidden} api={api} refreshKey={refresh} today={today} outletName={outletName} parts={insightParts} first={legacy?.part && insightParts.includes(legacy.part) ? legacy.part : insightParts[0]} canMark={caps.mark} canManage={caps.manage} punching={punching} onChanged={changed} />}
      {tab === "payroll" && <PayrollTab api={api} refreshKey={refresh} today={today} outletName={outletName} canManage={caps.payManage} canPay={caps.payPay} onChanged={changed} />}
      {tab === "setup" && (settings ? <SetupTab api={api} settings={settings} outletName={outletName} canManage={caps.manage} canBusiness={caps.business} canPayroll={caps.payEnable} onSettings={setSettings} onChanged={changed} /> : problem ? null : <LoadingState label="Opening setup..." />)}
      {tab === "counter" && <KioskPanel api={api} enabled={settings ? settings.allow_kiosk : true} />}
      {tab === "me" && <MyPanel api={api} refreshKey={refresh} ways={{ counter: !!settings?.allow_kiosk, qr: !!settings?.allow_qr, device: !!settings?.allow_device }} requestsOn={settings ? settings.feat_requests : true} onChanged={changed} />}
    </div>
  );
}
