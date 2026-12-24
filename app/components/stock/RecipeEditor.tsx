"use client";

import { useEffect, useMemo, useState } from "react";
import { FaArrowLeft, FaPlus, FaTimes } from "react-icons/fa";
import { useToast } from "../../context/ToastContext";
import type { Recipe, RecipeIn, RecipeLine, StockApi, StockItem, Unit } from "../../lib/api/stockApi";
import { foodCostPercent, fmtNum, lineCostPaise, parseQty, UNIT_SHORT, unitsFor } from "../../lib/stockText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import Select from "../ui/Select";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { errText, Money, useAllItems } from "./shared";

type Line = { key: number; item: string; qty: string; unit: Unit; waste: string };
let seq = 0;
const blank = (): Line => ({ key: ++seq, item: "", qty: "", unit: "g", waste: "" });
const fromServer = (l: RecipeLine): Line => ({ key: ++seq, item: l.stock_item_id, qty: String(l.quantity_display), unit: l.display_unit, waste: l.wastage_percent ? String(l.wastage_percent) : "" });

type State = { base: Line[]; sizes: Record<string, { own: boolean; lines: Line[] }>; addOns: Record<string, Line[]> };
const initial = (r: Recipe): State => ({
  base: r.base.map(fromServer),
  sizes: Object.fromEntries(r.variants.map((v) => [v.id, { own: v.lines.length > 0, lines: v.lines.map(fromServer) }])),
  addOns: Object.fromEntries(r.add_ons.map((a) => [a.id, a.lines.map(fromServer)])),
});

/** The recipe of one dish: what a plate takes from the shelf, per size and per add-on, with the cost and the food cost % shown live. */
export default function RecipeEditor({ api, productId, canEdit, onBack, onSaved, titleHint }: { api: StockApi; productId: string; canEdit: boolean; onBack: () => void; onSaved: () => void; titleHint?: string }) {
  const toast = useToast();
  const { busy, run } = useAction();
  const { items } = useAllItems(api);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [st, setSt] = useState<State | null>(null);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [leave, setLeave] = useState(false);

  useEffect(() => {
    let live = true;
    api.recipe(productId).then((r) => { if (!live) return; const s = initial(r); setRecipe(r); setSt(s); setSaved(JSON.stringify(strip(s))); }).catch((e) => { if (live) setError(errText(e)); });
    return () => { live = false; };
  }, [api, productId]);

  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const dirty = !!st && JSON.stringify(strip(st)) !== saved;
  const editable = canEdit && !!recipe && !recipe.product.track_inventory;

  if (error) return <ErrorState message={error} onRetry={() => { setError(null); onBack(); }} />;
  if (!recipe || !st || !items) return <LoadingState label="Opening the recipe..." />;

  const cost = (lines: Line[]) => lines.reduce((s, l) => { const it = byId.get(l.item); const q = parseQty(l.qty); if (!it || q === null) return s; return s + lineCostPaise(q, l.unit, Number(l.waste) || 0, it.cost_per_unit_paise, it.display_unit); }, 0);
  const baseCost = cost(st.base);
  const price = recipe.product.price_paise;

  const body = (): RecipeIn | string => {
    const conv = (lines: Line[], where: string): RecipeIn["base"] | string => {
      const seen = new Set<string>(); const out: RecipeIn["base"] = [];
      for (const [n, l] of lines.entries()) {
        if (!l.item) return `${where}: choose the item on line ${n + 1}.`;
        if (seen.has(l.item)) return `${where}: ${byId.get(l.item)?.name ?? "an item"} is listed twice. Use one line.`;
        seen.add(l.item);
        const q = parseQty(l.qty); if (q === null) return `${where}: type how much ${byId.get(l.item)?.name ?? "of it"} one plate takes, like 200.`;
        const w = l.waste.trim() === "" ? 0 : Number(l.waste); if (!Number.isFinite(w) || w < 0 || w > 90) return `${where}: trimming loss must be between 0 and 90 percent.`;
        out.push({ stock_item_id: l.item, quantity: q, unit: l.unit, wastage_percent: w });
      }
      return out;
    };
    const base = conv(st.base, "Recipe"); if (typeof base === "string") return base;
    const variants: RecipeIn["variants"] = {};
    for (const v of recipe.variants) { const s = st.sizes[v.id]; if (s?.own && s.lines.length) { const c = conv(s.lines, v.name); if (typeof c === "string") return c; variants[v.id] = c; } }
    const add_ons: RecipeIn["add_ons"] = {};
    for (const a of recipe.add_ons) { const c = conv(st.addOns[a.id] ?? [], a.name); if (typeof c === "string") return c; add_ons[a.id] = c; }
    return { base, variants, add_ons };
  };
  const save = async () => {
    setProblem(null);
    const b = body(); if (typeof b === "string") { setProblem(b); return; }
    const r = await run(() => api.saveRecipe(productId, b), { silent: true, onError: (_m, e) => setProblem(errText(e)) });
    if (r) { const s = initial(r); setRecipe(r); setSt(s); setSaved(JSON.stringify(strip(s))); toast.success(`${r.product.name} will now take its ingredients off the shelf when it is sent to the kitchen.`, "Recipe saved"); onSaved(); }
  };
  const setBase = (lines: Line[]) => setSt({ ...st, base: lines });

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div className="d-flex align-items-center gap-2">
          <Button variant="ghost" size="sm" leftIcon={<FaArrowLeft />} onClick={() => (dirty ? setLeave(true) : onBack())}>All dishes</Button>
          <div><div className="fw-bold" style={{ fontSize: "1.1rem" }}>{recipe.product.name ?? titleHint}</div><div className="text-secondary" style={{ fontSize: "0.82rem" }}>Sells for <Money paise={price} /></div></div>
        </div>
        {editable && <div className="d-flex align-items-center gap-2">{dirty && <span className="text-secondary" style={{ fontSize: "0.82rem" }}>Not saved yet</span>}<Button onClick={() => void save()} loading={busy} disabled={!dirty}>Save recipe</Button></div>}
      </div>

      {recipe.product.track_inventory && <div className="fv-banner fv-banner-warn mb-3" role="status">This dish is counted as a product: each sale takes one off its own count. A recipe too would take the stock twice. Switch the counting off in Menu if you want a recipe.</div>}
      {!canEdit && !recipe.product.track_inventory && <div className="fv-note mb-3">You can look at this recipe. Only an owner or manager can change it.</div>}
      {problem && <div className="fv-banner fv-banner-warn mb-3" role="alert">{problem}</div>}

      <div className="row g-3">
        <div className="col-12 col-xl-8 d-flex flex-column gap-3">
          <Section title="What one plate takes" help={recipe.variants.length ? "Used for every size that has no recipe of its own below." : "Everything that leaves the shelf for one plate."}>
            <Lines lines={st.base} onChange={setBase} items={items} byId={byId} editable={editable} />
          </Section>
          {recipe.variants.map((v) => {
            const s = st.sizes[v.id] ?? { own: false, lines: [] };
            const c = s.own ? cost(s.lines) : baseCost;
            return (
              <Section key={v.id} title={`Size: ${v.name}`} help={s.own ? "This size takes only what is listed here (not the lines above)." : "No separate recipe: this size takes the lines above."} right={<span className="text-secondary" style={{ fontSize: "0.82rem" }}>Sells <Money paise={v.price_paise} /> · costs <Money paise={c} /> · {pct(c, v.price_paise)}</span>}>
                {editable && <label className="d-inline-flex align-items-center gap-2 mb-2" style={{ fontSize: "0.88rem" }}><input type="checkbox" checked={s.own} onChange={(e) => setSt({ ...st, sizes: { ...st.sizes, [v.id]: { own: e.target.checked, lines: e.target.checked && !s.lines.length ? st.base.map((l) => ({ ...l, key: ++seq })) : s.lines } } })} /> This size has its own recipe</label>}
                {s.own && <Lines lines={s.lines} onChange={(lines) => setSt({ ...st, sizes: { ...st.sizes, [v.id]: { own: true, lines } } })} items={items} byId={byId} editable={editable} />}
              </Section>
            );
          })}
          {!!recipe.add_ons.length && (
            <Section title="Add-ons" help="Taken in addition when the guest chooses the add-on. An add-on has one recipe, shared by every dish that offers it.">
              <div className="d-flex flex-column gap-3">
                {recipe.add_ons.map((a) => (
                  <div key={a.id} className="rounded-3 p-2" style={{ border: "1px solid var(--border-color, rgba(0,0,0,.1))" }}>
                    <div className="d-flex justify-content-between gap-2 mb-1"><span className="fw-semibold">{a.name} <span className="text-secondary fw-normal" style={{ fontSize: "0.8rem" }}>{a.group}</span></span><span className="text-secondary" style={{ fontSize: "0.82rem" }}>costs <Money paise={cost(st.addOns[a.id] ?? [])} /></span></div>
                    <Lines lines={st.addOns[a.id] ?? []} onChange={(lines) => setSt({ ...st, addOns: { ...st.addOns, [a.id]: lines } })} items={items} byId={byId} editable={editable} empty="Takes nothing from the shelf." />
                  </div>
                ))}
              </div>
            </Section>
          )}
        </div>
        <div className="col-12 col-xl-4">
          <div className="pos-surface-muted rounded-3 p-3 position-sticky" style={{ top: 12 }}>
            <div className="fw-bold mb-2">The numbers</div>
            <Row k="Selling price" v={<Money paise={price} />} />
            <Row k="Costs you" v={<Money paise={baseCost} strong />} />
            <Row k="You keep" v={<Money paise={price - baseCost} />} />
            <Row k="Food cost" v={<strong style={{ color: (foodCostPercent(baseCost, price) ?? 0) > 40 ? "#b42318" : undefined }}>{baseCost > 0 ? pct(baseCost, price) : "—"}</strong>} />
            <p className="text-secondary mt-3 mb-0" style={{ fontSize: "0.8rem" }}>Cost is worked out from what you paid for each item (the average of your purchases). Trimming loss is the part you throw away while cutting or cooking: 10% means 10% more has to come off the shelf.</p>
          </div>
        </div>
      </div>
      {leave && <ConfirmDialog open title="Leave without saving?" description="The changes you made to this recipe will be lost." confirmLabel="Leave" danger onCancel={() => setLeave(false)} onConfirm={() => { setLeave(false); onBack(); }} />}
    </div>
  );
}

const pct = (cost: number, price: number) => { const p = foodCostPercent(cost, price); return p === null ? "—" : `${p}% food cost`; };
const strip = (s: State) => ({ b: s.base.map(k), s: Object.entries(s.sizes).map(([id, v]) => [id, v.own, v.lines.map(k)]), a: Object.entries(s.addOns).map(([id, l]) => [id, l.map(k)]) });
const k = (l: Line) => [l.item, l.qty, l.unit, l.waste];

const Row = ({ k: key, v }: { k: string; v: React.ReactNode }) => <div className="d-flex justify-content-between py-1" style={{ fontSize: "0.92rem" }}><span className="text-secondary">{key}</span><span>{v}</span></div>;
function Section({ title, help, right, children }: { title: string; help?: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="pos-surface-muted rounded-3 p-3">
      <div className="d-flex flex-wrap justify-content-between align-items-baseline gap-2"><div className="fw-bold">{title}</div>{right}</div>
      {help && <p className="text-secondary mb-2" style={{ fontSize: "0.82rem" }}>{help}</p>}
      {children}
    </div>
  );
}

function Lines({ lines, onChange, items, byId, editable, empty = "Nothing yet. Add the first ingredient." }: { lines: Line[]; onChange: (l: Line[]) => void; items: StockItem[]; byId: Map<string, StockItem>; editable: boolean; empty?: string }) {
  const patch = (key: number, p: Partial<Line>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const pickItem = (key: number, id: string) => { const it = byId.get(id); patch(key, { item: id, ...(it && { unit: it.display_unit === "kg" || it.display_unit === "l" ? (it.display_unit === "kg" ? "g" : "ml") : it.display_unit }) }); };
  if (!lines.length && !editable) return <p className="text-secondary mb-0" style={{ fontSize: "0.88rem" }}>{empty}</p>;
  return (
    <div>
      {!!lines.length && (
        <div className="table-responsive">
          <table className="pos-table w-100" style={{ minWidth: 560 }}>
            <thead><tr><th style={{ width: "36%" }}>Ingredient</th><th>One plate takes</th><th style={{ width: 110 }}>Trimming loss</th><th className="text-end">Costs</th>{editable && <th />}</tr></thead>
            <tbody>
              {lines.map((l) => {
                const it = byId.get(l.item); const q = parseQty(l.qty);
                const units = it ? unitsFor(it.unit) : (["g"] as Unit[]);
                const c = it && q !== null ? lineCostPaise(q, l.unit, Number(l.waste) || 0, it.cost_per_unit_paise, it.display_unit) : null;
                return (
                  <tr key={l.key}>
                    <td>{editable ? <Select value={l.item} onValueChange={(v) => pickItem(l.key, v)} searchable placeholder="Choose the item" aria-label="Ingredient" options={items.map((i) => ({ value: i.id, label: i.name, description: `${i.quantity_text} on the shelf` }))} /> : <span className="fw-semibold">{it?.name ?? "—"}</span>}</td>
                    <td>
                      <div className="d-flex gap-2 align-items-center">
                        <input className="fv-input" style={{ width: 96 }} inputMode="decimal" aria-label="Quantity" placeholder="0" value={l.qty} disabled={!editable} aria-invalid={l.qty !== "" && q === null ? "true" : undefined} onChange={(e) => patch(l.key, { qty: e.target.value })} />
                        {units.length > 1 && editable ? <div style={{ width: 84 }}><Select value={l.unit} onValueChange={(v) => patch(l.key, { unit: v as Unit })} aria-label="Unit" options={units.map((u) => ({ value: u, label: UNIT_SHORT[u] }))} /></div> : <span className="text-secondary">{UNIT_SHORT[l.unit]}</span>}
                      </div>
                    </td>
                    <td><div className="d-flex align-items-center gap-1"><input className="fv-input" style={{ width: 70 }} inputMode="decimal" aria-label="Trimming loss percent" placeholder="0" value={l.waste} disabled={!editable} onChange={(e) => patch(l.key, { waste: e.target.value })} /><span className="text-secondary">%</span></div></td>
                    <td className="text-end">{c !== null ? <Money paise={c} /> : <span className="text-secondary">—</span>}{it && q !== null && <div className="text-secondary" style={{ fontSize: "0.72rem" }}>{fmtNum(q * (1 + (Number(l.waste) || 0) / 100))} {UNIT_SHORT[l.unit]} off the shelf</div>}</td>
                    {editable && <td className="text-end"><Button variant="ghost" size="sm" iconOnly aria-label="Remove this ingredient" onClick={() => onChange(lines.filter((x) => x.key !== l.key))}><FaTimes /></Button></td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {!lines.length && <p className="text-secondary" style={{ fontSize: "0.88rem" }}>{empty}</p>}
      {editable && <Button variant="soft" size="sm" leftIcon={<FaPlus />} onClick={() => onChange([...lines, blank()])}>Add an ingredient</Button>}
    </div>
  );
}
