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
import LookTab from "./qr/LookTab";
import RatingsTab from "./qr/RatingsTab";
import StockTab from "./qr/StockTab";
import Select from "./ui/Select";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

const TABS = ["live", "tables", "look", "ratings", "stock", "rules"] as const;
type Tab = (typeof TABS)[number];
const LABEL: Record<Tab, string> = { live: "Needs you now", tables: "Tables and QR codes", look: "Guest page look", ratings: "Ratings", stock: "Sold out today", rules: "Rules" };

/** Tables in use and the QR code of every table, one under the other switch. */
function TablesAndVisits({ api, outletId, manage }: { api: ReturnType<typeof makeQrApi>; outletId: string; manage: boolean }) {
  const [part, setPart] = useState<"use" | "codes">("use");
  return (
    <div>
      {manage && (
        <div className="d-flex gap-2 mb-3" role="tablist">
          <button type="button" role="tab" aria-selected={part === "use"} className={`pos-pill ${part === "use" ? "active" : ""}`} onClick={() => setPart("use")}>In use now</button>
          <button type="button" role="tab" aria-selected={part === "codes"} className={`pos-pill ${part === "codes" ? "active" : ""}`} onClick={() => setPart("codes")}>QR code of each table</button>
        </div>
      )}
      {part === "use" || !manage ? <VisitsTab api={api} outletId={outletId} /> : <TablesTab api={api} />}
    </div>
  );
}

/** QR ordering for staff: answer guests, manage the QR of each table, and set the rules. */
export default function QrOrderingView() {
  const { can } = useAuth();
  const { outlets, outletId, setOutletId, error: outletError, loading } = useOutletChoice(["guest.operate", "guest.manage", "guest.design", "guest.feedback"]);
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
  const design = manage || (!!outletId && can("guest.design", outletId));
  const feedback = manage || (!!outletId && can("guest.feedback", outletId));
  const stock = !!outletId && can("menu.availability", outletId);
  const allowed: Record<Tab, boolean> = { live: operate, tables: manage || operate, look: design, ratings: feedback, stock: stock && (operate || design), rules: manage };
  const visible = TABS.filter((t) => allowed[t]);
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
            {active === "live" && <LiveTab api={api} outletId={outletId || null} canSeePayments={operate} canManage={manage} />}
            {active === "tables" && <TablesAndVisits api={api} outletId={outletId} manage={manage} />}
            {active === "look" && <LookTab api={api} outletName={outlets.find((o) => o.id === outletId)?.name ?? "Your restaurant"} />}
            {active === "ratings" && <RatingsTab api={api} outletId={outletId || null} canSeeGuests={!!outletId && can("customer.view", outletId)} />}
            {active === "stock" && <StockTab outletId={outletId} />}
            {active === "rules" && <RulesTab api={api} />}
          </Suspense>
        </div>
      )}
    </div>
  );
}
