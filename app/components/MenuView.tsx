"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FaPlus, FaSyncAlt } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { Category, MenuProduct, ModifierGroup, TaxRate, menuApi } from "../lib/api/menuApi";
import { posCoreApi } from "../lib/api/posCoreApi";
import { ApiError } from "../lib/apiClient";
import { ago, sameBoard } from "../lib/menuBoard";
import { useOutletChoice } from "../lib/useOutletChoice";
import { useTabParam } from "../lib/useTabParam";
import CategoryModal from "./menu/CategoryModal";
import GroupModal from "./menu/GroupModal";
import ItemModal from "./menu/ItemModal";
import ItemsTab from "./menu/ItemsTab";
import { AddonsTab, CategoriesTab, TaxesTab } from "./menu/OtherTabs";
import TaxModal from "./menu/TaxModal";
import ReadOnlyNote from "./setup/ReadOnlyNote";
import Button from "./ui/Button";
import Select from "./ui/Select";
import { ErrorState, LoadingState } from "./ui/StateBoxes";

const TABS = ["items", "categories", "addons", "taxes"] as const;
const TAB_LABEL: Record<(typeof TABS)[number], string> = { items: "Items", categories: "Categories", addons: "Add-ons", taxes: "Taxes" };
const POLL_MS = 15_000;

export default function MenuView() {
  const { can, canAnywhere } = useAuth();
  const [tab, setTab] = useTabParam(TABS, "items");
  const { outlets, outletId, setOutletId, error: outletError, loading: outletsLoading } = useOutletChoice(["catalog.view"]);
  const canEdit = canAnywhere("catalog.manage");
  const canEditHere = !!outletId && can("catalog.manage", outletId);
  const can86 = !!outletId && can("menu.availability", outletId);

  const [taxRates, setTaxRates] = useState<TaxRate[] | null>(null);
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [groups, setGroups] = useState<ModifierGroup[] | null>(null);
  const [items, setItems] = useState<MenuProduct[] | null>(null);
  const [revs, setRevs] = useState<Map<string, string | null>>(new Map());
  const [soldOut, setSoldOut] = useState<Map<string, string | null>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [live, setLive] = useState<{ at: number; ok: boolean }>({ at: 0, ok: true });
  const [now, setNow] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const [editItem, setEditItem] = useState<MenuProduct | "new" | null>(null);
  const [editCategory, setEditCategory] = useState<Category | "new" | null>(null);
  const [editGroup, setEditGroup] = useState<ModifierGroup | "new" | null>(null);
  const [addTax, setAddTax] = useState(false);
  const revision = useRef<string | number | undefined>(undefined);
  const board = useRef(soldOut);
  useEffect(() => { board.current = soldOut; }, [soldOut]);

  const loadSetup = useCallback(async () => {
    if (!outletId) return;
    try {
      const [t, c, g] = await Promise.all([menuApi.listTaxRates(outletId), menuApi.listCategories(outletId), menuApi.listModifierGroups(outletId)]);
      setTaxRates(t); setCategories(c); setGroups(g); setError(null);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the menu."); }
  }, [outletId]);

  /** Every item of the business (the server gives 100 at a time), the sold-out board and the picture versions of this outlet. */
  const loadItems = useCallback(async () => {
    if (!outletId) return;
    try {
      const all: MenuProduct[] = [];
      for (let pg = 1; pg <= 30; pg++) {
        const r = await menuApi.listProducts({ page: pg, limit: 100 }, outletId);
        all.push(...r.data);
        if (pg >= r.meta.pages) break;
      }
      const [b, menu] = await Promise.all([
        menuApi.unavailableItems(outletId).catch(() => new Map<string, string | null>()),
        menuApi.outletMenu(outletId).catch(() => null),
      ]);
      setItems(all); setSoldOut(b);
      setRevs(new Map((menu?.items ?? []).map((i) => [i.id, i.image_rev])));
      if (menu?.revision !== undefined) revision.current = menu.revision;
      setLive({ at: Date.now(), ok: true }); setError(null);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the items."); }
  }, [outletId]);

  const refreshAll = useCallback(async () => { await Promise.all([loadSetup(), loadItems()]); }, [loadSetup, loadItems]);

  useEffect(() => { const t = setTimeout(() => void loadSetup(), 0); return () => clearTimeout(t); }, [loadSetup]);
  useEffect(() => { const t = setTimeout(() => void loadItems(), 0); return () => clearTimeout(t); }, [loadItems]);

  // Live: every 15 s (and when the tab comes back to the front) look at the menu version and the sold-out board.
  // Someone changed the menu on another device: reload it. Only the board changed: swap it in quietly.
  useEffect(() => {
    if (!outletId) return;
    let stop = false;
    const tick = async () => {
      if (stop || document.visibilityState === "hidden") return;
      try {
        const [rev, b] = await Promise.all([posCoreApi.getMenuRevision(), menuApi.unavailableItems(outletId)]);
        if (stop) return;
        if (revision.current !== undefined && rev.revision !== revision.current) { await refreshAll(); return; }
        if (!sameBoard(board.current, b)) setSoldOut(b);
        setLive({ at: Date.now(), ok: true });
      } catch { if (!stop) setLive((l) => ({ ...l, ok: false })); }
    };
    const id = setInterval(() => void tick(), POLL_MS);
    const back = () => { if (document.visibilityState === "visible") void tick(); };
    document.addEventListener("visibilitychange", back); window.addEventListener("focus", back);
    return () => { stop = true; clearInterval(id); document.removeEventListener("visibilitychange", back); window.removeEventListener("focus", back); };
  }, [outletId, refreshAll]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(id); }, []);

  const ready = taxRates !== null && categories !== null && groups !== null;
  const tabCount = useMemo(() => ({ items: items?.length, categories: categories?.length, addons: groups?.length, taxes: taxRates?.length }), [items, categories, groups, taxRates]);

  if (outletsLoading) return <LoadingState label="Loading the menu..." />;
  if (outletError) return <ErrorState message={outletError} />;

  const add = tab === "items" ? { label: "Add an item", go: () => setEditItem("new") } : tab === "categories" ? { label: "Add a category", go: () => setEditCategory("new") }
    : tab === "addons" ? { label: "Add an add-on group", go: () => setEditGroup("new") } : { label: "Add a tax rate", go: () => setAddTax(true) };
  const clock = now || live.at;
  const syncNow = async () => { setSyncing(true); const t0 = Date.now(); try { await refreshAll(); } finally { setTimeout(() => setSyncing(false), Math.max(0, 700 - (Date.now() - t0))); } };
  const syncText = syncing ? "Syncing..." : live.at === 0 ? "Loading" : live.ok ? `Up to date, ${ago(live.at, clock)}` : "Offline, trying again";

  return (
    <div className="mn-page">
      <header className="mn-head">
        <div>
          <h1>Menu</h1>
          <p>One menu for the whole business. Price, &quot;not sold here&quot; and sold-out are set per outlet.</p>
        </div>
        <div className="mn-head-act">
          {outlets.length > 1 && <div style={{ width: 230 }}><Select value={outletId} onValueChange={(v) => { setOutletId(v); setTaxRates(null); setCategories(null); setGroups(null); setItems(null); setCategoryFilter(""); revision.current = undefined; }} options={outlets.map((o) => ({ value: o.id, label: o.name }))} aria-label="Outlet" /></div>}
          <button className={`mn-sync ${syncing ? "busy" : live.ok ? "" : "bad"}`} onClick={() => void syncNow()} title="Check for changes now" aria-label={`${syncText}. Check for changes now.`} aria-live="polite">
            <i />{syncText}<FaSyncAlt size={11} aria-hidden />
          </button>
          {canEdit && ready && <Button leftIcon={<FaPlus size={11} />} onClick={add.go}>{add.label}</Button>}
        </div>
      </header>

      {!canEdit && <ReadOnlyNote what="the menu" />}

      <div className="fv-tabs" role="tablist">
        {TABS.map((k) => <button key={k} role="tab" aria-selected={tab === k} className={`fv-tab ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{TAB_LABEL[k]}{tabCount[k] !== undefined && <span className="mn-tabn">{tabCount[k]}</span>}</button>)}
      </div>

      {error ? <ErrorState message={error} onRetry={() => void refreshAll()} /> : !ready ? <LoadingState label="Loading the menu..." /> : tab === "items" ? (
        <ItemsTab items={items} categories={categories} soldOut={soldOut} revs={revs} outletId={outletId} canEdit={canEdit} can86={can86}
          categoryFilter={categoryFilter} setCategoryFilter={setCategoryFilter} setSoldOut={setSoldOut} onEdit={setEditItem} reload={loadItems} />
      ) : tab === "categories" ? (
        <CategoriesTab categories={categories} items={items} canEdit={canEdit} outletId={outletId} onEdit={setEditCategory} onAdd={() => setEditCategory("new")} onShowItems={(id) => { setCategoryFilter(id); setTab("items"); }} reload={refreshAll} />
      ) : tab === "addons" ? (
        <AddonsTab groups={groups} canEdit={canEdit} onEdit={setEditGroup} onAdd={() => setEditGroup("new")} />
      ) : (
        <TaxesTab taxRates={taxRates} items={items} canEdit={canEdit} onAdd={() => setAddTax(true)} />
      )}

      {editItem && ready && <ItemModal product={editItem === "new" ? null : editItem} imageRev={editItem === "new" ? null : revs.get(editItem.id) ?? null} categories={categories} taxRates={taxRates} groups={groups} outletId={outletId} canEdit={canEdit} canEditHere={canEditHere} onClose={() => setEditItem(null)} onSaved={refreshAll} />}
      {editCategory && categories && <CategoryModal category={editCategory === "new" ? null : editCategory} all={categories} outletId={outletId} onClose={() => setEditCategory(null)} onSaved={refreshAll} />}
      {editGroup && <GroupModal group={editGroup === "new" ? null : editGroup} outletId={outletId} onClose={() => setEditGroup(null)} onSaved={refreshAll} />}
      {addTax && <TaxModal outletId={outletId} onClose={() => setAddTax(false)} onSaved={refreshAll} />}
    </div>
  );
}
