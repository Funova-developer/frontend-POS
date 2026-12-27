"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FaArrowLeft, FaBirthdayCake, FaEnvelope, FaPen, FaPhoneAlt, FaStar, FaWhatsapp } from "react-icons/fa";
import "../customers.css";
import { useAuth } from "../context/AuthContext";
import { crmApi, type CustomerProfile } from "../lib/api/crmApi";
import type { CustomerFull } from "../lib/api/orderToolsApi";
import { ApiError } from "../lib/apiClient";
import { birthdayText, displayName, heroTone } from "../lib/customerText";
import { customerBookApi } from "../lib/api/customerBookApi";
import { useAction } from "../lib/useAction";
import { useTabParam } from "../lib/useTabParam";
import { CuAvatar, TagPill } from "./customers/Bits";
import CreditTab from "./customers/CreditTab";
import CustomerFormModal from "./customers/CustomerFormModal";
import DeleteCustomers from "./customers/DeleteCustomers";
import MergeModal from "./customers/MergeModal";
import OfferModal from "./customers/OfferModal";
import PointsModal from "./customers/PointsModal";
import PrivacyTab from "./customers/PrivacyTab";
import ProfileOverview from "./customers/ProfileOverview";
import { CouponsTab, OrdersTab, PointsTab } from "./customers/ProfileTabs";
import Button from "./ui/Button";
import ConfirmDialog from "./ui/ConfirmDialog";
import MenuButton from "./ui/MenuButton";
import { ErrorState, LoadingState } from "./ui/StateBoxes";

const TABS = ["overview", "orders", "points", "coupons", "udhaar", "privacy"] as const;
type Tab = (typeof TABS)[number];

/** One guest on a page of their own: numbers, chart, every bill, points, coupons, pay-later account and privacy. */
export default function CustomerProfileView({ id }: { id: string }) {
  const router = useRouter();
  const { canAnywhere } = useAuth();
  const canManage = canAnywhere("customer.manage");
  const canMarket = canAnywhere("marketing.manage");
  const canGivePoints = canAnywhere("loyalty.manage");
  const canPay = canAnywhere("payment.take");
  const canLimit = canAnywhere("outlet.settings.manage");
  const { run, busy } = useAction();
  const [p, setP] = useState<CustomerProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useTabParam<Tab>(TABS);
  const [editing, setEditing] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [offering, setOffering] = useState(false);
  const [merging, setMerging] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [erasing, setErasing] = useState(false);
  const [eraseErr, setEraseErr] = useState<string | null>(null);
  const [ledgerKey, setLedgerKey] = useState(0);

  const load = useCallback(async () => {
    try { setP(await crmApi.profile(id)); setError(null); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Could not load this customer."); }
  }, [id]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => {
    const again = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", again); window.addEventListener("focus", again);
    return () => { document.removeEventListener("visibilitychange", again); window.removeEventListener("focus", again); };
  }, [load]);
  const reload = useCallback(async () => { setLedgerKey((k) => k + 1); await load(); }, [load]);

  const tabs = useMemo(() => {
    if (!p) return [] as Array<{ key: Tab; label: string; n?: number }>;
    return [
      { key: "overview" as const, label: "Overview" },
      { key: "orders" as const, label: "Orders", n: p.stats.visits },
      ...(p.features.loyalty && p.loyalty ? [{ key: "points" as const, label: "Points" }] : []),
      ...(p.features.coupons ? [{ key: "coupons" as const, label: "Coupons" }] : []),
      ...(p.features.credit ? [{ key: "udhaar" as const, label: "Udhaar" }] : []),
      { key: "privacy" as const, label: "Privacy" },
    ];
  }, [p]);

  if (error) return <div className="d-flex flex-column gap-3"><Link href="/customers" className="fw-semibold text-decoration-none"><FaArrowLeft size={11} /> All customers</Link><ErrorState message={error} onRetry={() => void load()} /></div>;
  if (!p) return <LoadingState label="Loading the customer..." />;

  const c = p.customer;
  const name = displayName(c);
  const active = tabs.some((t) => t.key === tab) ? tab : "overview";
  const hasContact = !!(c.phone || c.email);
  const birthday = birthdayText(c.date_of_birth);
  const asFull: CustomerFull = { ...c, name: c.name };

  const erase = async ({ reason }: { reason?: string }) => {
    setEraseErr(null);
    const ok = await run(() => customerBookApi.erase(id, reason ?? ""), { silent: true, onError: (m) => setEraseErr(m), success: "Personal data erased.", successTitle: name });
    if (ok) { setErasing(false); await load(); }
  };

  return (
    <div className="d-flex flex-column gap-3">
      <Link href="/customers" className="fw-semibold text-decoration-none d-inline-flex align-items-center gap-2" style={{ width: "fit-content", fontSize: "0.9rem" }}><FaArrowLeft size={12} /> All customers</Link>

      <div className={`cu-hero tone-${heroTone(c.tags, p.loyalty?.tier?.name)}`}>
        <div className="cu-hero-body">
          <div className="cu-hero-id"><CuAvatar name={name} seed={c.id} size={84} /></div>
          <div className="cu-hero-main">
            <h1 className="cu-hero-title mb-0">{name}</h1>
            {(p.loyalty?.tier || c.tags.length > 0) && <div className="cu-hero-chips">{c.tags.includes("vip") && <TagPill tag="vip" />}{p.loyalty?.tier && <span className="cu-tier"><FaStar size={11} />{/member$/i.test(p.loyalty.tier.name) ? p.loyalty.tier.name : `${p.loyalty.tier.name} member`}</span>}{c.tags.filter((t) => t !== "vip").map((t) => <TagPill key={t} tag={t} />)}</div>}
            <div className="cu-facts">
              {c.phone && <span><FaPhoneAlt size={12} />{c.phone}</span>}
              {c.email && <span><FaEnvelope size={12} />{c.email}</span>}
              {birthday && <span><FaBirthdayCake size={12} />{birthday}</span>}
              {!c.phone && !c.email && <span>No phone or email saved</span>}
            </div>
          </div>
          <div className="cu-hero-actions">
            {canManage && <Button variant="secondary" leftIcon={<FaPen size={12} />} onClick={() => setEditing(true)}>Edit</Button>}
            {canMarket && p.features.coupons && <Button leftIcon={<FaWhatsapp size={14} />} onClick={() => setOffering(true)} disabled={!hasContact}>Send a coupon</Button>}
            <MenuButton label="More" items={[
              ...(canManage ? [{ label: "Join a duplicate", onSelect: () => setMerging(true) }] : []),
              { label: "Download their data", onSelect: () => setTab("privacy") },
              ...(canManage ? [{ label: "Delete customer", tone: "danger" as const, separated: true, onSelect: () => setDeleting(true) }] : []),
            ]} />
          </div>
        </div>
      </div>

      <div className="cu-tabs" role="tablist" aria-label="Customer sections">
        {tabs.map((t) => <button key={t.key} type="button" role="tab" aria-selected={active === t.key} className={`cu-tab ${active === t.key ? "active" : ""}`} onClick={() => setTab(t.key)}>{t.label}{t.n ? <span className="n">{t.n}</span> : null}</button>)}
      </div>

      {active === "overview" && <ProfileOverview p={p} onSeeBills={() => setTab("orders")} />}
      {active === "orders" && <OrdersTab id={id} />}
      {active === "points" && p.loyalty && <PointsTab id={id} points={p.loyalty.points} worthPaise={p.loyalty.worth_paise} canAdjust={canGivePoints} onAdjust={() => setAdjusting(true)} refreshKey={ledgerKey} />}
      {active === "coupons" && <CouponsTab id={id} used={p.coupons_used} canSend={canMarket} hasContact={hasContact} onSend={() => setOffering(true)} />}
      {active === "udhaar" && p.features.credit && <CreditTab id={id} name={name} account={p.credit ? { customer_id: id, ...p.credit } : null} canPay={canPay} canLimit={canLimit} onChanged={reload} />}
      {active === "privacy" && <PrivacyTab id={id} name={name} consents={p.consents} canManage={canManage} onChanged={reload} onDelete={() => setDeleting(true)} onErase={() => setErasing(true)} />}

      {editing && <CustomerFormModal customer={asFull} onClose={() => setEditing(false)} onSaved={reload} />}
      {adjusting && <PointsModal id={id} name={name} balance={p.loyalty?.points ?? 0} onClose={() => setAdjusting(false)} onDone={reload} />}
      {offering && <OfferModal audience={{ label: name, segment: { customer_ids: [id] } }} onClose={() => setOffering(false)} />}
      {merging && <MergeModal id={id} name={name} onClose={() => setMerging(false)} onDone={reload} />}
      {deleting && <DeleteCustomers ids={[id]} label={name} onClose={() => setDeleting(false)} onDone={async () => { router.push("/customers"); }} />}
      <ConfirmDialog open={erasing} danger title={`Erase personal data of ${name}?`} confirmLabel="Erase for good" requireReason reasonLabel="Why are you erasing it?" reasonSuggestions={["Guest asked us to", "Wrong person saved"]}
        description="Their name, phone, email and address are wiped. Bills stay, without a name." hint="This cannot be undone. If you only want them out of the list, use Delete customer instead." error={eraseErr} submitting={busy}
        onCancel={() => { setErasing(false); setEraseErr(null); }} onConfirm={(d) => void erase(d)} />
    </div>
  );
}
