"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaBoxes } from "react-icons/fa";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { makeStockApi } from "../lib/api/stockApi";
import PageHeader from "./PageHeader";
import PlanGate from "./PlanGate";
import { HistoryTab, ReportTab } from "./stock/HistoryTab";
import ItemsTab from "./stock/ItemsTab";
import OverviewTab from "./stock/OverviewTab";
import PurchasesTab from "./stock/PurchasesTab";
import RecipesTab from "./stock/RecipesTab";
import StocktakeTab from "./stock/StocktakeTab";

const TABS = ["overview", "items", "recipes", "purchases", "stocktake", "history", "report"] as const;
type Tab = (typeof TABS)[number];
const LABEL: Record<Tab, string> = { overview: "Overview", items: "Items", recipes: "Recipes", purchases: "Purchases", stocktake: "Stocktake", history: "History", report: "Report" };

/** The shelves of the kitchen: what is left, what each dish takes, what came in and what was lost. */
export default function StockView() {
  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Stock" title="What is on your shelves" icon={<FaBoxes />} subtitle="Every dish takes its ingredients off the shelf when it goes to the kitchen. Buy, count and write off stock here, and see what is running low." />
      <PlanGate permissions={["inventory.view"]} featureName="Stock">{({ outletId }) => <Inner outletId={outletId} />}</PlanGate>
    </div>
  );
}

function Inner({ outletId }: { outletId: string }) {
  const { can } = useAuth();
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const api = useMemo(() => makeStockApi(outletId), [outletId]);
  const [refresh, setRefresh] = useState(0);
  const [dishes, setDishes] = useState<Array<{ id: string; name: string }>>([]);
  const caps = {
    manage: can("inventory.manage", outletId), adjust: can("inventory.adjust", outletId), waste: can("inventory.waste", outletId),
    purchase: can("inventory.purchase", outletId), recipe: can("inventory.recipe", outletId),
  };
  const visible = TABS.filter((t) => t === "purchases" ? caps.purchase : t === "stocktake" || t === "history" || t === "report" ? caps.adjust : true);
  const raw = params.get("tab"); const tab: Tab = (visible as readonly string[]).includes(raw ?? "") ? (raw as Tab) : "overview";
  const level = params.get("level") ?? undefined; const dish = params.get("dish");

  const go = useCallback((next: { tab?: Tab; level?: string | null; dish?: string | null }) => {
    const sp = new URLSearchParams(params.toString());
    if (next.tab !== undefined) { if (next.tab === "overview") sp.delete("tab"); else sp.set("tab", next.tab); sp.delete("level"); sp.delete("dish"); }
    if (next.level !== undefined) { if (next.level) sp.set("level", next.level); else sp.delete("level"); }
    if (next.dish !== undefined) { if (next.dish) sp.set("dish", next.dish); else sp.delete("dish"); }
    const qs = sp.toString(); router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, pathname, router]);
  const changed = useCallback(() => setRefresh((n) => n + 1), []);

  useEffect(() => {
    if (!caps.waste) return;
    api.recipes({ only: "with" }).then((r) => setDishes(r.data.filter((d) => !d.is_counted).map((d) => ({ id: d.product_id, name: d.name })))).catch(() => { /* waste of a dish is optional */ });
  }, [api, caps.waste, refresh]);

  return (
    <div className="pos-surface p-3 p-md-4">
      <div className="d-flex flex-wrap gap-2 mb-3" role="tablist">
        {visible.map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} className={`pos-pill ${tab === t ? "active" : ""}`} onClick={() => go({ tab: t })}>{LABEL[t]}</button>)}
      </div>
      {tab === "overview" && <OverviewTab api={api} caps={caps} refreshKey={refresh} onChanged={changed} go={(t, lv) => go({ tab: t, ...(lv && { level: lv }) })} />}
      {tab === "items" && <ItemsTab key={level ?? ""} api={api} caps={caps} refreshKey={refresh} onChanged={changed} dishes={dishes} initialLevel={level} />}
      {tab === "recipes" && <RecipesTab api={api} canEdit={caps.recipe} refreshKey={refresh} onChanged={changed} openId={dish} onOpen={(id) => go({ dish: id })} />}
      {tab === "purchases" && <PurchasesTab api={api} caps={caps} refreshKey={refresh} onChanged={changed} />}
      {tab === "stocktake" && <StocktakeTab api={api} canCount={caps.adjust} refreshKey={refresh} onChanged={changed} />}
      {tab === "history" && <HistoryTab api={api} refreshKey={refresh} />}
      {tab === "report" && <ReportTab api={api} refreshKey={refresh} />}
    </div>
  );
}
