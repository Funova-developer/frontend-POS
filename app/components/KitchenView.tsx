"use client";

import { Suspense, useMemo } from "react";
import { FaUtensils } from "react-icons/fa";
import { makeKdsApi } from "../lib/api/kdsApi";
import { useAuth } from "../context/AuthContext";
import { useTabParam } from "../lib/useTabParam";
import PageHeader from "./PageHeader";
import PlanGate from "./PlanGate";
import BoardTab from "./kitchen/BoardTab";
import KitchenSettingsTab from "./kitchen/KitchenSettingsTab";
import PassTab from "./kitchen/PassTab";
import ScreensTab from "./kitchen/ScreensTab";
import StationsTab from "./kitchen/StationsTab";

const TABS = ["board", "pass", "stations", "screens", "rules"] as const;
type Tab = (typeof TABS)[number];
const LABEL: Record<Tab, string> = { board: "Kitchen screen", pass: "The pass", stations: "Stations", screens: "Screens", rules: "Rules" };

/** The kitchen: what the cooks do, how busy each station is, which screens are on, and the rules. */
export default function KitchenView() {
  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Kitchen" title="Kitchen screens" icon={<FaUtensils />} subtitle="See every dish from the moment it is sent, start and finish it, and keep the waiters in step." />
      <PlanGate permissions={["kot.view", "kot.operate", "printer.manage"]} feature="kitchen_display" featureName="Kitchen screens">
        {({ outletId }) => <Inner outletId={outletId} />}
      </PlanGate>
    </div>
  );
}

function Inner({ outletId }: { outletId: string }) {
  const { can } = useAuth();
  const api = useMemo(() => makeKdsApi(outletId), [outletId]);
  const [tab, setTab] = useTabParam(TABS);
  const operate = can("kot.operate", outletId);
  const manage = can("printer.manage", outletId);
  const view = operate || can("kot.view", outletId) || manage;
  const visible = TABS;
  const active: Tab = visible.includes(tab) ? tab : "board";
  if (!view) return null;
  return (
    <div className="pos-surface p-3 p-md-4">
      <div className="d-flex flex-wrap gap-2 mb-3" role="tablist">
        {visible.map((t) => <button key={t} type="button" role="tab" aria-selected={active === t} className={`pos-pill ${active === t ? "active" : ""}`} onClick={() => setTab(t)}>{LABEL[t]}</button>)}
      </div>
      <Suspense fallback={null}>
        {active === "board" && <BoardTab api={api} canOperate={operate} />}
        {active === "pass" && <PassTab api={api} canOperate={operate} />}
        {active === "stations" && <StationsTab api={api} />}
        {active === "screens" && <ScreensTab api={api} canManage={manage} />}
        {active === "rules" && <KitchenSettingsTab api={api} canManage={manage} onSaved={() => undefined} />}
      </Suspense>
    </div>
  );
}
