"use client";

import { useState } from "react";
import { Category, menuApi } from "../../lib/api/menuApi";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Select from "../ui/Select";
import Switch from "../setup/Switch";

export default function CategoryModal({ category, all, outletId, onClose, onSaved }: { category: Category | null; all: Category[]; outletId?: string; onClose: () => void; onSaved: () => void | Promise<void> }) {
  const { busy, run } = useAction();
  const [name, setName] = useState(category?.name ?? "");
  const [local, setLocal] = useState(category?.name_local ?? "");
  const [station, setStation] = useState(category?.station_code ?? "");
  const [parent, setParent] = useState(category?.parent_id ?? "");
  const [active, setActive] = useState(category?.is_active ?? true);
  const [touched, setTouched] = useState(false);
  const nameErr = name.trim() ? null : "Give the category a name, for example Starters.";
  const stationErr = station.trim() && !/^[a-z0-9_-]{1,30}$/.test(station.trim()) ? "Use small letters, numbers, - or _ only, like kitchen or tandoor." : null;
  const parents = all.filter((c) => c.id !== category?.id && !c.parent_id);

  const save = async () => {
    setTouched(true);
    if (nameErr || stationErr) return;
    const body = { name: name.trim(), name_local: local.trim() || null, station_code: station.trim() || null, parent_id: parent || null, is_active: active };
    const ok = await run(() => (category ? menuApi.updateCategory(category.id, body, outletId) : menuApi.createCategory(body, outletId)), { success: category ? "The category was saved." : "The category was added.", successTitle: "Saved" });
    if (ok) { await onSaved(); onClose(); }
  };

  const stations = ["kitchen", "tandoor", "bar"];
  return (
    <Modal open onClose={onClose} title={category ? "Edit category" : "Add a category"} size="md" dismissible={!busy} dirty
      description="Categories group the menu and decide which kitchen station makes the items."
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>{category ? "Save category" : "Add category"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        <div className="mx-g2">
          <FormField label="Name" required error={touched ? nameErr : null}>{(p) => <input className="fv-input" {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={150} placeholder="Starters" />}</FormField>
          <FormField label="Name in Hindi" optional hint="Shown on bilingual bills and menus.">{(p) => <input className="fv-input" {...p} value={local} onChange={(e) => setLocal(e.target.value)} maxLength={150} />}</FormField>
        </div>
        <FormField label="Kitchen station" optional error={touched ? stationErr : null} hint="Kitchen slips are split by station, so the tandoor only sees its own items.">{(p) => <>
          <div className="mx-chips mb-2">{stations.map((c) => <button key={c} type="button" className={`mx-chip ${station === c ? "on" : ""}`} aria-pressed={station === c} onClick={() => setStation(station === c ? "" : c)}>{c}</button>)}</div>
          <input className="fv-input" {...p} value={station} onChange={(e) => setStation(e.target.value)} placeholder="or type your own" />
        </>}</FormField>
        {parents.length > 0 && (
          <FormField label="Inside another category" optional>{(p) => (
            <Select id={p.id} value={parent} onValueChange={setParent} placeholder="None, this is a main category" options={[{ value: "", label: "None, this is a main category" }, ...parents.map((c) => ({ value: c.id, label: c.name }))]} />
          )}</FormField>
        )}
        <div className="mx-toggle"><Switch checked={active} onChange={setActive} label="Show on sales screens" hint="Off hides the category and its items at the counter, but keeps them." /></div>
      </div>
    </Modal>
  );
}
