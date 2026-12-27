"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaLock, FaPen, FaPlus, FaSearch, FaWhatsapp } from "react-icons/fa";
import { crmApi, type Coupon } from "../../lib/api/crmApi";
import { ApiError } from "../../lib/apiClient";
import { formatRupees } from "../../lib/money";
import { appliesAt, endsSoon, lockedReason, scopeLabel, shareText, stateOf, type CouponStateId } from "../../lib/offerText";
import { useAction } from "../../lib/useAction";
import { useOfferOutlets } from "../../lib/useOfferOutlets";
import Button from "../ui/Button";
import Select from "../ui/Select";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { CouponTicket } from "./CouponCard";
import CouponModal, { type CouponDraft } from "./CouponModal";

type Filter = "all" | "live" | "later" | "off" | "finished";
const FILTERS: { id: Filter; label: string }[] = [{ id: "all", label: "All" }, { id: "live", label: "Live" }, { id: "later", label: "Starts later" }, { id: "off", label: "Switched off" }, { id: "finished", label: "Finished" }];
const inFilter = (s: CouponStateId, f: Filter) => f === "all" || (f === "finished" ? s === "ended" || s === "used_up" : s === f);

const STARTERS: { title: string; line: string; draft: CouponDraft }[] = [
  { title: "Welcome 10%", line: "10% off up to ₹200, once per guest", draft: { name: "Welcome 10%", code: "WELCOME10", kind: "percent", value: "10", cap: "200", minBill: "300", perCustomer: "1" } },
  { title: "Flat ₹100 off", line: "₹100 off bills of ₹800 or more", draft: { name: "Flat 100 off", code: "FLAT100", kind: "amount", value: "100", minBill: "800" } },
  { title: "Festive week", line: "15% off for the next 7 days", draft: { name: "Festive 15%", code: "FESTIVE15", kind: "percent", value: "15", cap: "300", endsInDays: 7 } },
];

/** Coupons: the numbers, the filters and the coupon cards. */
export default function CouponsTab() {
  const [rows, setRows] = useState<Coupon[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [outlet, setOutlet] = useState("");
  const { all: outlets, names } = useOfferOutlets("coupon.manage");
  const [editing, setEditing] = useState<{ coupon: Coupon | null; draft?: CouponDraft } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const { run, busy } = useAction();

  const load = useCallback(async () => {
    try { setRows((await crmApi.coupons("all")).data); setError(null); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the coupons."); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  // Coming back to the tab: what changed at the counter shows up (uses, "used up").
  useEffect(() => {
    const again = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", again); window.addEventListener("focus", again);
    return () => { document.removeEventListener("visibilitychange", again); window.removeEventListener("focus", again); };
  }, [load]);

  const toggle = async (c: Coupon) => {
    const ok = await run(() => crmApi.changeCoupon(c.id, { active: !c.active }), { success: c.active ? `${c.code} is switched off.` : `${c.code} is on again.`, successTitle: "Saved" });
    if (ok) await load();
  };
  const copy = async (c: Coupon) => {
    try { await navigator.clipboard.writeText(c.code); setCopied(c.id); setTimeout(() => setCopied((x) => (x === c.id ? null : x)), 1600); } catch { /* the browser may refuse; the code is still on the card */ }
  };

  const all = useMemo(() => rows ?? [], [rows]);
  const counts = useMemo(() => {
    const n: Record<Filter, number> = { all: all.length, live: 0, later: 0, off: 0, finished: 0 };
    for (const c of all) { const s = stateOf(c); if (s === "live") n.live++; else if (s === "later") n.later++; else if (s === "off") n.off++; else n.finished++; }
    return n;
  }, [all]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((c) => inFilter(stateOf(c), filter) && (!outlet || appliesAt(c, outlet)) && (!q || c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)));
  }, [all, filter, search, outlet]);
  const manyOutlets = outlets.length > 1;

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (rows === null) return <LoadingState label="Loading coupons..." />;

  const used = all.reduce((s, c) => s + c.used_count, 0);
  const given = all.reduce((s, c) => s + c.discount_given_paise, 0);
  const soon = all.filter((c) => endsSoon(c)).length;

  return (
    <div className="d-flex flex-column gap-3">
      <div className="of-stats">
        <div className="of-stat"><div className="l">Live now</div><div className="v">{counts.live}</div><div className="s">of {all.length} {all.length === 1 ? "coupon" : "coupons"}</div></div>
        <div className="of-stat"><div className="l">Ending this week</div><div className="v">{soon}</div><div className="s">{soon ? "Live coupons about to end" : "Nothing ends soon"}</div></div>
        <div className="of-stat"><div className="l">Used on bills</div><div className="v">{used}</div><div className="s">{used ? "Times a guest used one" : "Not used yet"}</div></div>
        <div className="of-stat"><div className="l">Given as discount</div><div className="v">{formatRupees(given).replace(/\.00$/, "")}</div><div className="s">Across all coupons</div></div>
      </div>

      <div className="of-bar">
        <div className="of-search">
          <FaSearch size={13} />
          <input className="fv-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search code or name" aria-label="Search coupons" />
        </div>
        <div className="of-chips" role="group" aria-label="Filter coupons">
          {FILTERS.filter((f) => f.id === "all" || counts[f.id] > 0 || filter === f.id).map((f) => (
            <button key={f.id} type="button" className="of-chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}<span className="n">{counts[f.id]}</span></button>
          ))}
        </div>
        {manyOutlets && (
          <Select
            size="sm"
            className="of-outlet-pick"
            value={outlet || "all"}
            onValueChange={(v) => setOutlet(v === "all" ? "" : v)}
            aria-label="Show coupons that work at"
            options={[{ value: "all", label: "All outlets" }, ...outlets.map((o) => ({ value: o.id, label: `Works at ${o.name}` }))]}
          />
        )}
        <div className="ms-auto"><Button leftIcon={<FaPlus size={11} />} onClick={() => setEditing({ coupon: null })}>New coupon</Button></div>
      </div>

      {all.length === 0 ? (
        <div className="of-empty">
          <h4>Make your first coupon</h4>
          <p>The guest tells the cashier the code, and the discount comes off the bill. Start from one of these, or make your own.</p>
          <div className="of-starters">
            {STARTERS.map((s) => <button key={s.title} type="button" className="of-starter" onClick={() => setEditing({ coupon: null, draft: s.draft })}><b>{s.title}</b><span>{s.line}</span></button>)}
          </div>
          <Button variant="secondary" onClick={() => setEditing({ coupon: null })}>Start from scratch</Button>
        </div>
      ) : shown.length === 0 ? (
        <div className="of-empty"><h4>No coupons here</h4><p>Nothing matches this filter{search ? ` and "${search}"` : ""}.</p><Button variant="secondary" onClick={() => { setFilter("all"); setSearch(""); setOutlet(""); }}>Show all coupons</Button></div>
      ) : (
        <div className="of-grid">
          {shown.map((c) => (
            <CouponTicket key={c.id} coupon={c} scope={manyOutlets ? scopeLabel(c.outlet_ids, names) : undefined} copied={copied === c.id} onCopy={() => void copy(c)}>
              <div className="of-foot">
                {c.can_edit ? (
                  <button type="button" role="switch" aria-checked={c.active} className="of-switch" disabled={busy} onClick={() => void toggle(c)} aria-label={`${c.code} is ${c.active ? "on" : "off"}`}>
                    <i />{c.active ? "On" : "Off"}
                  </button>
                ) : <span className="of-readonly" title={lockedReason(c)}><FaLock />{c.outlet_ids ? "View only" : "Set by the owner"}</span>}
                <span className="sp" />
                <Button size="sm" variant="ghost" iconOnly aria-label={`Share ${c.code} on WhatsApp`} title="Share on WhatsApp"
                  onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(shareText(c))}`, "_blank", "noopener,noreferrer")}><FaWhatsapp size={15} /></Button>
                {c.can_edit && <Button size="sm" variant="secondary" leftIcon={<FaPen size={10} />} onClick={() => setEditing({ coupon: c })}>Edit</Button>}
              </div>
            </CouponTicket>
          ))}
        </div>
      )}
      {editing && <CouponModal coupon={editing.coupon} draft={editing.draft} onClose={() => setEditing(null)} onSaved={load} />}
    </div>
  );
}
