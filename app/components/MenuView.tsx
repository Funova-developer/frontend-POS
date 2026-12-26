"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaCamera, FaImage, FaList, FaPlus, FaSearch, FaThLarge, FaUtensils } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { Category, MenuProduct, ModifierGroup, TaxRate, menuApi } from "../lib/api/menuApi";
import { ApiError } from "../lib/apiClient";
import { formatBp, formatRupees } from "../lib/money";
import { forgetItemPicture, prepareItemPhoto } from "../lib/itemImage";
import { useAction } from "../lib/useAction";
import { useToast } from "../context/ToastContext";
import { useOutletChoice } from "../lib/useOutletChoice";
import { useTabParam } from "../lib/useTabParam";
import CategoryModal from "./menu/CategoryModal";
import GroupModal from "./menu/GroupModal";
import ItemModal from "./menu/ItemModal";
import TaxModal from "./menu/TaxModal";
import PageHeader from "./PageHeader";
import ReadOnlyNote from "./setup/ReadOnlyNote";
import Button from "./ui/Button";
import ConfirmDialog from "./ui/ConfirmDialog";
import Select from "./ui/Select";
import StatusChip from "./ui/StatusChip";
import ItemPicture from "./ui/ItemPicture";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

const TABS = ["items", "categories", "addons", "taxes"] as const;
const TAB_LABEL: Record<(typeof TABS)[number], string> = { items: "Items", categories: "Categories", addons: "Add-ons", taxes: "Taxes" };
const DIET_LABEL: Record<string, { label: string; color: string }> = {
  veg: { label: "Veg", color: "#2e9d57" }, non_veg: { label: "Non-veg", color: "#c0392b" }, egg: { label: "Egg", color: "#d4a017" }, vegan: { label: "Vegan", color: "#1f8a70" },
};

function DietMark({ diet }: { diet: string | null }) {
  if (!diet || !DIET_LABEL[diet]) return <span style={{ width: 14 }} aria-hidden />;
  const d = DIET_LABEL[diet];
  return <span title={d.label} role="img" aria-label={d.label} style={{ width: 14, height: 14, border: `2px solid ${d.color}`, borderRadius: 3, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}><span style={{ width: 6, height: 6, borderRadius: "50%", background: d.color }} /></span>;
}

export default function MenuView() {
  const { can, canAnywhere } = useAuth();
  const { run, busy } = useAction();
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
  const [view, setView] = useState<"grid" | "list">("grid");
  const [dietFilter, setDietFilter] = useState("");
  const toast = useToast();
  const [soldOut, setSoldOut] = useState<Map<string, string | null>>(new Map());
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [status, setStatus] = useState<"" | "on" | "off" | "out" | "nophoto">("");

  const [editItem, setEditItem] = useState<MenuProduct | "new" | null>(null);
  const [editCategory, setEditCategory] = useState<Category | "new" | null>(null);
  const [editGroup, setEditGroup] = useState<ModifierGroup | "new" | null>(null);
  const [addTax, setAddTax] = useState(false);
  const [eightySix, setEightySix] = useState<MenuProduct | null>(null);
  const [resetAsk, setResetAsk] = useState(false);

  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim().toLowerCase()), 200); return () => clearTimeout(t); }, [search]);

  const loadSetup = useCallback(async () => {
    if (!outletId) return;
    try {
      const [t, c, g] = await Promise.all([menuApi.listTaxRates(outletId), menuApi.listCategories(outletId), menuApi.listModifierGroups(outletId)]);
      setTaxRates(t); setCategories(c); setGroups(g); setError(null);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the menu."); }
  }, [outletId]);

  /** Every item of the business (the server gives 100 at a time), the out-of-stock board and the picture versions of this outlet. */
  const loadItems = useCallback(async () => {
    if (!outletId) return;
    try {
      const all: MenuProduct[] = [];
      for (let pg = 1; pg <= 30; pg++) {
        const r = await menuApi.listProducts({ page: pg, limit: 100 }, outletId);
        all.push(...r.data);
        if (pg >= r.meta.pages) break;
      }
      const [board, menu] = await Promise.all([
        menuApi.unavailableItems(outletId).catch(() => new Map<string, string | null>()),
        menuApi.outletMenu(outletId).catch(() => null),
      ]);
      setItems(all); setSoldOut(board);
      setRevs(new Map((menu?.items ?? []).map((i) => [i.id, i.image_rev])));
      setError(null);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the items."); }
  }, [outletId]);

  useEffect(() => { const t = setTimeout(() => void loadSetup(), 0); return () => clearTimeout(t); }, [loadSetup]);
  useEffect(() => { const t = setTimeout(() => void loadItems(), 0); return () => clearTimeout(t); }, [loadItems]);

  const catName = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c.name])), [categories]);
  const refreshAll = async () => { await Promise.all([loadSetup(), loadItems()]); };

  const stats = useMemo(() => {
    const list = items ?? [];
    return { total: list.length, on: list.filter((p) => p.is_active && !soldOut.has(p.id)).length, out: list.filter((p) => p.is_active && soldOut.has(p.id)).length, noPhoto: list.filter((p) => p.is_active && !revs.get(p.id)).length };
  }, [items, soldOut, revs]);
  const counts = useMemo(() => {
    const m = new Map<string, number>(); let none = 0;
    for (const p of items ?? []) { if (p.category_id) m.set(p.category_id, (m.get(p.category_id) ?? 0) + 1); else none += 1; }
    return { m, none };
  }, [items]);
  const shown = useMemo(() => (items ?? []).filter((p) => {
    if (categoryFilter === "none" ? p.category_id : categoryFilter && p.category_id !== categoryFilter) return false;
    if (dietFilter && p.diet !== dietFilter) return false;
    if (status === "on" && !(p.is_active && !soldOut.has(p.id))) return false;
    if (status === "off" && p.is_active) return false;
    if (status === "out" && !(p.is_active && soldOut.has(p.id))) return false;
    if (status === "nophoto" && !(p.is_active && !revs.get(p.id))) return false;
    if (debounced && ![p.name, p.name_local, p.sku, p.short_code].some((t) => t?.toLowerCase().includes(debounced))) return false;
    return true;
  }), [items, categoryFilter, dietFilter, status, debounced, soldOut, revs]);

  const quickPhoto = async (p: MenuProduct, file: File | undefined) => {
    if (!file) return;
    try { await menuApi.setImage(p.id, await prepareItemPhoto(file), outletId); forgetItemPicture(p.id); toast.success(`Photo of ${p.name} saved.`); await loadItems(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "The photo could not be saved."); }
  };

  if (outletsLoading) return <LoadingState label="Loading the menu..." />;
  if (outletError) return <ErrorState message={outletError} />;

  const ready = taxRates !== null && categories !== null && groups !== null;
  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Menu" title="Menu" icon={<FaUtensils />}
        subtitle="Items, categories, add-ons and taxes. The menu belongs to the whole business. Prices, 'not sold here' and out-of-stock are for the outlet chosen below."
        actions={canEdit && ready ? (
          tab === "items" ? <Button leftIcon={<FaPlus size={11} />} onClick={() => setEditItem("new")}>Add an item</Button>
            : tab === "categories" ? <Button leftIcon={<FaPlus size={11} />} onClick={() => setEditCategory("new")}>Add a category</Button>
            : tab === "addons" ? <Button leftIcon={<FaPlus size={11} />} onClick={() => setEditGroup("new")}>Add an add-on group</Button>
            : <Button leftIcon={<FaPlus size={11} />} onClick={() => setAddTax(true)}>Add a tax rate</Button>
        ) : undefined} />

      {!canEdit && <ReadOnlyNote what="the menu" />}
      {outlets.length > 1 && <div style={{ maxWidth: 320 }}><Select value={outletId} onValueChange={(v) => { setOutletId(v); setTaxRates(null); setCategories(null); setGroups(null); setItems(null); }} options={outlets.map((o) => ({ value: o.id, label: o.name }))} aria-label="Outlet" /></div>}

      <div className="fv-tabs" role="tablist">
        {TABS.map((k) => <button key={k} role="tab" aria-selected={tab === k} className={`fv-tab ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{TAB_LABEL[k]}</button>)}
      </div>

      {error ? <ErrorState message={error} onRetry={() => void refreshAll()} /> : !ready ? <LoadingState label="Loading the menu..." /> : tab === "items" ? (
        <div className="mn-layout">
          <aside className="mn-rail" aria-label="Categories">
            <button className={`mn-rail-btn ${categoryFilter === "" ? "on" : ""}`} onClick={() => setCategoryFilter("")}><span>All items</span><b>{items?.length ?? 0}</b></button>
            {[...categories].filter((c) => !c.parent_id).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)).map((c) => (
              <div key={c.id}>
                <button className={`mn-rail-btn ${categoryFilter === c.id ? "on" : ""}`} onClick={() => setCategoryFilter(c.id)}><span>{c.name}</span><b>{counts.m.get(c.id) ?? 0}</b></button>
                {categories.filter((k) => k.parent_id === c.id).map((k) => (
                  <button key={k.id} className={`mn-rail-btn sub ${categoryFilter === k.id ? "on" : ""}`} onClick={() => setCategoryFilter(k.id)}><span>{k.name}</span><b>{counts.m.get(k.id) ?? 0}</b></button>
                ))}
              </div>
            ))}
            {counts.none > 0 && <button className={`mn-rail-btn ${categoryFilter === "none" ? "on" : ""}`} onClick={() => setCategoryFilter("none")}><span>No category</span><b>{counts.none}</b></button>}
          </aside>

          <div className="mn-main">
            <div className="mn-stats">
              {([["", "All items", stats.total, ""], ["on", "On the menu", stats.on, "ok"], ["out", "Out of stock", stats.out, "bad"], ["nophoto", "Without a photo", stats.noPhoto, "warn"]] as const).map(([k, label, n, tone]) => (
                <button key={k} className={`mn-stat ${tone} ${status === k ? "on" : ""}`} onClick={() => setStatus(status === k ? "" : k)}><b>{n}</b><span>{label}</span></button>
              ))}
            </div>

            <div className="mn-bar">
              <div className="fv-search" style={{ flex: "1 1 240px", maxWidth: 380 }}>
                <FaSearch aria-hidden size={12} />
                <input className="fv-input" aria-label="Search items" placeholder="Search by name, code or quick code" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <div className="mn-seg" role="group" aria-label="Veg or non-veg">
                {([["", "All"], ["veg", "Veg"], ["non_veg", "Non-veg"], ["egg", "Egg"]] as const).map(([k, l]) => <button key={k} className={dietFilter === k ? "on" : ""} onClick={() => setDietFilter(k)}>{l}</button>)}
              </div>
              <div className="mn-seg ms-auto" role="group" aria-label="View">
                <button className={view === "grid" ? "on" : ""} onClick={() => setView("grid")} aria-label="Photo cards" title="Photo cards"><FaThLarge size={12} /></button>
                <button className={view === "list" ? "on" : ""} onClick={() => setView("list")} aria-label="List" title="List"><FaList size={12} /></button>
              </div>
              {can86 && soldOut.size > 0 && <Button size="sm" variant="soft" onClick={() => setResetAsk(true)}>Bring everything back in stock</Button>}
            </div>

            {items === null ? <LoadingState label="Loading items..." /> : shown.length === 0 ? (
              <EmptyState title={items.length === 0 ? "No menu items yet" : "No item matches"}
                description={items.length === 0 ? (canEdit ? "Add your first item. Make the categories and taxes first if you want to use them." : "Ask the owner or a manager to add the menu.") : "Try a different word or clear the filters."}
                action={canEdit && items.length === 0 ? <Button onClick={() => setEditItem("new")}>Add an item</Button> : undefined} />
            ) : view === "grid" ? (
              <div className="mn-grid">
                {shown.map((p) => {
                  const out = soldOut.has(p.id);
                  const rev = revs.get(p.id) ?? null;
                  return (
                    <article key={p.id} className={`mn-card ${p.is_active ? "" : "off"}`}>
                      <div className="mn-card-pic">
                        <ItemPicture itemId={p.id} rev={rev} outletId={outletId} name={p.name} rounded={false} />
                        {out && <span className="mn-ribbon bad">Out of stock</span>}
                        {!p.is_active && <span className="mn-ribbon">Switched off</span>}
                        {canEdit && (
                          <label className="mn-cam" title={rev ? "Change photo" : "Add a photo"}>
                            <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { void quickPhoto(p, e.target.files?.[0]); e.target.value = ""; }} />
                            {rev ? <FaCamera size={13} /> : <><FaImage size={13} /> <span>Add photo</span></>}
                          </label>
                        )}
                      </div>
                      <div className="mn-card-body">
                        <div className="d-flex align-items-start gap-2"><DietMark diet={p.diet} /><div className="mn-card-name">{p.name}</div></div>
                        <div className="mn-card-sub">{p.category_id ? catName.get(p.category_id) ?? p.category_name : "No category"}{p.short_code ? ` · ${p.short_code}` : ""}</div>
                        <div className="d-flex align-items-baseline justify-content-between mt-1">
                          <div className="mn-price">{formatRupees(p.price_paise)}{p.has_variants && <span className="mn-sizes">sizes</span>}</div>
                          <div className="mn-tax">{p.tax_rate_bp != null ? `${formatBp(p.tax_rate_bp)}${p.tax_inclusive ? " incl." : ""}` : "No tax"}</div>
                        </div>
                      </div>
                      <div className="mn-card-act">
                        {can86 && p.is_active && (out
                          ? <Button size="sm" variant="secondary" loading={busy} onClick={() => void run(() => menuApi.setItemAvailability(outletId, p.id, { available: true }), { success: `${p.name} is back in stock.`, successTitle: "Back in stock", onSuccess: loadItems })}>Back in stock</Button>
                          : <Button size="sm" variant="danger-soft" onClick={() => setEightySix(p)}>Out of stock</Button>)}
                        <Button size="sm" variant="secondary" className="ms-auto" onClick={() => setEditItem(p)}>{canEdit ? "Edit" : "View"}</Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="pos-surface p-2">
                <div className="table-responsive">
                  <table className="table fv-table align-middle mb-0">
                    <thead><tr><th>Item</th><th className="d-none d-md-table-cell">Category</th><th className="text-end">Price</th><th className="d-none d-lg-table-cell">Tax</th><th>Status</th><th /></tr></thead>
                    <tbody>
                      {shown.map((p) => {
                        const out = soldOut.has(p.id);
                        return (
                          <tr key={p.id} style={p.is_active ? undefined : { opacity: 0.65 }}>
                            <td>
                              <div className="d-flex align-items-center gap-2">
                                <div className="mn-thumb"><ItemPicture itemId={p.id} rev={revs.get(p.id) ?? null} outletId={outletId} name={p.name} /></div>
                                <DietMark diet={p.diet} />
                                <div><div className="fw-semibold">{p.name}</div><div className="small text-secondary">{p.name_local ? `${p.name_local} · ` : ""}{p.sku}{p.short_code ? ` · ${p.short_code}` : ""}</div></div>
                              </div>
                            </td>
                            <td className="d-none d-md-table-cell">{p.category_id ? catName.get(p.category_id) ?? p.category_name ?? "-" : <span className="text-secondary">None</span>}</td>
                            <td className="text-end fw-semibold">{formatRupees(p.price_paise)}</td>
                            <td className="d-none d-lg-table-cell small">{p.tax_rate_bp != null ? `${formatBp(p.tax_rate_bp)}${p.tax_inclusive ? " included" : ""}` : <span className="text-secondary">No tax</span>}</td>
                            <td>
                              <div className="d-flex flex-wrap gap-1">
                                {!p.is_active && <StatusChip tone="neutral">Switched off</StatusChip>}
                                {out && <StatusChip tone="danger">Out of stock{soldOut.get(p.id) ? `: ${soldOut.get(p.id)}` : ""}</StatusChip>}
                                {p.has_variants && <StatusChip tone="info" dot={false}>Sizes</StatusChip>}
                                {p.is_active && !out && !p.has_variants && <StatusChip tone="success">On the menu</StatusChip>}
                              </div>
                            </td>
                            <td className="text-end text-nowrap">
                              {can86 && p.is_active && (out
                                ? <Button size="sm" variant="secondary" className="me-2" loading={busy} onClick={() => void run(() => menuApi.setItemAvailability(outletId, p.id, { available: true }), { success: `${p.name} is back in stock.`, successTitle: "Back in stock", onSuccess: loadItems })}>Back in stock</Button>
                                : <Button size="sm" variant="danger-soft" className="me-2" onClick={() => setEightySix(p)}>Mark out of stock</Button>)}
                              <Button size="sm" variant="secondary" onClick={() => setEditItem(p)}>{canEdit ? "Edit" : "View"}</Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : tab === "categories" ? (
        categories.length === 0 ? <EmptyState title="No category yet" description="Categories group the menu (Starters, Main course, Drinks) and decide which kitchen station makes the items." action={canEdit ? <Button onClick={() => setEditCategory("new")}>Add a category</Button> : undefined} /> : (
          <div className="pos-surface p-3 p-md-4"><div className="table-responsive"><table className="table fv-table align-middle mb-0">
            <thead><tr><th>Category</th><th className="d-none d-md-table-cell">Kitchen station</th><th>Status</th><th /></tr></thead>
            <tbody>{[...categories].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)).map((c) => (
              <tr key={c.id} style={c.is_active ? undefined : { opacity: 0.65 }}>
                <td><div className="fw-semibold">{c.parent_id ? <span className="text-secondary">{catName.get(c.parent_id) ?? "…"} › </span> : null}{c.name}</div>{c.name_local && <div className="small text-secondary">{c.name_local}</div>}</td>
                <td className="d-none d-md-table-cell">{c.station_code ?? <span className="text-secondary">Not set</span>}</td>
                <td><StatusChip tone={c.is_active ? "success" : "neutral"}>{c.is_active ? "Shown" : "Hidden"}</StatusChip></td>
                <td className="text-end">{canEdit && <Button size="sm" variant="secondary" onClick={() => setEditCategory(c)}>Edit</Button>}</td>
              </tr>))}</tbody></table></div></div>
        )
      ) : tab === "addons" ? (
        groups.length === 0 ? <EmptyState title="No add-on group yet" description="Add-ons are choices on an item, like spice level, extra toppings or a side. Make a group, then tick it on the items that offer it." action={canEdit ? <Button onClick={() => setEditGroup("new")}>Add an add-on group</Button> : undefined} /> : (
          <div className="row g-3">{groups.map((g) => (
            <div className="col-12 col-xl-6" key={g.id}><div className="pos-surface p-3 h-100 d-flex flex-column gap-2" style={g.is_active ? undefined : { opacity: 0.65 }}>
              <div className="d-flex align-items-start justify-content-between gap-2">
                <div><div className="fw-bold">{g.name}</div><div className="small text-secondary">{g.min_select > 0 ? `Choose at least ${g.min_select}` : "Optional"}{g.max_select ? `, at most ${g.max_select}` : ""} · used by {g.item_count} {g.item_count === 1 ? "item" : "items"}</div></div>
                <StatusChip tone={g.is_active ? "success" : "neutral"}>{g.is_active ? "Offered" : "Off"}</StatusChip>
              </div>
              <div className="d-flex flex-wrap gap-1">{g.modifiers.map((m) => <span className="fv-tag" key={m.id}>{m.name}{m.price_paise ? ` +${formatRupees(m.price_paise)}` : ""}</span>)}</div>
              {canEdit && <div className="mt-auto"><Button size="sm" variant="secondary" onClick={() => setEditGroup(g)}>Edit</Button></div>}
            </div></div>))}</div>
        )
      ) : taxRates.length === 0 ? <EmptyState title="No tax rate yet" description="Add the GST rates you use, for example 5% for food. Items point to a rate." action={canEdit ? <Button onClick={() => setAddTax(true)}>Add a tax rate</Button> : undefined} /> : (
        <div className="pos-surface p-3 p-md-4"><div className="table-responsive"><table className="table fv-table align-middle mb-0">
          <thead><tr><th>Name</th><th>Rate</th><th>How it is charged</th></tr></thead>
          <tbody>{taxRates.map((t) => <tr key={t.id}><td className="fw-semibold">{t.name}</td><td>{formatBp(t.rate_bp)}</td><td>{t.is_inclusive ? "Already inside the price" : "Added on top of the price"}</td></tr>)}</tbody></table></div>
          <div className="fv-hint mt-2">A tax rate cannot be changed after it is made, because old bills point to it. Add a new rate and move the items to it.</div></div>
      )}

      {editItem && ready && <ItemModal product={editItem === "new" ? null : editItem} imageRev={editItem === "new" ? null : revs.get(editItem.id) ?? null} categories={categories} taxRates={taxRates} groups={groups} outletId={outletId} canEdit={canEdit} canEditHere={canEditHere} onClose={() => setEditItem(null)} onSaved={refreshAll} />}
      {editCategory && categories && <CategoryModal category={editCategory === "new" ? null : editCategory} all={categories} outletId={outletId} onClose={() => setEditCategory(null)} onSaved={refreshAll} />}
      {editGroup && <GroupModal group={editGroup === "new" ? null : editGroup} outletId={outletId} onClose={() => setEditGroup(null)} onSaved={refreshAll} />}
      {addTax && <TaxModal outletId={outletId} onClose={() => setAddTax(false)} onSaved={refreshAll} />}
      <ConfirmDialog open={!!eightySix} title={`Mark ${eightySix?.name ?? "this item"} out of stock?`} description="It disappears from the order screens of this outlet right away. Counters that are offline learn about it when they are back online."
        confirmLabel="Mark out of stock" danger requireReason reasonOptional reasonLabel="Why (shown on the out-of-stock board)" reasonSuggestions={["Finished", "Not delivered", "Kitchen problem"]} hint="It stays off until someone brings it back." submitting={busy}
        onCancel={() => setEightySix(null)}
        onConfirm={({ reason }) => { const p = eightySix; if (p) void run(() => menuApi.setItemAvailability(outletId, p.id, { available: false, ...(reason ? { reason } : {}) }), { success: `${p.name} is out of stock.`, successTitle: "Out of stock", onSuccess: async () => { setEightySix(null); await loadItems(); } }); }} />
      <ConfirmDialog open={resetAsk} title="Bring everything back in stock?" description="Every item and add-on marked out of stock at this outlet goes back on the menu. Use it at the start of the day." confirmLabel="Bring everything back" hint="You can mark items out of stock again at any time." submitting={busy}
        onCancel={() => setResetAsk(false)}
        onConfirm={() => void run(() => menuApi.resetAvailability(outletId), { success: "Everything is back on the menu.", successTitle: "Done", onSuccess: async () => { setResetAsk(false); await loadItems(); } })} />
    </div>
  );
}
