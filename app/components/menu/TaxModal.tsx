"use client";

import { useState } from "react";
import { menuApi } from "../../lib/api/menuApi";
import { useAction } from "../../lib/useAction";
import { formatRupees, percentToBp } from "../../lib/money";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";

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

  const ok = bp !== null && bp <= 10000;
  const base = 10000; // a 100 rupee item, in paise
  const tax = !ok ? 0 : inclusive ? Math.round(base - (base * 10000) / (10000 + bp)) : Math.round((base * bp) / 10000);
  const modes = [{ v: false, t: "Added on top", d: "Price ₹100, the bill shows ₹100 plus tax." }, { v: true, t: "Already inside the price", d: "Price ₹100 stays ₹100, tax is part of it." }];

  return (
    <Modal open onClose={onClose} title="Add a tax rate" size="md" dirty={!!name || !!percent} dismissible={!busy}
      description="Items point to a tax rate. Make sure the percentage is right before you add it."
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Add tax rate</Button></>}>
      <div className="d-flex flex-column gap-3">
        <div className="mx-g2">
          <FormField label="Name" required error={touched ? nameErr : null}>{(p) => <input className="fv-input" {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="GST 5%" maxLength={100} />}</FormField>
          <FormField label="Rate" required error={touched ? rateErr : null} hint="GST on restaurant food is usually 5%.">{(p) => <div className="mx-suffix"><input className="fv-input" {...p} inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value)} placeholder="5" /><span>%</span></div>}</FormField>
        </div>
        <div>
          <div className="fv-label mb-1">How it is charged</div>
          <div className="mx-g2" role="group" aria-label="How it is charged">
            {modes.map((m) => <button key={m.t} type="button" className={`mx-card ${inclusive === m.v ? "on" : ""}`} aria-pressed={inclusive === m.v} onClick={() => setInclusive(m.v)}><b>{m.t}</b><small>{m.d}</small></button>)}
          </div>
        </div>
        <div className="mx-sum" aria-live="polite">
          <div className="fv-hint mb-2">What a guest pays for a ₹100 item</div>
          <div className="mx-row"><span>Item price</span><b>{formatRupees(inclusive ? base - tax : base)}</b></div>
          <div className="mx-row"><span>{name.trim() || "Tax"}{inclusive ? " (inside the price)" : ""}</span><b>{formatRupees(tax)}</b></div>
          <div className="mx-row total"><b>Guest pays</b><b style={{ color: "var(--accent)" }}>{formatRupees(inclusive ? base : base + tax)}</b></div>
        </div>
        <div className="fv-notice fv-notice-warn">A tax rate cannot be changed after it is made, because old bills point to it. To change it later, add a new rate and move the items.</div>
      </div>
    </Modal>
  );
}
