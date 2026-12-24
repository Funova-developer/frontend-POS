"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { FaQrcode } from "react-icons/fa";
import { makeQrApi } from "../lib/api/qrApi";
import { useAuth } from "../context/AuthContext";
import { useOutletChoice } from "../lib/useOutletChoice";
import { useTabParam } from "../lib/useTabParam";
import PageHeader from "./PageHeader";
import LiveTab from "./qr/LiveTab";
import RulesTab from "./qr/RulesTab";
import TablesTab from "./qr/TablesTab";
import VisitsTab from "./qr/VisitsTab";
import Select from "./ui/Select";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

const TABS = ["live", "visits", "tables", "rules"] as const;
type Tab = (typeof TABS)[number];
const LABEL: Record<Tab, string> = { live: "Needs you now", visits: "Tables in use", tables: "Table QR codes", rules: "Rules" };

/** QR ordering for staff: answer guests, manage the QR of each table, and set the rules. */
export default function QrOrderingView() {
  const { can } = useAuth();
  const { outlets, outletId, setOutletId, error: outletError, loading } = useOutletChoice(["guest.operate", "guest.manage"]);
  const [tab, setTab] = useTabParam(TABS);
  const [plan, setPlan] = useState<"checking" | "on" | "off">("checking");
  const api = useMemo(() => makeQrApi(outletId || null), [outletId]);

  // Is QR ordering part of this business's plan, for the outlet that is open? Asked again when the outlet changes.
  useEffect(() => {
    if (!outletId) return;
    let live = true;
    const t = setTimeout(() => { setPlan("checking"); void api.features().then((r) => { if (live) setPlan(r.features.find((f) => f.key === "qr_ordering")?.enabled ? "on" : "off"); }).catch(() => { if (live) setPlan("off"); }); }, 0);
    return () => { live = false; clearTimeout(t); };
  }, [api, outletId]);

  const manage = !!outletId && can("guest.manage", outletId);
  const operate = manage || (!!outletId && can("guest.operate", outletId));
  const visible = TABS.filter((t) => (t === "tables" || t === "rules" ? manage : operate));
  const active: Tab = visible.includes(tab) ? tab : visible[0];

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="QR ordering" title="Guests order from their phone" icon={<FaQrcode />}
        subtitle="Guests scan the QR on the table, choose their food and send it. You accept it and it goes to the kitchen." />
      {outlets.length > 1 && <div style={{ maxWidth: 320 }}><Select value={outletId} onValueChange={setOutletId} options={outlets.map((o) => ({ value: o.id, label: o.name }))} aria-label="Outlet" /></div>}
      {loading || (outletId && plan === "checking") ? <LoadingState label="Checking your plan..." /> : outletError ? <ErrorState message={outletError} /> : plan === "off" ? (
        <div className="pos-surface p-3 p-md-4"><EmptyState title="QR ordering is not switched on here" description="It is not part of the plan for this outlet. Ask Funova to switch it on, or pick another outlet above." /></div>
      ) : visible.length === 0 ? (
        <div className="pos-surface p-3 p-md-4"><EmptyState title="You do not have access" description="Ask the owner to give you the QR ordering permission." /></div>
      ) : (
        <div className="pos-surface p-3 p-md-4" key={outletId}>
          <div className="d-flex flex-wrap gap-2 mb-3" role="tablist">
            {visible.map((t) => <button key={t} type="button" role="tab" aria-selected={active === t} className={`pos-pill ${active === t ? "active" : ""}`} onClick={() => setTab(t)}>{LABEL[t]}</button>)}
          </div>
          <Suspense fallback={null}>
            {active === "live" && <LiveTab api={api} canSeePayments={operate} canManage={manage} />}
            {active === "visits" && <VisitsTab api={api} outletId={outletId} />}
            {active === "tables" && <TablesTab api={api} />}
            {active === "rules" && <RulesTab api={api} />}
          </Suspense>
        </div>
      )}
    </div>
  );
}
