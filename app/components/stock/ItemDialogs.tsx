"use client";

import { useMemo, useState } from "react";
import { useToast } from "../../context/ToastContext";
import { useAction } from "../../lib/useAction";
import { rupeesToPaise, paiseToInput } from "../../lib/money";
import type { AdjustReason, StockApi, StockItem, StockItemDetail, Unit, WasteReason } from "../../lib/api/stockApi";
import { ADJUST_REASONS, fmtNum, parseQty, reasonText, UNIT_NAME, WASTE_REASONS } from "../../lib/stockText";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import { errText, QtyInput } from "./shared";

const UNIT_CHOICES: Unit[] = ["kg", "g", "l", "ml", "pcs"];

/** Add a stock item, or change one. The unit of an existing item cannot change (its history would stop making sense). */
export function ItemForm({ api, item, groups, canOpening, onClose, onSaved }: { api: StockApi; item: StockItem | null; groups: string[]; canOpening: boolean; onClose: () => void; onSaved: (i: StockItemDetail) => void }) {
  const { busy, run } = useAction();
  const [name, setName] = useState(item?.name ?? "");
  const [unit, setUnit] = useState<Unit>(item?.display_unit ?? "kg");
  const [group, setGroup] = useState(item?.group_name ?? "");
  const [sku, setSku] = useState(item?.sku ?? "");
  const [low, setLow] = useState(item ? fmtNum(item.reorder_level_display) : "");
  const [cost, setCost] = useState(item ? paiseToInput(item.cost_per_unit_paise) : "");
  const [open, setOpen] = useState("");
  const [note, setNote] = useState(item?.note ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const nameErr = touched && !name.trim() ? "Give the item a name." : null;
  const lowN = low.trim() === "" ? 0 : parseQty(low, { allowZero: true });
  const costP = cost.trim() === "" ? 0 : rupeesToPaise(cost);
  const openN = open.trim() === "" ? 0 : parseQty(open, { allowZero: true });
  const bad = !name.trim() || lowN === null || costP === null || openN === null;
  const save = async () => {
    setTouched(true); setProblem(null);
    if (bad) return;
    const r = await run(() => item
      ? api.editItem(item.id, { name: name.trim(), sku: sku.trim() || null, group_name: group.trim() || null, reorder_level: lowN!, cost_per_unit_paise: costP!, note: note.trim() || null })
      : api.addItem({ name: name.trim(), unit, sku: sku.trim() || null, group_name: group.trim() || null, reorder_level: lowN!, cost_per_unit_paise: costP!, note: note.trim() || null, ...(openN! > 0 && { opening_quantity: openN! }) }),
      { silent: true, onError: (_m, e) => setProblem(errText(e)) });
    if (r) onSaved(r);
  };
  const per = UNIT_NAME[unit].replace(/ \(.*/, "").replace("kilograms", "kg").replace("litres", "litre").replace("grams", "gram").replace("millilitres", "ml");
  return (
    <Modal open onClose={onClose} title={item ? `Change ${item.name}` : "Add a stock item"} size="md" dirty={!!name || !!open} dismissible={!busy}
      description="Anything kept on a shelf: an ingredient like paneer, or something that is only used up like ketchup, tissue or gas."
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>{item ? "Save changes" : "Add item"}</Button></>}>
      <div className="row g-3">
        <div className="col-12"><FormField label="Name" required error={nameErr}>{(p) => <input {...p} className="fv-input" value={name} maxLength={150} onChange={(e) => setName(e.target.value)} placeholder="Paneer, Tomato ketchup, Burger bun" autoFocus />}</FormField></div>
        <div className="col-12 col-sm-6">
          <FormField label="Kept in" required hint={item ? "The unit cannot be changed once the item exists." : "Pick kg for things you weigh, litres for liquids, pieces for things you count."}>
            {(p) => <Select id={p.id} value={unit} onValueChange={(v) => setUnit(v as Unit)} disabled={!!item} options={UNIT_CHOICES.map((u) => ({ value: u, label: UNIT_NAME[u] }))} />}
          </FormField>
        </div>
        <div className="col-12 col-sm-6">
          <FormField label="Heading" optional hint="Used to sort the list: Dairy, Sauces, Packaging.">
            {(p) => <><input {...p} className="fv-input" list="stock-groups" value={group} maxLength={60} onChange={(e) => setGroup(e.target.value)} /><datalist id="stock-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist></>}
          </FormField>
        </div>
        <div className="col-12 col-sm-6">
          <FormField label={`Tell me when it is running low (${unit})`} optional error={lowN === null ? "Type a number, like 2 or 0.5." : null}>{(p) => <input {...p} className="fv-input" inputMode="decimal" value={low} onChange={(e) => setLow(e.target.value)} placeholder="0" />}</FormField>
        </div>
        <div className="col-12 col-sm-6">
          <FormField label={`Usual price per ${per} (₹)`} optional error={costP === null ? "Type an amount, like 400 or 399.50." : null} hint="The first purchase replaces this with the real price.">{(p) => <input {...p} className="fv-input" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0" />}</FormField>
        </div>
        {!item && canOpening && (
          <div className="col-12"><FormField label={`How much is on the shelf now (${unit})`} optional error={openN === null ? "Type a number, like 5 or 2.5." : null} hint="It is written to the history as opening stock.">{(p) => <input {...p} className="fv-input" inputMode="decimal" value={open} onChange={(e) => setOpen(e.target.value)} placeholder="0" />}</FormField></div>
        )}
        <div className="col-12 col-sm-5"><FormField label="Your code" optional>{(p) => <input {...p} className="fv-input" value={sku} maxLength={40} onChange={(e) => setSku(e.target.value)} />}</FormField></div>
        <div className="col-12 col-sm-7"><FormField label="Note" optional>{(p) => <input {...p} className="fv-input" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />}</FormField></div>
        {problem && <div className="col-12"><div className="fv-banner fv-banner-warn" role="alert">{problem}</div></div>}
      </div>
    </Modal>
  );
}

/** Correct the shelf after looking at it, or add and remove an amount. */
export function AdjustDialog({ api, item, onClose, onDone }: { api: StockApi; item: StockItem; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [mode, setMode] = useState<"set" | "add" | "remove">("set");
  const [qty, setQty] = useState("");
  const [unit, setUnit] = useState<Unit>(item.display_unit);
  const [reason, setReason] = useState<AdjustReason>("recount");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const n = parseQty(qty, { allowZero: mode === "set" });
  const MODES: Array<{ id: typeof mode; label: string; help: string }> = [
    { id: "set", label: "I counted it", help: "Type what you see on the shelf. The difference is worked out for you." },
    { id: "add", label: "Add some", help: "More came in or was found." },
    { id: "remove", label: "Take some off", help: "Something is missing or was damaged." },
  ];
  const save = async () => {
    if (n === null) { setProblem("Type how much, like 2 or 0.5."); return; }
    const r = await run(() => api.adjust({ item_id: item.id, mode, quantity: n, unit, reason, note: note.trim() || null }), { silent: true, onError: (_m, e) => setProblem(errText(e)) });
    if (r) { toast.success(`${item.name} now shows ${r.quantity_text}.`, "Stock corrected"); onDone(); }
  };
  return (
    <Modal open onClose={onClose} title={`Correct ${item.name}`} size="md" description={`On the shelf now: ${item.quantity_text}.`} dismissible={!busy} dirty={!!qty}
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Save</Button></>}>
      <div className="d-flex flex-wrap gap-2 mb-3" role="tablist">
        {MODES.map((m) => <button key={m.id} type="button" role="tab" aria-selected={mode === m.id} className={`pos-pill ${mode === m.id ? "active" : ""}`} onClick={() => { setMode(m.id); setReason(m.id === "set" ? "recount" : m.id === "add" ? "found" : "damaged"); }}>{m.label}</button>)}
      </div>
      <p className="text-secondary" style={{ fontSize: "0.85rem" }}>{MODES.find((m) => m.id === mode)!.help}</p>
      <div className="row g-3">
        <div className="col-12 col-sm-7"><FormField label={mode === "set" ? "What is on the shelf" : "How much"} required>{(p) => <QtyInput id={p.id} value={qty} onChange={setQty} unit={unit} onUnit={setUnit} base={item.unit} invalid={qty !== "" && n === null} />}</FormField></div>
        <div className="col-12 col-sm-5"><FormField label="Why" required>{(p) => <Select id={p.id} value={reason} onValueChange={(v) => setReason(v as AdjustReason)} options={ADJUST_REASONS.map((r) => ({ value: r, label: reasonText[r] }))} />}</FormField></div>
        <div className="col-12"><FormField label="Note" optional>{(p) => <input {...p} className="fv-input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />}</FormField></div>
        {problem && <div className="col-12"><div className="fv-banner fv-banner-warn" role="alert">{problem}</div></div>}
      </div>
    </Modal>
  );
}

/** Write off stock that was spoiled, expired, spilled... or a whole cooked dish that was thrown away. */
export function WasteDialog({ api, items, item, dishes, onClose, onDone }: {
  api: StockApi; items: StockItem[]; item?: StockItem | null; dishes: Array<{ id: string; name: string }>; onClose: () => void; onDone: () => void;
}) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [what, setWhat] = useState<"item" | "dish">("item");
  const [itemId, setItemId] = useState(item?.id ?? "");
  const [dishId, setDishId] = useState("");
  const [qty, setQty] = useState("");
  const [unit, setUnit] = useState<Unit>(item?.display_unit ?? "kg");
  const [reason, setReason] = useState<WasteReason>("spoiled");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const chosen = useMemo(() => items.find((i) => i.id === itemId) ?? null, [items, itemId]);
  const n = parseQty(qty);
  const pick = (id: string) => { setItemId(id); const it = items.find((i) => i.id === id); if (it) setUnit(it.display_unit); };
  const save = async () => {
    setProblem(null);
    if (n === null) { setProblem(what === "item" ? "Type how much was wasted, like 250 or 1.5." : "Type how many plates, like 1 or 2."); return; }
    if (what === "item" && !chosen) { setProblem("Choose the item."); return; }
    if (what === "dish" && !dishId) { setProblem("Choose the dish."); return; }
    const r = await run(async (): Promise<unknown> => what === "item"
      ? api.waste({ item_id: itemId, quantity: n, unit, reason, note: note.trim() || null })
      : api.wasteDish({ product_id: dishId, portions: n, reason, note: note.trim() || null }),
      { silent: true, onError: (_m, e) => setProblem(errText(e)) });
    if (r) { toast.success(what === "item" ? `${fmtNum(n)} ${unit} of ${chosen!.name} is written off.` : "The dish is written off from its recipe.", "Waste recorded"); onDone(); }
  };
  return (
    <Modal open onClose={onClose} title="Record waste" size="md" description="Spoiled, expired, spilled or thrown away. It leaves the shelf and shows in the waste report." dismissible={!busy} dirty={!!qty}
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="danger" onClick={() => void save()} loading={busy}>Write off</Button></>}>
      {!item && (
        <div className="d-flex gap-2 mb-3" role="tablist">
          <button type="button" role="tab" aria-selected={what === "item"} className={`pos-pill ${what === "item" ? "active" : ""}`} onClick={() => { setWhat("item"); setProblem(null); }}>An item</button>
          <button type="button" role="tab" aria-selected={what === "dish"} className={`pos-pill ${what === "dish" ? "active" : ""}`} onClick={() => { setWhat("dish"); setProblem(null); }}>A cooked dish</button>
        </div>
      )}
      <div className="row g-3">
        {what === "item" ? (
          <>
            <div className="col-12"><FormField label="Item" required>{(p) => <Select id={p.id} value={itemId} onValueChange={pick} searchable placeholder="Choose the item" disabled={!!item} options={items.map((i) => ({ value: i.id, label: i.name, description: `${i.quantity_text} on the shelf` }))} />}</FormField></div>
            <div className="col-12 col-sm-7"><FormField label="How much" required>{(p) => <QtyInput id={p.id} value={qty} onChange={setQty} unit={unit} onUnit={setUnit} base={chosen?.unit ?? "g"} invalid={qty !== "" && n === null} />}</FormField></div>
          </>
        ) : (
          <>
            <div className="col-12"><FormField label="Dish" required hint="Everything its recipe needs is taken off the shelf. A dish without a recipe cannot be written off this way.">{(p) => <Select id={p.id} value={dishId} onValueChange={setDishId} searchable placeholder="Choose the dish" options={dishes.map((d) => ({ value: d.id, label: d.name }))} />}</FormField></div>
            <div className="col-12 col-sm-7"><FormField label="How many plates" required>{(p) => <input {...p} className="fv-input" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="1" />}</FormField></div>
          </>
        )}
        <div className="col-12 col-sm-5"><FormField label="Why" required>{(p) => <Select id={p.id} value={reason} onValueChange={(v) => setReason(v as WasteReason)} options={WASTE_REASONS.map((r) => ({ value: r, label: reasonText[r] }))} />}</FormField></div>
        <div className="col-12"><FormField label="Note" optional>{(p) => <input {...p} className="fv-input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Fridge was off, tray dropped..." />}</FormField></div>
        {problem && <div className="col-12"><div className="fv-banner fv-banner-warn" role="alert">{problem}</div></div>}
      </div>
    </Modal>
  );
}
