"use client";

import { useCallback, useMemo, useState } from "react";
import { FaMoneyBillWave } from "react-icons/fa";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { makeCashApi } from "../lib/api/cashApi";
import { todayYmd } from "../lib/cashText";
import { useOutletChoice } from "../lib/useOutletChoice";
import AllOutletsPanel from "./cash/AllOutlets";
import DayTab from "./cash/DayTab";
import HandoversTab from "./cash/HandoversTab";
import HistoryTab from "./cash/HistoryTab";
import PaymentMethods from "./cash/PaymentMethods";
import OverviewTab from "./cash/OverviewTab";
import SettingsTab from "./cash/SettingsTab";
import ShiftsTab from "./cash/ShiftsTab";
import PageHeader from "./PageHeader";
import Select from "./ui/Select";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

const TABS = ["overview", "history", "shifts", "handovers", "day", "settings"] as const;
type Tab = (typeof TABS)[number];
const LABEL: Record<Tab, string> = { overview: "Overview", history: "History", shifts: "Shifts", handovers: "Other outlets", day: "Close the day", settings: "Rules" };

/** The cash of an outlet: the safe, the petty box, every counter, cash between outlets, the end of the day and the owner's rules. */
export default function CashView() {
  const { outlets, outletId, setOutletId, error, loading } = useOutletChoice(["cash.view"]);
  let body: React.ReactNode;
  if (loading) body = <LoadingState label="Opening the cash book..." />;
  else if (error) body = <ErrorState message={error} />;
  else if (!outletId) body = <div className="pos-surface p-3 p-md-4"><EmptyState title="No outlet to show" description="You are not set up for any outlet yet. Ask the owner." /></div>;
  else body = <Inner key={outletId} outletId={outletId} />;
  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Cash" title="Where your cash is" icon={<FaMoneyBillWave />} subtitle="The safe, the petty box and every counter of the outlet, live. Every rupee that moves has a reason and a name next to it, and nothing can be deleted." />
      {outlets.length > 1 && (
        <>
          <div style={{ maxWidth: 320 }}><Select value={outletId} onValueChange={setOutletId} options={outlets.map((o) => ({ value: o.id, label: o.name }))} aria-label="Outlet" /></div>
          {outletId && <AllOutletsPanel currentId={outletId} onPick={setOutletId} />}
        </>
      )}
      {body}
    </div>
  );
}

function Inner({ outletId }: { outletId: string }) {
  const { can } = useAuth();
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const api = useMemo(() => makeCashApi(outletId), [outletId]);
  const [refresh, setRefresh] = useState(0);
  const [pettyOn, setPettyOn] = useState(false);
  const [tolerance, setTolerance] = useState(5000);
  const [safe, setSafe] = useState(0);
  const [closed, setClosed] = useState(false);
  const [businessDate, setBusinessDate] = useState(todayYmd());
  const caps = {
    move: can("cash.move", outletId), handover: can("cash.handover", outletId), settings: can("cash.settings", outletId), reopenShift: can("cash.shift.reopen", outletId),
    closeDay: can("day.close", outletId), reopenDay: can("cash.day.reopen", outletId),
  };
  const visible = TABS.filter((t) => (t === "handovers" ? caps.handover : true));
  const raw = params.get("tab"); const tab: Tab = (visible as readonly string[]).includes(raw ?? "") ? (raw as Tab) : "overview";
  const shiftId = params.get("shift");

  const go = useCallback((next: { tab?: Tab; shift?: string | null }) => {
    const sp = new URLSearchParams(params.toString());
    if (next.tab !== undefined) { if (next.tab === "overview") sp.delete("tab"); else sp.set("tab", next.tab); sp.delete("shift"); }
    if (next.shift !== undefined) { if (next.shift) sp.set("shift", next.shift); else sp.delete("shift"); }
    const qs = sp.toString(); router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, pathname, router]);
  const changed = useCallback(() => {
    setRefresh((n) => n + 1);
    api.overview().then((o) => { setPettyOn(o.settings.petty_enabled); setTolerance(o.settings.variance_tolerance_paise); setSafe(o.main_paise); setClosed(o.day.status === "closed"); setBusinessDate(o.business_date); }).catch(() => { /* the tabs show their own errors */ });
  }, [api]);
  // The first look also tells the page whether the petty box is used and how big a difference is allowed.
  const [primed, setPrimed] = useState(false);
  if (!primed) { setPrimed(true); changed(); }

  return (
    <div className="pos-surface p-3 p-md-4">
      <div className="d-flex flex-wrap gap-2 mb-3" role="tablist">
        {visible.map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} className={`pos-pill ${tab === t ? "active" : ""}`} onClick={() => go({ tab: t })}>{LABEL[t]}</button>)}
      </div>
      {tab === "overview" && <OverviewTab api={api} refreshKey={refresh} onChanged={changed} go={(t, id) => go({ tab: t, ...(id ? { shift: id } : {}) })} />}
      {tab === "history" && <HistoryTab api={api} refreshKey={refresh} pettyOn={pettyOn} canMove={caps.move} canSeeExpenses={can("expense.view", outletId)} onChanged={changed} />}
      {tab === "shifts" && <ShiftsTab api={api} refreshKey={refresh} openId={shiftId} onOpen={(id) => go({ shift: id })} canReopen={caps.reopenShift} onChanged={changed} tolerance={tolerance} />}
      {tab === "handovers" && <HandoversTab api={api} outletId={outletId} refreshKey={refresh} onChanged={changed} safePaise={safe} closed={closed} />}
      {tab === "day" && <DayTab api={api} refreshKey={refresh} onChanged={changed} canClose={caps.closeDay} canReopen={caps.reopenDay} pettyOn={pettyOn} businessDate={businessDate} />}
      {tab === "settings" && <><SettingsTab api={api} refreshKey={refresh} canEdit={caps.settings} onChanged={changed} /><PaymentMethods outletId={outletId} canEdit={can("outlet.settings.manage", outletId)} /></>}
    </div>
  );
}
