"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaArrowLeft } from "react-icons/fa";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { type AllOutlets, cashOutlets, makeCashApi } from "../lib/api/cashApi";
import { dayText, todayYmd } from "../lib/cashText";
import { useLiveStream } from "../lib/useLiveStream";
import { useOutletChoice } from "../lib/useOutletChoice";
import BookTab from "./cash/BookTab";
import CountersTab from "./cash/CountersTab";
import DayTab from "./cash/DayTab";
import HandoversTab from "./cash/HandoversTab";
import OwnerHome from "./cash/OwnerHome";
import PaymentMethods from "./cash/PaymentMethods";
import SettingsTab from "./cash/SettingsTab";
import { Card, Chip, COLOR, Tab } from "./cash/ui";
import TodayTab, { type CashTab } from "./cash/TodayTab";
import Button from "./ui/Button";
import Select from "./ui/Select";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

const LABEL: Record<CashTab, string> = { today: "Today", book: "Cash book", counters: "Counters", handovers: "Other outlets", day: "Close the day", rules: "Rules" };
const OLD: Record<string, CashTab> = { overview: "today", history: "book", shifts: "counters", settings: "rules" };

/**
 * The cash of the business. The owner (or anybody who may see several outlets) first sees every outlet and the total;
 * a click opens one outlet. A manager of one outlet goes straight to his own drawer.
 */
export default function CashView() {
  const { outlets, error, loading } = useOutletChoice(["cash.view"]);
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const picked = params.get("outlet") ?? "";
  const outletId = outlets.some((o) => o.id === picked) ? picked : outlets.length === 1 ? outlets[0].id : "";
  const pick = useCallback((id: string | null) => {
    const sp = new URLSearchParams(); if (id) sp.set("outlet", id);
    const qs = sp.toString(); router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [pathname, router]);

  let body: React.ReactNode;
  if (loading) body = <LoadingState label="Opening the cash book..." />;
  else if (error) body = <ErrorState message={error} />;
  else if (!outlets.length) body = <Card><EmptyState title="No outlet to show" description="You are not set up for any outlet yet. Ask the owner." /></Card>;
  else if (!outletId) body = <Home outletIds={outlets.map((o) => o.id)} onPick={pick} />;
  else body = <Outlet key={outletId} outletId={outletId} name={outlets.find((o) => o.id === outletId)?.name ?? ""} multi={outlets.length > 1} all={outlets.map((o) => ({ id: o.id, name: o.name }))} onSwitch={(id) => pick(id)} onBack={() => pick(null)} />;
  return (
    <div className="d-flex flex-column gap-3">
      {body}
    </div>
  );
}

/** All outlets in one view. Updates itself when cash moves in any outlet you can see. */
function Home({ outletIds, onPick }: { outletIds: string[]; onPick: (id: string) => void }) {
  const [d, setD] = useState<AllOutlets | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { const r = await cashOutlets(); setD((p) => (JSON.stringify(p) === JSON.stringify(r) ? p : r)); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load the outlets."); }
  }, []);
  // The stream is per outlet: one is enough to wake this screen, and the slow poll covers the rest.
  useLiveStream({ outletId: outletIds[0] ?? null, channels: ["service"], onChange: () => void load(), pollSeconds: 20 });
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => { if (d && d.outlets.length === 1) onPick(d.outlets[0].outlet_id); }, [d, onPick]);
  if (error && !d) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!d) return <LoadingState label="Adding up every outlet..." />;
  return <OwnerHome d={d} onPick={onPick} />;
}

function Outlet({ outletId, name, multi, all, onSwitch, onBack }: { outletId: string; name: string; multi: boolean; all: { id: string; name: string }[]; onSwitch: (id: string) => void; onBack: () => void }) {
  const { can } = useAuth();
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const api = useMemo(() => makeCashApi(outletId), [outletId]);
  const [refresh, setRefresh] = useState(0);
  const [info, setInfo] = useState({ pettyOn: false, tolerance: 5000, safe: 0, closed: false, businessDate: todayYmd(), autoOn: false, autoTime: "02:00", registers: null as number | null, drawerMode: "shared" as "shared" | "personal" });
  const caps = {
    move: can("cash.move", outletId), handover: can("cash.handover", outletId), settings: can("cash.settings", outletId), reopenShift: can("cash.shift.reopen", outletId),
    closeDay: can("day.close", outletId), reopenDay: can("cash.day.reopen", outletId), closeShift: can("shift.operate", outletId),
  };
  const visible = (["today", "book", "counters", "handovers", "day", "rules"] as CashTab[]).filter((t) => (t === "handovers" ? caps.handover : t === "rules" ? caps.settings : true));
  const raw = params.get("tab") ?? ""; const mapped = (OLD[raw] ?? raw) as CashTab;
  const tab: CashTab = visible.includes(mapped) ? mapped : "today";
  const shiftId = params.get("shift");

  const go = useCallback((next: { tab?: CashTab; shift?: string | null }) => {
    const sp = new URLSearchParams(params.toString());
    if (next.tab !== undefined) { if (next.tab === "today") sp.delete("tab"); else sp.set("tab", next.tab); sp.delete("shift"); }
    if (next.shift !== undefined) { if (next.shift) sp.set("shift", next.shift); else sp.delete("shift"); }
    const qs = sp.toString(); router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, pathname, router]);

  // One load of the facts every tab needs. Tabs reload their own data when `refresh` changes.
  const sync = useCallback(async () => {
    try {
      const [o, regs] = await Promise.all([api.overview(), api.registers().catch(() => null)]);
      const next = { pettyOn: o.settings.petty_enabled, tolerance: o.settings.variance_tolerance_paise, safe: o.main_paise, closed: o.day.status === "closed", businessDate: o.business_date,
        autoOn: o.settings.auto_close_enabled, autoTime: o.settings.auto_close_time, registers: regs ? regs.filter((r) => r.is_active).length : null, drawerMode: o.settings.drawer_mode };
      setInfo((p) => (JSON.stringify(p) === JSON.stringify(next) ? p : next));
    } catch { /* each tab shows its own error */ }
  }, [api]);
  const bump = useCallback(() => { setRefresh((n) => n + 1); void sync(); }, [sync]);
  useEffect(() => { const t = setTimeout(() => void sync(), 0); return () => clearTimeout(t); }, [sync]);
  // The ONLY live connection of this page: the server says "cash changed", the page reloads once, the tabs follow. The poll is only a backup.
  const live = useLiveStream({ outletId, channels: ["service"], onChange: bump, pollSeconds: 20 });

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap justify-content-between align-items-end gap-3">
        <div className="d-flex flex-column gap-2" style={{ minWidth: 0 }}>
          {multi && <div><Button variant="secondary" size="sm" leftIcon={<FaArrowLeft size={11} />} onClick={onBack}>All outlets</Button></div>}
          <h2 style={{ margin: 0, fontSize: 28, letterSpacing: "-0.02em", fontWeight: 700 }}>{name}</h2>
          <div style={{ fontSize: 14, color: COLOR.mute }}>{dayText(info.businessDate)}</div>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          {multi && <div style={{ width: 230 }}><Select value={outletId} onValueChange={(v) => v && v !== outletId && onSwitch(v)} aria-label="Switch outlet" options={all.map((o) => ({ value: o.id, label: o.name }))} /></div>}
          <Chip tone={info.closed ? "grey" : "green"} size="md">{info.closed ? "Day closed" : "Day open"}</Chip>
          <span style={{ fontSize: 12.5, color: COLOR.mute, display: "inline-flex", alignItems: "center", gap: 6 }}><span className="rounded-circle" style={{ width: 8, height: 8, background: live ? "#12b76a" : "#f79009" }} />{live ? "Live" : "Checking every few seconds"}</span>
        </div>
      </div>
      <div className="d-flex flex-wrap gap-2" role="tablist">
        {visible.map((t) => <Tab big key={t} on={tab === t} onClick={() => go({ tab: t })}>{LABEL[t]}</Tab>)}
      </div>
      <div className="d-flex flex-column gap-3">
        {tab === "today" && <TodayTab api={api} refreshKey={refresh} onChanged={bump} go={(t, id) => go({ tab: t, ...(id ? { shift: id } : {}) })} />}
        {tab === "book" && <BookTab api={api} outletId={outletId} refreshKey={refresh} pettyOn={info.pettyOn} canMove={caps.move} canSeeExpenses={can("expense.view", outletId)} businessDate={info.businessDate} onChanged={bump} />}
        {tab === "counters" && <CountersTab api={api} refreshKey={refresh} openId={shiftId} onOpen={(id) => go({ shift: id })} canClose={caps.closeShift} canReopen={caps.reopenShift} onChanged={bump} tolerance={info.tolerance} businessDate={info.businessDate} registers={info.registers} drawerMode={info.drawerMode} canEditRules={caps.settings} goRules={() => go({ tab: "rules" })} />}
        {tab === "handovers" && <HandoversTab api={api} outletId={outletId} refreshKey={refresh} onChanged={bump} safePaise={info.safe} closed={info.closed} />}
        {tab === "day" && <DayTab api={api} refreshKey={refresh} onChanged={bump} canClose={caps.closeDay} canReopen={caps.reopenDay} pettyOn={info.pettyOn} businessDate={info.businessDate} autoClose={{ enabled: info.autoOn, time: info.autoTime }} go={(t) => go({ tab: t })} />}
        {tab === "rules" && <><SettingsTab api={api} refreshKey={refresh} canEdit={caps.settings} onChanged={bump} registers={info.registers} /><PaymentMethods outletId={outletId} canEdit={can("outlet.settings.manage", outletId)} /></>}
      </div>
    </div>
  );
}
