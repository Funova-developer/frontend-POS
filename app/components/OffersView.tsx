"use client";

import { useCallback, useEffect, useState } from "react";
import { FaGift, FaPlus, FaTrash } from "react-icons/fa";
import { crmApi, type Coupon, type CouponInput, type CouponState, type LoyaltySettings, type Tier } from "../lib/api/crmApi";
import { ApiError } from "../lib/apiClient";
import { couponLook, multiplierText } from "../lib/crmText";
import { formatDate } from "../lib/format";
import { formatBp, formatRupees, paiseToInput, percentToBp, rupeesToPaise } from "../lib/money";
import { useAction } from "../lib/useAction";
import { useFeatures } from "../lib/useFeatures";
import { useTabParam } from "../lib/useTabParam";
import PageHeader from "./PageHeader";
import Button from "./ui/Button";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import StatusChip from "./ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

const TABS = ["coupons", "loyalty"] as const;

/** Offers: coupons and the loyalty program. Each part shows only when the business plan has it. */
export default function OffersView() {
  const features = useFeatures();
  const [tab, setTab] = useTabParam(TABS);
  const hasCoupons = features.on("coupons");
  const hasLoyalty = features.on("loyalty");

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge="Offers" title="Coupons and loyalty" icon={<FaGift />}
        subtitle="Make coupons the cashier can apply on a bill, and decide how guests earn and spend loyalty points." />
      {!features.ready ? <LoadingState label="Checking your plan..." /> : (
        <div className="pos-surface p-3 p-md-4">
          <div className="d-flex gap-2 mb-3" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "coupons"} className={`pos-pill ${tab === "coupons" ? "active" : ""}`} onClick={() => setTab("coupons")}>Coupons</button>
            <button type="button" role="tab" aria-selected={tab === "loyalty"} className={`pos-pill ${tab === "loyalty" ? "active" : ""}`} onClick={() => setTab("loyalty")}>Loyalty points</button>
          </div>
          {tab === "coupons" ? (hasCoupons ? <CouponsTab /> : <NotInPlan what="Coupons" />) : hasLoyalty ? <LoyaltyTab /> : <NotInPlan what="Loyalty points" />}
        </div>
      )}
    </div>
  );
}

function NotInPlan({ what }: { what: string }) {
  return <EmptyState title={`${what} are not part of your plan`} description="Ask Funova to switch this on for your business. Nothing else changes until then." />;
}

// ---------------------------------------------------------------- coupons

const STATES: { id: CouponState; label: string }[] = [{ id: "all", label: "All" }, { id: "active", label: "Live" }, { id: "off", label: "Switched off" }, { id: "ended", label: "Ended" }];

function CouponsTab() {
  const [state, setState] = useState<CouponState>("all");
  const [rows, setRows] = useState<Coupon[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Coupon | "new" | null>(null);
  const { run } = useAction();

  const load = useCallback(async () => {
    try { setRows((await crmApi.coupons(state)).data); setError(null); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the coupons."); }
  }, [state]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const toggle = async (c: Coupon) => {
    const ok = await run(() => crmApi.changeCoupon(c.id, { active: !c.active }), { success: c.active ? `${c.code} is switched off.` : `${c.code} is live again.`, successTitle: "Saved" });
    if (ok) await load();
  };

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div className="d-flex flex-wrap gap-2">
          {STATES.map((s) => <button key={s.id} type="button" className={`pos-pill ${state === s.id ? "active" : ""}`} style={{ minHeight: 34, fontSize: "0.8rem" }} onClick={() => setState(s.id)}>{s.label}</button>)}
        </div>
        <Button leftIcon={<FaPlus size={11} />} onClick={() => setEditing("new")}>New coupon</Button>
      </div>
      {error ? <ErrorState message={error} onRetry={() => void load()} /> : rows === null ? <LoadingState label="Loading coupons..." /> : rows.length === 0 ? (
        <EmptyState title={state === "all" ? "No coupons yet" : "No coupons here"} description={state === "all" ? "Make one, for example 10% off up to ₹200. The cashier types its code on the bill." : "Try another filter."}
          action={state === "all" ? <Button onClick={() => setEditing("new")}>New coupon</Button> : undefined} />
      ) : (
        <div className="table-responsive">
          <table className="table pos-table align-middle mb-0">
            <thead><tr><th>Code</th><th>Offer</th><th>Rules</th><th>Used</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map((c) => {
                const look = couponLook(c);
                return (
                  <tr key={c.id}>
                    <td><code className="fw-bold">{c.code}</code><div className="small text-secondary">{c.name}</div></td>
                    <td className="fw-semibold">{c.kind === "percent" ? `${formatBp(c.value)} off` : `${formatRupees(c.value)} off`}{c.kind === "percent" && c.max_discount_paise ? <div className="small text-secondary fw-normal">up to {formatRupees(c.max_discount_paise)}</div> : null}</td>
                    <td className="small">
                      {c.min_bill_paise ? <div>Bill of {formatRupees(c.min_bill_paise)} or more</div> : null}
                      {c.ends_at ? <div>Until {formatDate(c.ends_at)}</div> : null}
                      {c.max_uses_per_customer ? <div>{c.max_uses_per_customer} per customer</div> : null}
                      {c.customer_name ? <div>Only for {c.customer_name}</div> : null}
                      {!c.min_bill_paise && !c.ends_at && !c.max_uses_per_customer && !c.customer_name ? <span className="text-secondary">No limits</span> : null}
                    </td>
                    <td className="small tabular-nums">{c.used_count}{c.max_uses ? ` of ${c.max_uses}` : ""}{c.discount_given_paise ? <div className="text-secondary">{formatRupees(c.discount_given_paise)} given</div> : null}</td>
                    <td><StatusChip tone={look.tone}>{look.label}</StatusChip></td>
                    <td className="text-end text-nowrap">
                      <Button size="sm" variant="secondary" className="me-1" onClick={() => setEditing(c)}>Edit</Button>
                      <Button size="sm" variant={c.active ? "danger-soft" : "success-soft"} onClick={() => void toggle(c)}>{c.active ? "Switch off" : "Switch on"}</Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing && <CouponModal coupon={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={load} />}
    </>
  );
}

const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null);

function CouponModal({ coupon, onClose, onSaved }: { coupon: Coupon | null; onClose: () => void; onSaved: () => void | Promise<void> }) {
  const { run, busy } = useAction();
  const used = (coupon?.used_count ?? 0) > 0;
  const [code, setCode] = useState(coupon?.code ?? "");
  const [name, setName] = useState(coupon?.name ?? "");
  const [kind, setKind] = useState<"percent" | "amount">(coupon?.kind ?? "percent");
  const [value, setValue] = useState(coupon ? (coupon.kind === "percent" ? String(coupon.value / 100) : paiseToInput(coupon.value)) : "");
  const [cap, setCap] = useState(coupon?.max_discount_paise ? paiseToInput(coupon.max_discount_paise) : "");
  const [minBill, setMinBill] = useState(coupon?.min_bill_paise ? paiseToInput(coupon.min_bill_paise) : "");
  const [startsAt, setStartsAt] = useState(toLocal(coupon?.starts_at ?? null));
  const [endsAt, setEndsAt] = useState(toLocal(coupon?.ends_at ?? null));
  const [maxUses, setMaxUses] = useState(coupon?.max_uses ? String(coupon.max_uses) : "");
  const [perCustomer, setPerCustomer] = useState(coupon?.max_uses_per_customer ? String(coupon.max_uses_per_customer) : "");
  const [touched, setTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const valueBp = kind === "percent" ? percentToBp(value) : null;
  const valuePaise = kind === "amount" ? rupeesToPaise(value) : null;
  const err = {
    code: /^[A-Za-z0-9_-]{3,30}$/.test(code.trim()) ? null : "Use 3 to 30 letters or digits, like DIWALI10.",
    name: name.trim() ? null : "Give it a short name for your staff.",
    value: kind === "percent" ? (valueBp && valueBp > 0 && valueBp <= 10000 ? null : "Type a percent between 1 and 100.") : (valuePaise && valuePaise > 0 ? null : "Type the amount off, like 100."),
    cap: !cap.trim() || (rupeesToPaise(cap) ?? 0) > 0 ? null : "Type an amount like 200, or leave empty.",
    minBill: !minBill.trim() || rupeesToPaise(minBill) !== null ? null : "Type an amount like 500, or leave empty.",
    dates: startsAt && endsAt && new Date(endsAt) <= new Date(startsAt) ? "The end must be after the start." : null,
    uses: (!maxUses.trim() || /^[1-9]\d*$/.test(maxUses.trim())) && (!perCustomer.trim() || /^[1-9]\d*$/.test(perCustomer.trim())) ? null : "Use whole numbers, or leave empty.",
  };
  const bad = Object.values(err).some(Boolean);

  const save = async () => {
    setTouched(true); setFormError(null);
    if (bad) return;
    const body: CouponInput = {
      ...(used && coupon ? {} : { code: code.trim().toUpperCase() }),
      name: name.trim(), kind, value: kind === "percent" ? (valueBp as number) : (valuePaise as number),
      max_discount_paise: kind === "percent" && cap.trim() ? rupeesToPaise(cap) : null,
      min_bill_paise: minBill.trim() ? (rupeesToPaise(minBill) ?? 0) : 0,
      starts_at: fromLocal(startsAt), ends_at: fromLocal(endsAt),
      max_uses: maxUses.trim() ? Number(maxUses) : null, max_uses_per_customer: perCustomer.trim() ? Number(perCustomer) : null,
    };
    const ok = await run(() => (coupon ? crmApi.changeCoupon(coupon.id, body) : crmApi.createCoupon({ ...body, active: true })), {
      success: coupon ? "The coupon was saved." : `${body.code} is ready to use.`, successTitle: "Saved", silent: true, onError: setFormError,
    });
    if (ok) { await onSaved(); onClose(); }
  };

  return (
    <Modal open onClose={onClose} title={coupon ? `Edit ${coupon.code}` : "New coupon"} size="lg" dismissible={!busy} dirty
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void save()} loading={busy}>{coupon ? "Save" : "Make coupon"}</Button></>}>
      <div className="d-flex flex-column gap-3">
        {formError && <div className="alert alert-danger py-2 mb-0 small">{formError}</div>}
        <div className="row g-3">
          <div className="col-12 col-md-5"><FormField label="Code" required error={touched ? err.code : null} hint={used ? "Already used on a bill, so the code is locked." : "What the guest tells the cashier."}>{(p) => <input className="fv-input text-uppercase" {...p} value={code} disabled={used} maxLength={30} onChange={(e) => setCode(e.target.value)} placeholder="DIWALI10" />}</FormField></div>
          <div className="col-12 col-md-7"><FormField label="Name" required error={touched ? err.name : null} hint="Only your staff see this.">{(p) => <input className="fv-input" {...p} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="Diwali 10% off" />}</FormField></div>
        </div>
        <div>
          <div className="small fw-semibold mb-1">What it gives</div>
          <div className="d-flex gap-2 mb-2">
            <button type="button" className={`pos-pill ${kind === "percent" ? "active" : ""}`} onClick={() => setKind("percent")}>Percent off</button>
            <button type="button" className={`pos-pill ${kind === "amount" ? "active" : ""}`} onClick={() => setKind("amount")}>Fixed amount off</button>
          </div>
          <div className="row g-3">
            <div className="col-6"><FormField label={kind === "percent" ? "Percent (%)" : "Amount (₹)"} required error={touched ? err.value : null}>{(p) => <input className="fv-input" {...p} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={kind === "percent" ? "10" : "100"} />}</FormField></div>
            {kind === "percent" && <div className="col-6"><FormField label="Most it can take off (₹)" optional error={touched ? err.cap : null}>{(p) => <input className="fv-input" {...p} inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} placeholder="200" />}</FormField></div>}
          </div>
        </div>
        <div className="row g-3">
          <div className="col-12 col-md-4"><FormField label="Bill must be at least (₹)" optional error={touched ? err.minBill : null}>{(p) => <input className="fv-input" {...p} inputMode="decimal" value={minBill} onChange={(e) => setMinBill(e.target.value)} placeholder="500" />}</FormField></div>
          <div className="col-6 col-md-4"><FormField label="Starts" optional error={touched ? err.dates : null}>{(p) => <input className="fv-input" {...p} type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />}</FormField></div>
          <div className="col-6 col-md-4"><FormField label="Ends" optional>{(p) => <input className="fv-input" {...p} type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />}</FormField></div>
        </div>
        <div className="row g-3">
          <div className="col-6"><FormField label="Total uses allowed" optional error={touched ? err.uses : null} hint="Empty = unlimited.">{(p) => <input className="fv-input" {...p} inputMode="numeric" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />}</FormField></div>
          <div className="col-6"><FormField label="Uses per customer" optional hint="Needs a customer on the bill.">{(p) => <input className="fv-input" {...p} inputMode="numeric" value={perCustomer} onChange={(e) => setPerCustomer(e.target.value)} />}</FormField></div>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- loyalty

interface TierRow { key: number; name: string; spend: string; mult: string }
let tierKey = 0;
const toRows = (tiers: Tier[]): TierRow[] => tiers.map((t) => ({ key: ++tierKey, name: t.name, spend: paiseToInput(t.min_spend_paise), mult: String(t.earn_multiplier_bp / 10000) }));

function LoyaltyTab() {
  const { run, busy } = useAction();
  const [s, setS] = useState<LoyaltySettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [per100, setPer100] = useState(""); const [value, setValue] = useState(""); const [minRedeem, setMinRedeem] = useState(""); const [maxPct, setMaxPct] = useState("");
  const [tiers, setTiers] = useState<TierRow[]>([]);
  const [touched, setTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fill = (x: LoyaltySettings) => { setS(x); setPer100(String(x.points_per_100_rupees)); setValue(paiseToInput(x.point_value_paise)); setMinRedeem(String(x.min_redeem_points)); setMaxPct(String(x.max_redeem_percent)); setTiers(toRows(x.tiers)); };
  const load = useCallback(async () => { try { fill(await crmApi.loyaltySettings()); setError(null); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the loyalty settings."); } }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!s) return <LoadingState label="Loading loyalty settings..." />;

  const int = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : null);
  const valuePaise = rupeesToPaise(value);
  const tierVals = tiers.map((t) => ({ name: t.name.trim(), spend: rupeesToPaise(t.spend), mult: /^\d+(\.\d{1,2})?$/.test(t.mult.trim()) ? Math.round(Number(t.mult) * 10000) : null }));
  const tierErr = tierVals.some((t) => !t.name || t.spend === null || !t.mult || t.mult < 10000 || t.mult > 100000) ? "Each tier needs a name, a spend amount and a speed of 1 or more (like 1.25)."
    : tierVals.some((t, i) => i > 0 && (t.spend as number) <= (tierVals[i - 1].spend as number)) ? "Tiers must go from the lowest spend to the highest." : null;
  const err = {
    per100: (int(per100) ?? 0) > 0 && (int(per100) ?? 0) <= 100 ? null : "Type points per ₹100, between 1 and 100.",
    value: valuePaise && valuePaise > 0 ? null : "Type what one point is worth, like 1.",
    minRedeem: int(minRedeem) !== null && (int(minRedeem) ?? 0) >= 1 ? null : "Type a whole number, like 50.",
    maxPct: (int(maxPct) ?? 0) >= 1 && (int(maxPct) ?? 0) <= 100 ? null : "Type a percent between 1 and 100.",
    tiers: tierErr,
  };
  const bad = Object.values(err).some(Boolean);
  const dirty = per100 !== String(s.points_per_100_rupees) || value !== paiseToInput(s.point_value_paise) || minRedeem !== String(s.min_redeem_points) || maxPct !== String(s.max_redeem_percent)
    || JSON.stringify(tierVals.map((t) => [t.name, t.spend, t.mult])) !== JSON.stringify(s.tiers.map((t) => [t.name, t.min_spend_paise, t.earn_multiplier_bp]));

  const save = async () => {
    setTouched(true); setFormError(null);
    if (bad) return;
    const body = {
      expected_version: s.version, points_per_100_rupees: int(per100) as number, point_value_paise: valuePaise as number,
      min_redeem_points: int(minRedeem) as number, max_redeem_percent: int(maxPct) as number,
      tiers: tierVals.map((t) => ({ name: t.name, min_spend_paise: t.spend as number, earn_multiplier_bp: t.mult as number })),
    };
    const next = await run(() => crmApi.saveLoyaltySettings(body), { success: "Loyalty settings saved.", successTitle: "Saved", silent: true, onError: setFormError });
    if (next) fill(next);
  };

  // A worked example, so the owner sees what the numbers mean for a ₹1000 bill.
  const earn = (int(per100) ?? 0) * 10;
  const worth = valuePaise ? (int(minRedeem) ?? 0) * valuePaise : 0;

  return (
    <div className="d-flex flex-column gap-3" style={{ maxWidth: 760 }}>
      {formError && <div className="alert alert-danger py-2 mb-0 small">{formError}</div>}
      <div className="row g-3">
        <div className="col-12 col-md-6"><FormField label="Points earned for every ₹100" required error={touched ? err.per100 : null}>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={per100} onChange={(e) => setPer100(e.target.value)} />}</FormField></div>
        <div className="col-12 col-md-6"><FormField label="One point is worth (₹)" required error={touched ? err.value : null}>{(p) => <input className="fv-input" {...p} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />}</FormField></div>
        <div className="col-12 col-md-6"><FormField label="Fewest points to spend at a time" required error={touched ? err.minRedeem : null}>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={minRedeem} onChange={(e) => setMinRedeem(e.target.value)} />}</FormField></div>
        <div className="col-12 col-md-6"><FormField label="Points can pay at most (% of a bill)" required error={touched ? err.maxPct : null}>{(p) => <input className="fv-input" {...p} inputMode="numeric" value={maxPct} onChange={(e) => setMaxPct(e.target.value)} />}</FormField></div>
      </div>
      <div className="rounded-3 p-3 small" style={{ background: "var(--accent-soft)" }}>
        A ₹1,000 bill earns <strong>{earn}</strong> points. {worth > 0 && <>The smallest spend of <strong>{int(minRedeem)}</strong> points is worth <strong>{formatRupees(worth)}</strong>.</>}
      </div>

      <div>
        <div className="d-flex justify-content-between align-items-center mb-2">
          <div><div className="fw-semibold">Tiers</div><div className="small text-secondary">Guests who spend more earn points faster. Spend counts all paid bills.</div></div>
          <Button size="sm" variant="secondary" leftIcon={<FaPlus size={10} />} onClick={() => setTiers((all) => [...all, { key: ++tierKey, name: "", spend: "", mult: "1.5" }])}>Add a tier</Button>
        </div>
        {tiers.length === 0 && <div className="small text-secondary mb-2">No tiers. Everyone earns at the normal speed.</div>}
        <div className="d-flex flex-column gap-2">
          {tiers.map((t) => (
            <div key={t.key} className="row g-2 align-items-end">
              <div className="col-12 col-md-4"><label className="form-label small mb-1">Name</label><input className="fv-input" value={t.name} maxLength={30} onChange={(e) => setTiers((all) => all.map((x) => x.key === t.key ? { ...x, name: e.target.value } : x))} placeholder="Gold" /></div>
              <div className="col-6 col-md-4"><label className="form-label small mb-1">Lifetime spend (₹)</label><input className="fv-input" inputMode="decimal" value={t.spend} onChange={(e) => setTiers((all) => all.map((x) => x.key === t.key ? { ...x, spend: e.target.value } : x))} placeholder="50000" /></div>
              <div className="col-4 col-md-3"><label className="form-label small mb-1">Earns (times)</label><input className="fv-input" inputMode="decimal" value={t.mult} onChange={(e) => setTiers((all) => all.map((x) => x.key === t.key ? { ...x, mult: e.target.value } : x))} placeholder="1.5" /></div>
              <div className="col-2 col-md-1 text-end"><Button size="sm" variant="ghost" iconOnly aria-label={`Remove tier ${t.name || ""}`} onClick={() => setTiers((all) => all.filter((x) => x.key !== t.key))}><FaTrash size={11} /></Button></div>
            </div>
          ))}
        </div>
        {touched && err.tiers && <div className="text-danger small mt-2">{err.tiers}</div>}
        {tiers.length > 0 && !err.tiers && <div className="small text-secondary mt-2">{tierVals.map((t) => `${t.name}: ${multiplierText(t.mult as number)} from ${formatRupees(t.spend)}`).join(" · ")}</div>}
      </div>
      <div><Button onClick={() => void save()} loading={busy} disabled={!dirty}>Save loyalty settings</Button></div>
    </div>
  );
}
