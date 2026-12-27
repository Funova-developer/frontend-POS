"use client";

import { useCallback, useEffect, useState } from "react";
import { FaCoins, FaGift, FaPlus, FaStar, FaTrash } from "react-icons/fa";
import { crmApi, type LoyaltySettings, type Tier } from "../../lib/api/crmApi";
import { ApiError } from "../../lib/apiClient";
import { multiplierText } from "../../lib/crmText";
import { formatRupees, paiseToInput, rupeesToPaise } from "../../lib/money";
import { maxSpend, pointsFor, tierTone } from "../../lib/offerText";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import FormField from "../ui/FormField";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import "../../offers.css";

interface TierRow { key: number; name: string; spend: string; mult: string }
let tierKey = 0;
const toRows = (tiers: Tier[]): TierRow[] => tiers.map((t) => ({ key: ++tierKey, name: t.name, spend: paiseToInput(t.min_spend_paise), mult: String(t.earn_multiplier_bp / 10000) }));
const int = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : null);

/** Loyalty: how guests earn and spend points, the tiers, and a live example of what the numbers mean. */
export default function LoyaltyTab() {
  const { run, busy } = useAction();
  const [s, setS] = useState<LoyaltySettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [per100, setPer100] = useState(""); const [value, setValue] = useState(""); const [minRedeem, setMinRedeem] = useState(""); const [maxPct, setMaxPct] = useState("");
  const [tiers, setTiers] = useState<TierRow[]>([]);
  const [touched, setTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [bill, setBill] = useState("1000");
  const [balance, setBalance] = useState("200");

  const fill = (x: LoyaltySettings) => { setS(x); setPer100(String(x.points_per_100_rupees)); setValue(paiseToInput(x.point_value_paise)); setMinRedeem(String(x.min_redeem_points)); setMaxPct(String(x.max_redeem_percent)); setTiers(toRows(x.tiers)); setTouched(false); setFormError(null); };
  const load = useCallback(async () => { try { fill(await crmApi.loyaltySettings()); setError(null); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the loyalty settings."); } }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!s) return <LoadingState label="Loading loyalty settings..." />;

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
  const setTier = (key: number, patch: Partial<TierRow>) => setTiers((all) => all.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  // The worked example uses what is typed now (the saved value when a box is empty or wrong).
  const rate = err.per100 ? s.points_per_100_rupees : (int(per100) as number);
  const pv = err.value ? s.point_value_paise : (valuePaise as number);
  const pct = err.maxPct ? s.max_redeem_percent : (int(maxPct) as number);
  const minPts = err.minRedeem ? s.min_redeem_points : (int(minRedeem) as number);
  const billPaise = rupeesToPaise(bill) ?? 0;
  const bal = int(balance) ?? 0;
  const earn = pointsFor(billPaise, rate);
  const room = maxSpend(billPaise, pct, pv, bal);
  const canSpend = room >= minPts;
  const goodTiers = tierVals.filter((t) => t.name && t.spend !== null && t.mult && t.mult >= 10000);

  return (
    <div className="d-flex flex-column gap-3">
      {formError && <div className="alert alert-danger py-2 mb-0 small">{formError}</div>}
      <div className="of-loy">
        <div>
          <section className="of-panel">
            <h4><span className="ic"><FaCoins /></span>How guests earn</h4>
            <div className="sub">Points are added when a bill with a guest on it is paid.</div>
            <div className="row g-3">
              <div className="col-12 col-md-6"><FormField label="Points for every ₹100 spent" required error={touched ? err.per100 : null} hint="A guest who spends ₹1,000 gets ten times this.">
                {(p) => <input className="fv-input" {...p} inputMode="numeric" value={per100} onChange={(e) => setPer100(e.target.value)} />}</FormField></div>
            </div>
          </section>

          <section className="of-panel">
            <h4><span className="ic"><FaGift /></span>How guests spend</h4>
            <div className="sub">Points come off the bill like a discount. No coupon is needed.</div>
            <div className="row g-3">
              <div className="col-12 col-md-6"><FormField label="One point is worth (₹)" required error={touched ? err.value : null}>
                {(p) => <input className="fv-input" {...p} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />}</FormField></div>
              <div className="col-12 col-md-6"><FormField label="Fewest points to spend at a time" required error={touched ? err.minRedeem : null}>
                {(p) => <input className="fv-input" {...p} inputMode="numeric" value={minRedeem} onChange={(e) => setMinRedeem(e.target.value)} />}</FormField></div>
              <div className="col-12 col-md-6"><FormField label="Points can pay at most (% of a bill)" required error={touched ? err.maxPct : null} hint="Keeps a part of every bill paid in money.">
                {(p) => <input className="fv-input" {...p} inputMode="numeric" value={maxPct} onChange={(e) => setMaxPct(e.target.value)} />}</FormField></div>
            </div>
          </section>

          <section className="of-panel">
            <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
              <div>
                <h4><span className="ic"><FaStar /></span>Tiers</h4>
                <div className="sub mb-0">Guests who spend more earn points faster. Spend counts all their paid bills.</div>
              </div>
              <Button size="sm" variant="secondary" leftIcon={<FaPlus size={10} />} onClick={() => setTiers((all) => [...all, { key: ++tierKey, name: "", spend: "", mult: "1.5" }])}>Add a tier</Button>
            </div>
            <div className="of-ladder mt-3">
              <div className="of-rung base t-plain">
                <span className="dot"><FaStar size={11} /></span>
                <div className="fields"><div className="txt"><b>Everyone</b> starts here and earns at the normal speed (1x).</div></div>
              </div>
              {tiers.map((t, i) => (
                <div key={t.key} className={`of-rung t-${tierTone(t.name)}`}>
                  <span className="dot">{i + 1}</span>
                  <div className="fields">
                    <div><label htmlFor={`tn-${t.key}`}>Name</label><input id={`tn-${t.key}`} className="fv-input" value={t.name} maxLength={30} placeholder="Silver" onChange={(e) => setTier(t.key, { name: e.target.value })} /></div>
                    <div><label htmlFor={`ts-${t.key}`}>After spending (₹)</label><input id={`ts-${t.key}`} className="fv-input" inputMode="decimal" value={t.spend} placeholder="15000" onChange={(e) => setTier(t.key, { spend: e.target.value })} /></div>
                    <div><label htmlFor={`tm-${t.key}`}>Earns (times)</label><input id={`tm-${t.key}`} className="fv-input" inputMode="decimal" value={t.mult} placeholder="1.25" onChange={(e) => setTier(t.key, { mult: e.target.value })} /></div>
                    <Button size="sm" variant="ghost" iconOnly aria-label={`Remove tier ${t.name || i + 1}`} onClick={() => setTiers((all) => all.filter((x) => x.key !== t.key))}><FaTrash size={12} /></Button>
                  </div>
                </div>
              ))}
            </div>
            {tiers.length === 0 && <div className="small text-secondary mt-2">No tiers yet. Everyone earns at the normal speed.</div>}
            {touched && err.tiers && <div className="text-danger small mt-2">{err.tiers}</div>}
          </section>
        </div>

        <aside className="of-panel of-how" aria-label="Example">
          <h4><span className="ic"><FaCoins /></span>What this means</h4>
          <div className="sub">A worked example with the numbers on the left.</div>
          <div className="row g-2 mb-2">
            <div className="col-6"><FormField label="Bill (₹)"><input className="fv-input" inputMode="decimal" value={bill} onChange={(e) => setBill(e.target.value)} /></FormField></div>
            <div className="col-6"><FormField label="Guest has (points)"><input className="fv-input" inputMode="numeric" value={balance} onChange={(e) => setBalance(e.target.value)} /></FormField></div>
          </div>
          <div className="line"><span>A normal guest earns</span><b>{earn} points <span className="ms-1">({formatRupees(earn * pv)})</span></b></div>
          {goodTiers.map((t) => <div className="line" key={`${t.name}-${t.spend}`}><span>{t.name} guest earns</span><b>{pointsFor(billPaise, rate, t.mult as number)} points <span className="ms-1">({multiplierText(t.mult as number)})</span></b></div>)}
          <div className="line"><span>Most points that can pay this bill</span><b>{room} points</b></div>
          <div className="line"><span>Which takes off</span><b>{formatRupees(room * pv)}</b></div>
          {!canSpend && <div className="small mt-2" style={{ color: "#C98A14", fontWeight: 600 }}>{bal < minPts ? `The guest needs at least ${minPts} points to spend.` : `On this bill, points can pay less than the ${minPts} point minimum.`}</div>}
        </aside>
      </div>

      {dirty && (
        <div className="of-savebar" role="region" aria-label="Unsaved changes">
          <span>You have unsaved changes.</span>
          <div className="d-flex gap-2">
            <Button variant="secondary" onClick={() => fill(s)} disabled={busy}>Discard</Button>
            <Button onClick={() => void save()} loading={busy}>Save loyalty settings</Button>
          </div>
        </div>
      )}
    </div>
  );
}
