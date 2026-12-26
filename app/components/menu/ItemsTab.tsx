"use client";

import { useEffect, useMemo, useState } from "react";
import { FaCamera, FaImage, FaList, FaSearch, FaThLarge } from "react-icons/fa";
import { Category, MenuProduct, menuApi } from "../../lib/api/menuApi";
import { forgetItemPicture, prepareItemPhoto } from "../../lib/itemImage";
import { SORT_LABEL, SortKey, countByCategory, matchesText, siblings, sortItems } from "../../lib/menuBoard";
import { formatBp, formatRupees } from "../../lib/money";
import { useToast } from "../../context/ToastContext";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import ItemPicture from "../ui/ItemPicture";
import Select from "../ui/Select";
import { EmptyState, LoadingState } from "../ui/StateBoxes";
import { DietMark, Switch } from "./MenuBits";

type Status = "" | "on" | "off" | "out" | "nophoto";

export interface ItemsTabProps {
  items: MenuProduct[] | null; categories: Category[]; soldOut: Map<string, string | null>; revs: Map<string, string | null>;
  outletId: string; canEdit: boolean; can86: boolean;
  categoryFilter: string; setCategoryFilter: (id: string) => void;
  setSoldOut: (m: Map<string, string | null>) => void;
  onEdit: (p: MenuProduct | "new") => void; reload: () => Promise<void>;
}

export default function ItemsTab({ items, categories, soldOut, revs, outletId, canEdit, can86, categoryFilter, setCategoryFilter, setSoldOut, onEdit, reload }: ItemsTabProps) {
  const toast = useToast();
  const { run, busy } = useAction();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [diet, setDiet] = useState("");
  const [status, setStatus] = useState<Status>("");
  const [sort, setSort] = useState<SortKey>("menu");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [askOne, setAskOne] = useState<MenuProduct | null>(null);
  const [askMany, setAskMany] = useState(false);
  const [resetAsk, setResetAsk] = useState(false);

  useEffect(() => { const t = setTimeout(() => setQ(search), 180); return () => clearTimeout(t); }, [search]);

  const list = useMemo(() => items ?? [], [items]);
  const catName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const counts = useMemo(() => countByCategory(list), [list]);
  const stats = useMemo(() => ({
    total: list.length,
    on: list.filter((p) => p.is_active && !soldOut.has(p.id)).length,
    out: list.filter((p) => p.is_active && soldOut.has(p.id)).length,
    noPhoto: list.filter((p) => p.is_active && !revs.get(p.id)).length,
  }), [list, soldOut, revs]);

  const shown = useMemo(() => sortItems(list.filter((p) => {
    if (categoryFilter === "none" ? p.category_id : categoryFilter && p.category_id !== categoryFilter) return false;
    if (diet && p.diet !== diet) return false;
    if (status === "on" && !(p.is_active && !soldOut.has(p.id))) return false;
    if (status === "off" && p.is_active) return false;
    if (status === "out" && !(p.is_active && soldOut.has(p.id))) return false;
    if (status === "nophoto" && !(p.is_active && !revs.get(p.id))) return false;
    return matchesText(p, q);
  }), sort), [list, categoryFilter, diet, status, q, sort, soldOut, revs]);

  const pickable = shown.filter((p) => p.is_active);
  const pickedItems = pickable.filter((p) => picked.has(p.id));
  const pickedOut = pickedItems.filter((p) => soldOut.has(p.id));
  const pickedIn = pickedItems.filter((p) => !soldOut.has(p.id));
  const allPicked = pickable.length > 0 && pickable.every((p) => picked.has(p.id));
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const change = (id: string, out: boolean, reason?: string | null) => { const m = new Map(soldOut); if (out) m.set(id, reason ?? null); else m.delete(id); setSoldOut(m); };

  const backIn = (p: MenuProduct) => {
    change(p.id, false);
    void run(() => menuApi.setItemAvailability(outletId, p.id, { available: true }), { success: `${p.name} is back in stock.`, successTitle: "Back in stock", onSuccess: reload, onError: reload });
  };

  const markMany = async (out: boolean, reason?: string) => {
    const targets = out ? pickedIn : pickedOut;
    const results = await Promise.allSettled(targets.map((p) => menuApi.setItemAvailability(outletId, p.id, { available: !out, ...(out && reason ? { reason } : {}) })));
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed) toast.error(`${failed} of ${targets.length} items could not be changed.`); else toast.success(out ? `${targets.length} items are out of stock.` : `${targets.length} items are back in stock.`);
    setPicked(new Set()); setAskMany(false); await reload();
  };

  const quickPhoto = async (p: MenuProduct, file: File | undefined) => {
    if (!file) return;
    try { await menuApi.setImage(p.id, await prepareItemPhoto(file), outletId); forgetItemPicture(p.id); toast.success(`Photo of ${p.name} saved.`); await reload(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "The photo could not be saved."); }
  };

  const tops = siblings(categories, null);
  const photoButton = (p: MenuProduct, rev: string | null) => canEdit && (
    <label className={rev ? "mn-cam" : "mn-addphoto"} title={rev ? "Change photo" : "Add a photo"}>
      <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { void quickPhoto(p, e.target.files?.[0]); e.target.value = ""; }} />
      {rev ? <FaCamera size={12} /> : <><FaImage size={13} /> Add photo</>}
    </label>
  );

  const stockCell = (p: MenuProduct) => {
    const out = soldOut.has(p.id);
    if (!p.is_active) return <span className="mn-state off">Switched off</span>;
    if (!can86) return <span className={`mn-state ${out ? "bad" : "ok"}`}>{out ? "Sold out" : "Available"}</span>;
    return (
      <label className="mn-avail">
        <Switch on={!out} label={`${p.name} is available`} onChange={(next) => (next ? backIn(p) : setAskOne(p))} />
        <span className={out ? "bad" : "ok"}>{out ? "Sold out" : "Available"}</span>
      </label>
    );
  };

  return (
    <div className="mn-layout">
      <aside className="mn-rail" aria-label="Categories">
        <button className={`mn-rail-btn ${categoryFilter === "" ? "on" : ""}`} onClick={() => setCategoryFilter("")}><span>All items</span><b>{list.length}</b></button>
        {tops.map((c) => (
          <div key={c.id}>
            <button className={`mn-rail-btn ${categoryFilter === c.id ? "on" : ""}`} onClick={() => setCategoryFilter(c.id)}><span>{c.name}</span><b>{counts.byId.get(c.id) ?? 0}</b></button>
            {siblings(categories, c.id).map((k) => <button key={k.id} className={`mn-rail-btn sub ${categoryFilter === k.id ? "on" : ""}`} onClick={() => setCategoryFilter(k.id)}><span>{k.name}</span><b>{counts.byId.get(k.id) ?? 0}</b></button>)}
          </div>
        ))}
        {counts.none > 0 && <button className={`mn-rail-btn ${categoryFilter === "none" ? "on" : ""}`} onClick={() => setCategoryFilter("none")}><span>No category</span><b>{counts.none}</b></button>}
      </aside>

      <div className="mn-main">
        <div className="mn-stats">
          {([["", "All items", stats.total, ""], ["on", "Available now", stats.on, "ok"], ["out", "Sold out", stats.out, "bad"], ["nophoto", "Need a photo", stats.noPhoto, "warn"]] as const).map(([k, label, n, tone]) => (
            <button key={k} className={`mn-stat ${tone} ${status === k ? "on" : ""}`} aria-pressed={status === k} onClick={() => setStatus(status === k ? "" : k)}><b>{n}</b><span>{label}</span></button>
          ))}
        </div>

        <div className="mn-bar">
          <div className="mn-search"><FaSearch aria-hidden size={12} /><input aria-label="Search items" placeholder="Search name, code or category" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <div className="mn-seg" role="group" aria-label="Veg or non-veg">
            {([["", "All"], ["veg", "Veg"], ["non_veg", "Non-veg"], ["egg", "Egg"]] as const).map(([k, l]) => <button key={k} className={diet === k ? "on" : ""} onClick={() => setDiet(k)}>{l}</button>)}
          </div>
          <div style={{ width: 190 }}><Select value={sort} onValueChange={(v) => setSort(v as SortKey)} options={(Object.keys(SORT_LABEL) as SortKey[]).map((k) => ({ value: k, label: SORT_LABEL[k] }))} aria-label="Sort" /></div>
          <div className="mn-seg ms-auto" role="group" aria-label="View">
            <button className={view === "grid" ? "on" : ""} onClick={() => setView("grid")} aria-label="Photo cards" title="Photo cards"><FaThLarge size={12} /></button>
            <button className={view === "list" ? "on" : ""} onClick={() => setView("list")} aria-label="List" title="List"><FaList size={12} /></button>
          </div>
        </div>

        {can86 && pickable.length > 0 && (
          <div className="mn-selbar">
            <label className="mn-all"><input type="checkbox" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(pickable.map((p) => p.id)))} /> Select all {pickable.length}</label>
            {picked.size > 0 && pickedItems.length > 0 && <>
              <span className="mn-selcount">{pickedItems.length} selected</span>
              {pickedIn.length > 0 && <Button size="sm" variant="danger-soft" onClick={() => setAskMany(true)}>Mark {pickedIn.length} sold out</Button>}
              {pickedOut.length > 0 && <Button size="sm" variant="secondary" onClick={() => void markMany(false)}>Bring {pickedOut.length} back</Button>}
              <button className="mn-link" onClick={() => setPicked(new Set())}>Clear</button>
            </>}
            {stats.out > 0 && <Button size="sm" variant="soft" className="ms-auto" onClick={() => setResetAsk(true)}>Bring everything back in stock</Button>}
          </div>
        )}

        {items === null ? <LoadingState label="Loading items..." /> : shown.length === 0 ? (
          <EmptyState title={list.length === 0 ? "No menu items yet" : "No item matches"}
            description={list.length === 0 ? (canEdit ? "Add your first item. Make the categories and taxes first if you want to use them." : "Ask the owner or a manager to add the menu.") : "Try a different word or clear the filters."}
            action={canEdit && list.length === 0 ? <Button onClick={() => onEdit("new")}>Add an item</Button> : undefined} />
        ) : view === "grid" ? (
          <div className="mn-grid">
            {shown.map((p) => {
              const out = soldOut.has(p.id);
              const rev = revs.get(p.id) ?? null;
              return (
                <article key={p.id} className={`mn-card ${p.is_active ? "" : "off"} ${out ? "out" : ""} ${picked.has(p.id) ? "picked" : ""}`}>
                  <div className="mn-card-pic">
                    <ItemPicture itemId={p.id} rev={rev} outletId={outletId} name={p.name} rounded={false} />
                    <div className="mn-pic-top"><DietMark diet={p.diet} /></div>
                    {can86 && p.is_active && <input type="checkbox" className="mn-check" aria-label={`Select ${p.name}`} checked={picked.has(p.id)} onChange={() => toggle(p.id)} />}
                    {out && <div className="mn-soldover"><b>Sold out</b>{soldOut.get(p.id) ? <span>{soldOut.get(p.id)}</span> : null}</div>}
                    {!p.is_active && <div className="mn-soldover"><b>Switched off</b></div>}
                    {photoButton(p, rev)}
                  </div>
                  <div className="mn-card-body">
                    <div className="mn-card-name" title={p.name}>{p.name}</div>
                    <div className="mn-card-sub">{p.category_id ? catName.get(p.category_id) ?? p.category_name : "No category"}{p.short_code ? ` · ${p.short_code}` : ""}</div>
                    <div className="mn-card-row">
                      <span className="mn-price">{formatRupees(p.price_paise)}</span>
                      {p.has_variants && <span className="mn-tag">sizes</span>}
                      <span className={`mn-tax ${p.tax_rate_bp == null ? "warn" : ""}`}>{p.tax_rate_bp != null ? `GST ${formatBp(p.tax_rate_bp)}${p.tax_inclusive ? " incl." : ""}` : "No tax set"}</span>
                    </div>
                  </div>
                  <div className="mn-card-act">
                    {stockCell(p)}
                    <Button size="sm" variant="secondary" className="ms-auto" onClick={() => onEdit(p)}>{canEdit ? "Edit" : "View"}</Button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt" role="table" aria-label="Menu items">
            <div className={`mt-row mt-head ${can86 ? "" : "no-pick"}`} role="row">
              {can86 && <span />}
              <span role="columnheader">Item</span><span className="mt-cat" role="columnheader">Category</span><span className="text-end" role="columnheader">Price</span><span className="mt-taxchip-h" role="columnheader">Tax</span><span role="columnheader">Stock</span><span />
            </div>
            {shown.map((p, i) => {
              const out = soldOut.has(p.id);
              const rev = revs.get(p.id) ?? null;
              const grouped = sort === "menu" && categoryFilter === "";
              const newGroup = grouped && (i === 0 || shown[i - 1].category_id !== p.category_id);
              const gName = p.category_id ? catName.get(p.category_id) ?? p.category_name ?? "Other" : "No category";
              const gCount = newGroup ? shown.filter((x) => x.category_id === p.category_id).length : 0;
              return (
                <div key={p.id} role="presentation" style={{ display: "contents" }}>
                  {newGroup && <div className="mt-row mt-group" role="row"><b>{gName}</b><span>{gCount} {gCount === 1 ? "item" : "items"}</span></div>}
                  <div className={`mt-row ${can86 ? "" : "no-pick"} ${picked.has(p.id) ? "picked" : ""} ${p.is_active ? "" : "off"}`} role="row">
                    {can86 && <span className="mt-pick" role="cell">{p.is_active && <input type="checkbox" aria-label={`Select ${p.name}`} checked={picked.has(p.id)} onChange={() => toggle(p.id)} />}</span>}
                    <div className="mt-item" role="cell">
                      <div className="mt-thumb"><ItemPicture itemId={p.id} rev={rev} outletId={outletId} name={p.name} /><DietMark diet={p.diet} /></div>
                      <div style={{ minWidth: 0 }}>
                        <div className="mt-name" title={p.name}>{p.name}{p.has_variants && <span className="mn-tag ms-2">sizes</span>}</div>
                        <div className="mt-sub">{p.name_local ? `${p.name_local} · ` : ""}{p.sku}{p.short_code ? ` · ${p.short_code}` : ""}</div>
                      </div>
                    </div>
                    <span className="mt-cat" role="cell">{p.category_id ? catName.get(p.category_id) ?? p.category_name ?? "-" : "None"}</span>
                    <span className="mt-price" role="cell">{formatRupees(p.price_paise)}</span>
                    <span className={`mt-taxchip ${p.tax_rate_bp == null ? "warn" : ""}`} role="cell">{p.tax_rate_bp != null ? `GST ${formatBp(p.tax_rate_bp)}${p.tax_inclusive ? " incl." : ""}` : "No tax set"}</span>
                    <div className="mt-stock" role="cell">{stockCell(p)}{out && soldOut.get(p.id) ? <div className="mt-sub">{soldOut.get(p.id)}</div> : null}</div>
                    <div className="mt-act" role="cell">{photoButton(p, rev)}<Button size="sm" variant="secondary" onClick={() => onEdit(p)}>{canEdit ? "Edit" : "View"}</Button></div>
                  </div>
                </div>
              );
            })}
            <div className="mt-foot"><span>Showing {shown.length} of {list.length} items</span><span>Tip: use the switch to mark an item sold out in one tap.</span></div>
          </div>
        )}
      </div>

      <ConfirmDialog open={!!askOne} title={`Mark ${askOne?.name ?? "this item"} sold out?`} description="It disappears from the order screens of this outlet right away. Counters that are offline learn about it when they are back online."
        confirmLabel="Mark sold out" danger requireReason reasonOptional reasonLabel="Why (shown on the sold-out board)" reasonSuggestions={["Finished", "Not delivered", "Kitchen problem"]} hint="It stays off until someone brings it back." submitting={busy}
        onCancel={() => setAskOne(null)}
        onConfirm={({ reason }) => { const p = askOne; if (!p) return; change(p.id, true, reason); setAskOne(null); void run(() => menuApi.setItemAvailability(outletId, p.id, { available: false, ...(reason ? { reason } : {}) }), { success: `${p.name} is sold out.`, successTitle: "Sold out", onSuccess: reload, onError: reload }); }} />
      <ConfirmDialog open={askMany} title={`Mark ${pickedIn.length} items sold out?`} description="They disappear from the order screens of this outlet right away."
        confirmLabel="Mark sold out" danger requireReason reasonOptional reasonLabel="Why (shown on the sold-out board)" reasonSuggestions={["Finished", "Not delivered", "Kitchen problem"]} submitting={false}
        onCancel={() => setAskMany(false)} onConfirm={({ reason }) => void markMany(true, reason ?? undefined)} />
      <ConfirmDialog open={resetAsk} title="Bring everything back in stock?" description="Every item and add-on marked sold out at this outlet goes back on the menu. Use it at the start of the day." confirmLabel="Bring everything back" hint="You can mark items sold out again at any time." submitting={busy}
        onCancel={() => setResetAsk(false)}
        onConfirm={() => void run(() => menuApi.resetAvailability(outletId), { success: "Everything is back on the menu.", successTitle: "Done", onSuccess: async () => { setResetAsk(false); setPicked(new Set()); await reload(); } })} />
    </div>
  );
}
