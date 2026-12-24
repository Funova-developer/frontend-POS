"use client";

import { Suspense, useCallback, useMemo, useState } from "react";
import { FaSyncAlt } from "react-icons/fa";
import { makeSyncApi } from "../lib/api/syncApi";
import { useAuth } from "../context/AuthContext";
import { useTabParam } from "../lib/useTabParam";
import PageHeader from "./PageHeader";
import PlanGate from "./PlanGate";
import AttentionTab from "./sync/AttentionTab";
import HubsTab from "./sync/HubsTab";
import LogTab from "./sync/LogTab";
import OverviewTab from "./sync/OverviewTab";
import ReportTab from "./sync/ReportTab";
import SyncRulesTab from "./sync/SyncRulesTab";

const TABS = ["overview", "attention", "log", "report", "hubs", "rules"] as const;
type Tab = (typeof TABS)[number];
const LABEL: Record<Tab, string> = { overview: "Overview", attention: "Needs a manager", log: "Everything sent", report: "Offline report", hubs: "LAN hubs", rules: "Rules" };

/** Offline work: how the terminals and hubs are doing, what waits for a manager, and the rules for working without internet. */
export default function SyncView() {
  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Offline and sync" title="Working without internet" icon={<FaSyncAlt />} subtitle="Terminals keep selling when the internet is down. Here you see how they are doing and decide what could not be applied." />
      <PlanGate permissions={["sync.view", "sync.manage"]} feature="offline_lan_hub" featureName="Offline and sync" optional>
        {({ outletId, featureOn }) => <Inner outletId={outletId} planOn={featureOn} />}
      </PlanGate>
    </div>
  );
}

function Inner({ outletId, planOn }: { outletId: string; planOn: boolean }) {
  const { can } = useAuth();
  const api = useMemo(() => makeSyncApi(outletId), [outletId]);
  const [tab, setTab] = useTabParam(TABS);
  const [waiting, setWaiting] = useState<number | null>(null);
  const onCount = useCallback((n: number) => setWaiting(n), []);
  const manage = can("sync.manage", outletId);
  const active: Tab = TABS.includes(tab) ? tab : "overview";
  return (
    <div className="pos-surface p-3 p-md-4">
      <div className="d-flex flex-wrap gap-2 mb-3" role="tablist">
        {TABS.map((t) => <button key={t} type="button" role="tab" aria-selected={active === t} className={`pos-pill ${active === t ? "active" : ""}`} onClick={() => setTab(t)}>{LABEL[t]}{t === "attention" && waiting ? ` · ${waiting}` : ""}</button>)}
      </div>
      <Suspense fallback={null}>
        {active === "overview" && <OverviewTab api={api} canManage={manage} onOpenAttention={() => setTab("attention")} />}
        {active === "attention" && <AttentionTab api={api} canManage={manage} onCount={onCount} />}
        {active === "log" && <LogTab api={api} canManage={manage} />}
        {active === "report" && <ReportTab api={api} />}
        {active === "hubs" && <HubsTab api={api} canManage={manage} planOn={planOn} />}
        {active === "rules" && <SyncRulesTab api={api} canManage={manage} />}
      </Suspense>
    </div>
  );
}
