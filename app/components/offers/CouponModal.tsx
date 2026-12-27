"use client";

import { useState } from "react";
import { FaMagic } from "react-icons/fa";
import { crmApi, type Coupon, type CouponInput } from "../../lib/api/crmApi";
import { formatDateTime } from "../../lib/format";
import { formatRupees, paiseToInput, percentToBp, rupeesToPaise } from "../../lib/money";
import { datePresets, makeCode, offerCap, saving } from "../../lib/offerText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import { CouponTicket } from "./CouponCard";

/** Values a "starter" fills into a new coupon. */
export interface CouponDraft { name?: string; code?: string; kind?: "percent" | "amount"; value?: string; cap?: string; minBill?: string; perCustomer?: string; maxUses?: string; endsInDays?: number }

const pad = (n: number) => String(n).padStart(2, "0");
const toLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const isoToLocal = (iso: string | null) => (iso ? toLocal(new Date(iso)) : "");
const fromLocal = (v: string): string | null => { if (!v) return null; const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };
const whole = (v: string) => (/^[1-9]\d*$/.test(v.trim()) ? Number(v) : null);

export default function CouponModal({ coupon, draft, onClose, onSaved }: { coupon: Coupon | null; draft?: CouponDraft; onClose: () => void; onSaved: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const used = (coupon?.used_count ?? 0) > 0;
  const d = draft ?? {};
  const endDefault = d.endsInDays ? (() => { const e = new Date(); e.setDate(e.getDate() + d.endsInDays); e.setHours(23, 59, 0, 0); return toLocal(e); })() : "";
  const [code, setCode] = useState(coupon?.code ?? d.code ?? "");
  const [name, setName] = useState(coupon?.name ?? d.name ?? "");
  const [kind, setKind] = useState<"percent" | "amount">(coupon?.kind ?? d.kind ?? "percent");
  const [value, setValue] = useState(coupon ? (coupon.kind === "percent" ? String(coupon.value / 100) : paiseToInput(coupon.value)) : d.value ?? "");
  const [cap, setCap] = useState(coupon?.max_discount_paise ? paiseToInput(coupon.max_discount_paise) : d.cap ?? "");
  const [minBill, setMinBill] = useState(coupon?.min_bill_paise ? paiseToInput(coupon.min_bill_paise) : d.minBill ?? "");
  const [startsAt, setStartsAt] = useState(isoToLocal(coupon?.starts_at ?? null));
  const [endsAt, setEndsAt] = useState(coupon ? isoToLocal(coupon.ends_at) : endDefault);
  const [maxUses, setMaxUses] = useState(coupon?.max_uses ? String(coupon.max_uses) : d.maxUses ?? "");
  const [perCustomer, setPerCustomer] = useState(coupon?.max_uses_per_customer ? String(coupon.max_uses_per_customer) : d.perCustomer ?? "");
  const [bill, setBill] = useState("1000");
  const [touched, setTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const valueBp = kind === "percent" ? percentToBp(value) : null;
  const valuePaise = kind === "amount" ? rupeesToPaise(value) : null;
  const capPaise = cap.trim() ? rupeesToPaise(cap) : null;
  const minPaise = minBill.trim() ? rupeesToPaise(minBill) : 0;
  const err = {
    code: /^[A-Za-z0-9_-]{3,30}$/.test(code.trim()) ? null : "Use 3 to 30 letters or digits, like DIWALI10.",
    name: name.trim() ? null : "Give it a short name for your staff.",
    value: kind === "percent" ? (valueBp && valueBp > 0 && valueBp <= 10000 ? null : "Type a percent between 1 and 100.") : (valuePaise && valuePaise > 0 ? null : "Type the amount off, like 100."),
    cap: !cap.trim() || (capPaise ?? 0) > 0 ? null : "Type an amount like 200, or leave empty.",
    minBill: !minBill.trim() || minPaise !== null ? null : "Type an amount like 500, or leave empty.",
    dates: startsAt && endsAt && new Date(endsAt) <= new Date(startsAt) ? "The end must be after the start." : null,
    uses: (!maxUses.trim() || whole(maxUses)) && (!perCustomer.trim() || whole(perCustomer)) ? null : "Use whole numbers, or leave empty.",
  };
  const bad = Object.values(err).some(Boolean);

  const save = async () => {
    setTouched(true); setFormError(null);
    if (bad) return;
    const body: CouponInput = {
      ...(used && coupon ? {} : { code: code.trim().toUpperCase() }),
      name: name.trim(), kind, value: kind === "percent" ? (valueBp as number) : (valuePaise as number),
      max_discount_paise: kind === "percent" && cap.trim() ? capPaise : null,
      min_bill_paise: minBill.trim() ? (minPaise ?? 0) : 0,
      starts_at: fromLocal(startsAt), ends_at: fromLocal(endsAt),
      max_uses: maxUses.trim() ? Number(maxUses) : null, max_uses_per_customer: perCustomer.trim() ? Number(perCustomer) : null,
    };
    const ok = await run(() => (coupon ? crmApi.changeCoupon(coupon.id, body) : crmApi.createCoupon({ ...body, active: true })), {
      success: coupon ? "The coupon was saved." : `${body.code} is ready to use.`, successTitle: "Saved", silent: true, onError: setFormError,
    });
    if (ok) { await onSaved(); onClose(); }
  };

  const preview: Coupon = {
    id: "preview", code: code.trim().toUpperCase() || "YOURCODE", name: name.trim() || "Name of the coupon", description: null, kind,
    value: (kind === "percent" ? valueBp : valuePaise) ?? 0, max_discount_paise: kind === "percent" && (capPaise ?? 0) > 0 ? capPaise : null, min_bill_paise: minPaise ?? 0,
    starts_at: fromLocal(startsAt), ends_at: fromLocal(endsAt), max_uses: whole(maxUses), max_uses_per_customer: whole(perCustomer),
    customer_id: coupon?.customer_id ?? null, customer_name: coupon?.customer_name ?? null, active: true,
    used_count: coupon?.used_count ?? 0, discount_given_paise: coupon?.discount_given_paise ?? 0, created_at: coupon?.created_at ?? new Date().toISOString(),
  };
  const billPaise = rupeesToPaise(bill);
  const sav = value.trim() && !err.value ? saving(preview, billPaise ?? 0) : null;
  const when = preview.starts_at && preview.ends_at ? `${formatDateTime(preview.starts_at)} to ${formatDateTime(preview.ends_at)}`
    : preview.ends_at ? `now until ${formatDateTime(preview.ends_at)}` : preview.starts_at ? `${formatDateTime(preview.starts_at)}, with no end date` : "now, with no end date";

  return (
    <Modal open onClose={onClose} title={coupon ? `Edit ${coupon.code}` : "New coupon"} size="xl" dismissible={!busy} dirty
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>{coupon ? "Save coupon" : "Make coupon"}</Button></>}>
      {formError && <div className="alert alert-danger py-2 mb-3 small">{formError}</div>}
      <div className="of-form">
        <div>
          <section className="of-sec">
            <h5>The offer</h5>
            <FormField label="Name" required error={touched ? err.name : null} hint="Only your staff see this.">
              {(p) => <input className="fv-input" {...p} value={name} maxLength={100} placeholder="Diwali 10% off" autoFocus={!coupon}
                onChange={(e) => setName(e.target.value)} onBlur={() => { if (!coupon && !code.trim() && name.trim()) setCode(makeCode(name)); }} />}
            </FormField>
            <FormField label="Code" required error={touched ? err.code : null} hint={used ? "Already used on a bill, so the code is locked." : "What the guest tells the cashier. Letters and digits only."}>
              {(p) => (
                <div className="of-inline">
                  <input className="fv-input text-uppercase" {...p} value={code} maxLength={30} placeholder="DIWALI10" disabled={used && !!coupon} onChange={(e) => setCode(e.target.value.toUpperCase())} />
                  {!(used && coupon) && <Button variant="secondary" type="button" leftIcon={<FaMagic size={11} />} onClick={() => setCode(makeCode(name || "OFFER"))}>Make one</Button>}
                </div>
              )}
            </FormField>
            <div>
              <div className="small fw-semibold mb-2">What it gives</div>
              <div className="of-seg" role="group" aria-label="What the coupon gives">
                <button type="button" aria-pressed={kind === "percent"} onClick={() => setKind("percent")}>Percent off</button>
                <button type="button" aria-pressed={kind === "amount"} onClick={() => setKind("amount")}>Fixed amount off</button>
              </div>
            </div>
            <div className="row g-3">
              <div className="col-6"><FormField label={kind === "percent" ? "Percent (%)" : "Amount (₹)"} required error={touched ? err.value : null}>
                {(p) => <input className="fv-input" {...p} inputMode="decimal" value={value} placeholder={kind === "percent" ? "10" : "100"} onChange={(e) => setValue(e.target.value)} />}</FormField></div>
              {kind === "percent" && <div className="col-6"><FormField label="Most it can take off (₹)" optional error={touched ? err.cap : null}>
                {(p) => <input className="fv-input" {...p} inputMode="decimal" value={cap} placeholder="200" onChange={(e) => setCap(e.target.value)} />}</FormField></div>}
            </div>
          </section>

          <section className="of-sec">
            <h5>When it works</h5>
            <FormField label="Bill must be at least (₹)" optional error={touched ? err.minBill : null} hint="Measured before the coupon. Empty = any bill.">
              {(p) => <input className="fv-input" {...p} inputMode="decimal" value={minBill} placeholder="500" onChange={(e) => setMinBill(e.target.value)} />}
            </FormField>
            <div>
              <div className="small fw-semibold mb-2">Quick dates</div>
              <div className="of-presets">
                {datePresets().map((p) => (
                  <button key={p.id} type="button" className="of-preset" onClick={() => { setStartsAt(p.starts && p.starts.getTime() - Date.now() > 3_600_000 ? toLocal(p.starts) : ""); setEndsAt(p.ends ? toLocal(p.ends) : ""); }}>{p.label}</button>
                ))}
              </div>
            </div>
            <div className="row g-3">
              <div className="col-12 col-md-6"><FormField label="Starts" optional error={touched ? err.dates : null} hint="Empty = from now.">
                {(p) => <input className="fv-input" {...p} type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />}</FormField></div>
              <div className="col-12 col-md-6"><FormField label="Ends" optional hint="Empty = never ends.">
                {(p) => <input className="fv-input" {...p} type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />}</FormField></div>
            </div>
          </section>

          <section className="of-sec">
            <h5>Limits</h5>
            <div className="row g-3">
              <div className="col-6"><FormField label="Total uses allowed" optional error={touched ? err.uses : null} hint="Empty = unlimited.">
                {(p) => <input className="fv-input" {...p} inputMode="numeric" value={maxUses} placeholder="100" onChange={(e) => setMaxUses(e.target.value)} />}</FormField></div>
              <div className="col-6"><FormField label="Uses per guest" optional hint="Needs a guest on the bill.">
                {(p) => <input className="fv-input" {...p} inputMode="numeric" value={perCustomer} placeholder="1" onChange={(e) => setPerCustomer(e.target.value)} />}</FormField></div>
            </div>
          </section>
        </div>

        <aside className="of-prev" aria-label="Preview">
          <div className="cap-l">How it looks to you</div>
          <CouponTicket coupon={preview} bigText={(kind === "percent" ? valueBp : valuePaise) ? undefined : "—"} />
          <div className="of-box">
            <FormField label="Try a bill of (₹)">
              {(p) => <input className="fv-input" {...p} inputMode="decimal" value={bill} onChange={(e) => setBill(e.target.value)} />}
            </FormField>
            {sav !== null ? (
              <>
                <div className="ln"><span>The guest saves</span><b className="good">{formatRupees(sav)}</b></div>
                <div className="ln"><span>The guest pays</span><b>{formatRupees((billPaise ?? 0) - sav)}</b></div>
              </>
            ) : billPaise && (minPaise ?? 0) > billPaise ? <div className="warn">A bill of {formatRupees(billPaise)} is under the minimum, so the coupon will not work.</div>
              : <div className="text-secondary small">Fill the offer to see what a guest saves.</div>}
          </div>
          <ul className="of-sum">
            <li><span>Works <b>{minPaise ? `on bills of ${formatRupees(minPaise)} or more` : "on any bill"}</b>, valid <b>{when}</b>.</span></li>
            <li><span>{whole(maxUses) ? <><b>{whole(maxUses)}</b> uses in all</> : <b>Unlimited uses</b>}{whole(perCustomer) ? <>, <b>{whole(perCustomer) === 1 ? "once" : `${whole(perCustomer)} times`}</b> per guest.</> : "."}{kind === "percent" && offerCap(preview) ? <> Takes off <b>{offerCap(preview)}</b>.</> : null}</span></li>
            <li><span>The cashier types <b>{preview.code}</b> on the bill.</span></li>
          </ul>
        </aside>
      </div>
    </Modal>
  );
}
