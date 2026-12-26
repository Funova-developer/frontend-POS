"use client";

import { FaArrowDown, FaArrowUp, FaFire } from "react-icons/fa";
import { Category, MenuProduct, ModifierGroup, TaxRate, menuApi } from "../../lib/api/menuApi";
import { countByCategory, countByTax, moveCategory, siblings } from "../../lib/menuBoard";
import { formatBp, formatRupees } from "../../lib/money";
import { useToast } from "../../context/ToastContext";
import Button from "../ui/Button";
import { EmptyState } from "../ui/StateBoxes";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function CategoriesTab({ categories, items, canEdit, outletId, onEdit, onAdd, onShowItems, reload }: {
  categories: Category[]; items: MenuProduct[] | null; canEdit: boolean; outletId: string;
  onEdit: (c: Category) => void; onAdd: () => void; onShowItems: (id: string) => void; reload: () => Promise<void>;
}) {
  const toast = useToast();
  const counts = countByCategory(items ?? []).byId;
  if (categories.length === 0) return <EmptyState title="No category yet" description="Categories group the menu (Starters, Main course, Drinks) and decide which kitchen station makes the items." action={canEdit ? <Button onClick={onAdd}>Add a category</Button> : undefined} />;

  const move = async (c: Category, dir: -1 | 1) => {
    const changes = moveCategory(categories, c.id, dir);
    if (!changes.length) return;
    try { await Promise.all(changes.map((u) => menuApi.updateCategory(u.id, { sort_order: u.sort_order }, outletId))); await reload(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not change the order."); await reload(); }
  };

  const card = (c: Category, list: Category[], nested: boolean) => {
    const i = list.findIndex((x) => x.id === c.id);
    return (
      <div key={c.id} className={`mn-cat ${nested ? "nested" : ""} ${c.is_active ? "" : "off"}`}>
        <div className="mn-cat-main">
          <div className="mn-cat-name">{c.name}{c.name_local ? <small>{c.name_local}</small> : null}</div>
          <div className="mn-cat-meta">
            <button className="mn-link" onClick={() => onShowItems(c.id)}>{plural(counts.get(c.id) ?? 0, "item")}</button>
            <span className={`mn-pill ${c.station_code ? "" : "warn"}`}><FaFire size={10} /> {c.station_code ?? "No kitchen station"}</span>
            {!c.is_active && <span className="mn-pill off">Hidden</span>}
          </div>
        </div>
        {canEdit && (
          <div className="mn-cat-act">
            <button className="mn-iconbtn" aria-label={`Move ${c.name} up`} disabled={i === 0} onClick={() => void move(c, -1)}><FaArrowUp size={11} /></button>
            <button className="mn-iconbtn" aria-label={`Move ${c.name} down`} disabled={i === list.length - 1} onClick={() => void move(c, 1)}><FaArrowDown size={11} /></button>
            <Button size="sm" variant="secondary" onClick={() => onEdit(c)}>Edit</Button>
          </div>
        )}
      </div>
    );
  };

  const tops = siblings(categories, null);
  return (
    <div className="mn-cats">
      <p className="mn-note">The order here is the order the menu shows on the counter and on the guest menu. A kitchen station decides where the order slip prints.</p>
      {tops.map((c) => {
        const subs = siblings(categories, c.id);
        return <div key={c.id} className="mn-cat-group">{card(c, tops, false)}{subs.map((s) => card(s, subs, true))}</div>;
      })}
    </div>
  );
}

export function AddonsTab({ groups, canEdit, onEdit, onAdd }: { groups: ModifierGroup[]; canEdit: boolean; onEdit: (g: ModifierGroup) => void; onAdd: () => void }) {
  if (groups.length === 0) return <EmptyState title="No add-on group yet" description="Add-ons are choices on an item, like spice level, extra toppings or a side. Make a group, then tick it on the items that offer it." action={canEdit ? <Button onClick={onAdd}>Add an add-on group</Button> : undefined} />;
  const rule = (g: ModifierGroup) => g.min_select > 0 ? (g.max_select === g.min_select ? `Guest must pick ${g.min_select}` : `Guest must pick at least ${g.min_select}`) : g.max_select ? `Optional, up to ${g.max_select}` : "Optional";
  return (
    <div className="mn-addons">
      {groups.map((g) => (
        <section key={g.id} className={`mn-group ${g.is_active ? "" : "off"}`}>
          <header>
            <div><h3>{g.name}</h3><div className="mn-group-rule"><span className={`mn-pill ${g.min_select > 0 ? "req" : ""}`}>{rule(g)}</span><span className="mn-group-used">Used by {plural(g.item_count, "item")}</span></div></div>
            <span className={`mn-pill ${g.is_active ? "ok" : "off"}`}>{g.is_active ? "Offered" : "Off"}</span>
          </header>
          <ul>{g.modifiers.map((m) => <li key={m.id} className={m.is_active ? "" : "off"}><span>{m.name}{m.is_default ? <em> default</em> : null}</span><b>{m.price_paise ? `+${formatRupees(m.price_paise)}` : "Free"}</b></li>)}</ul>
          {canEdit && <footer><Button size="sm" variant="secondary" onClick={() => onEdit(g)}>Edit</Button></footer>}
        </section>
      ))}
    </div>
  );
}

export function TaxesTab({ taxRates, items, canEdit, onAdd }: { taxRates: TaxRate[]; items: MenuProduct[] | null; canEdit: boolean; onAdd: () => void }) {
  const use = countByTax(items ?? []);
  if (taxRates.length === 0) return <EmptyState title="No tax rate yet" description="Add the GST rates you use, for example 5% for food. Items point to a rate." action={canEdit ? <Button onClick={onAdd}>Add a tax rate</Button> : undefined} />;
  return (
    <div className="d-flex flex-column gap-3">
      {items && use.none > 0 && <div className="mn-alert">{plural(use.none, "item")} {use.none === 1 ? "has" : "have"} no tax rate, so bills charge no GST on {use.none === 1 ? "it" : "them"}. Open the item and pick a rate.</div>}
      <div className="mn-taxes">
        {taxRates.map((t) => {
          const n = use.byId.get(t.id) ?? 0;
          return (
            <section key={t.id} className={`mn-tax-card ${t.is_active ? "" : "off"}`}>
              <div className="mn-tax-rate">{formatBp(t.rate_bp)}</div>
              <div className="mn-tax-name">{t.name}</div>
              <div className="mn-tax-how">{t.is_inclusive ? "Already inside the price" : "Added on top of the price"}</div>
              <div className="mn-tax-use">{n > 0 ? `${plural(n, "item")} use it` : "No item uses it"}</div>
            </section>
          );
        })}
      </div>
      <div className="mn-note">A tax rate cannot be changed after it is made, because old bills point to it. Add a new rate and move the items to it.</div>
    </div>
  );
}
