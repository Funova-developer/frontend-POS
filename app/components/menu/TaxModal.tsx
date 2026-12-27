"use client";

import { useState } from "react";
import { menuApi } from "../../lib/api/menuApi";
import { useAction } from "../../lib/useAction";
import { percentToBp } from "../../lib/money";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Switch from "../setup/Switch";

/** A tax rate cannot be edited after it is made (old bills point to it), so this only creates. */
export default function TaxModal({ outletId, onClose, onSaved }: { outletId?: string; onClose: () => void; onSaved: () => void | Promise<void> }) {
  const { busy, run } = useAction();
  const [name, setName] = useState("");
  const [percent, setPercent] = useState("");
  const [inclusive, setInclusive] = useState(false);
  const [touched, setTouched] = useState(false);
  const bp = percentToBp(percent);
  const rateErr = bp === null ? "Type a percentage like 5 or 2.5." : bp > 10000 ? "A tax rate cannot be more than 100%." : null;
  const nameErr = name.trim() ? null : "Give the tax a name, for example GST 5%.";

  const save = async () => {
    setTouched(true);
    if (nameErr || rateErr || bp === null) return;
    const ok = await run(() => menuApi.createTaxRate({ name: name.trim(), rate_bp: bp, is_inclusive: inclusive }, outletId), { success: "The tax rate was added.", successTitle: "Added" });
    if (ok) { await onSaved(); onClose(); }
  };

  return (
    <Modal open onClose={onClose} title="Add a tax rate" size="sm" dirty={!!name || !!percent} dismissible={!busy}
      description="Items point to a tax rate. A rate cannot be changed later: add a new one and move the items to it."
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Add tax rate</Button></>}>
      <div className="d-flex flex-column gap-3">
        <FormField label="Name" required error={touched ? nameErr : null}>{(p) => <input className="fv-input" {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="GST 5%" maxLength={100} />}</FormField>
        <FormField label="Rate in percent" required error={touched ? rateErr : null} hint="GST on restaurant food is usually 5%.">{(p) => <input className="fv-input" {...p} inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value)} placeholder="5" />}</FormField>
        <Switch checked={inclusive} onChange={setInclusive} label="The price already includes this tax" hint="Off: the tax is added on top of the price." />
      </div>
    </Modal>
  );
}
