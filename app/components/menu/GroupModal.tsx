"use client";

import { useState } from "react";
import { FaPlus, FaTrash } from "react-icons/fa";
import { Diet, ModifierGroup, ModifierInput, menuApi } from "../../lib/api/menuApi";
import { paiseToInput, rupeesToPaise } from "../../lib/money";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import Switch from "../setup/Switch";

interface Row { key: number; id?: string; name: string; price: string; diet: string; is_default: boolean }
const DIETS = [{ value: "", label: "No mark" }, { value: "veg", label: "Veg" }, { value: "non_veg", label: "Non-veg" }, { value: "egg", label: "Egg" }, { value: "vegan", label: "Vegan" }];

/** An add-on group is a set of choices an item can offer: "Spice level", "Extra toppings", "Choose a side". */
export default function GroupModal({ group, outletId, onClose, onSaved }: { group: ModifierGroup | null; outletId?: string; onClose: () => void; onSaved: () => void | Promise<void> }) {
  const { busy, run } = useAction();
  let next = 0;
  const [name, setName] = useState(group?.name ?? "");
  const [local, setLocal] = useState(group?.name_local ?? "");
  const [min, setMin] = useState(String(group?.min_select ?? 0));
  const [max, setMax] = useState(group?.max_select ? String(group.max_select) : "");
  const [active, setActive] = useState(group?.is_active ?? true);
  const [rows, setRows] = useState<Row[]>(() =>
    group?.modifiers.length
      ? group.modifiers.map((m) => ({ key: next++, id: m.id, name: m.name, price: m.price_paise ? paiseToInput(m.price_paise) : "", diet: m.diet ?? "", is_default: m.is_default }))
      : [{ key: next++, name: "", price: "", diet: "", is_default: false }, { key: next++, name: "", price: "", diet: "", is_default: false }]
  );
  const [touched, setTouched] = useState(false);
  const [counter, setCounter] = useState(100);

  const filled = rows.filter((r) => r.name.trim());
  const minN = Number(min);
  const maxN = max.trim() === "" ? null : Number(max);
  const nameErr = name.trim() ? null : "Give the group a name, for example Spice level.";
  const rowsErr = filled.length === 0 ? "Add at least one choice." : filled.some((r) => r.price.trim() && rupeesToPaise(r.price) === null) ? "A price is not a valid amount. Leave it empty for no extra charge." : null;
  const limitErr = !Number.isInteger(minN) || minN < 0 ? "The least choices must be 0 or more." : maxN !== null && (!Number.isInteger(maxN) || maxN < 1) ? "The most choices must be 1 or more, or empty for no limit." : maxN !== null && maxN < minN ? "The most cannot be less than the least." : minN > filled.length ? "The guest cannot be asked for more choices than there are." : null;

  const setRow = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const save = async () => {
    setTouched(true);
    if (nameErr || rowsErr || limitErr) return;
    const modifiers: ModifierInput[] = filled.map((r, i) => ({
      ...(r.id ? { id: r.id } : {}), name: r.name.trim(), price_paise: r.price.trim() ? (rupeesToPaise(r.price) as number) : 0,
      diet: (r.diet || null) as Diet | null, is_default: r.is_default, sort_order: i,
    }));
    const body = { name: name.trim(), name_local: local.trim() || null, min_select: minN, max_select: maxN, is_active: active, modifiers };
    const ok = await run(() => (group ? menuApi.updateModifierGroup(group.id, body, outletId) : menuApi.createModifierGroup(body, outletId)), { success: "The add-on group was saved.", successTitle: "Saved" });
    if (ok) { await onSaved(); onClose(); }
  };

  return (
    <Modal open onClose={onClose} title={group ? "Edit add-on group" : "Add an add-on group"} size="lg" dismissible={!busy} dirty
      description="A set of choices that items can offer, such as spice level or extra toppings. Attach the group to items from the item's page."
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>{group ? "Save" : "Add group"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        <div className="row g-3">
          <div className="col-12 col-md-6"><FormField label="Group name" required error={touched ? nameErr : null}>{(p) => <input className="fv-input" {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />}</FormField></div>
          <div className="col-12 col-md-6"><FormField label="Name in Hindi" optional>{(p) => <input className="fv-input" {...p} value={local} onChange={(e) => setLocal(e.target.value)} maxLength={100} />}</FormField></div>
          <div className="col-6"><FormField label="Guest must choose at least" error={touched ? limitErr : null} hint="0 means the choice is optional.">{(p) => <input className="fv-input" {...p} inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} />}</FormField></div>
          <div className="col-6"><FormField label="At most" optional hint="Empty means no limit.">{(p) => <input className="fv-input" {...p} inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value)} />}</FormField></div>
        </div>
        <div>
          <div className="fv-label mb-2">Choices{touched && rowsErr && <span className="fv-error d-block">{rowsErr}</span>}</div>
          <div className="d-flex flex-column gap-2">
            {rows.map((r) => (
              <div key={r.key} className="d-flex flex-wrap align-items-center gap-2">
                <input className="fv-input" style={{ flex: "2 1 160px" }} aria-label="Choice name" placeholder="Choice, e.g. Extra cheese" value={r.name} onChange={(e) => setRow(r.key, { name: e.target.value })} maxLength={100} />
                <input className="fv-input" style={{ flex: "1 1 90px", maxWidth: 120 }} aria-label="Extra price in rupees" placeholder="Extra ₹" inputMode="decimal" value={r.price} onChange={(e) => setRow(r.key, { price: e.target.value })} />
                <div style={{ flex: "1 1 110px", maxWidth: 140 }}><Select size="sm" aria-label="Veg mark" value={r.diet} onValueChange={(v) => setRow(r.key, { diet: v })} options={DIETS} /></div>
                <label className="d-flex align-items-center gap-1 small"><input type="checkbox" checked={r.is_default} onChange={(e) => setRow(r.key, { is_default: e.target.checked })} /> Chosen already</label>
                <Button size="sm" variant="ghost" iconOnly aria-label="Remove this choice" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} disabled={rows.length <= 1}><FaTrash size={11} /></Button>
              </div>
            ))}
          </div>
          <Button size="sm" variant="soft" className="mt-2" leftIcon={<FaPlus size={10} />} onClick={() => { setCounter((c) => c + 1); setRows((rs) => [...rs, { key: counter, name: "", price: "", diet: "", is_default: false }]); }}>Add a choice</Button>
        </div>
        <Switch checked={active} onChange={setActive} label="Offer this group" hint="Off hides the whole group from sales screens." />
      </div>
    </Modal>
  );
}
