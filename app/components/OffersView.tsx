"use client";

import { FaGift, FaLock, FaStar, FaTicketAlt } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useFeatures } from "../lib/useFeatures";
import { useTabParam } from "../lib/useTabParam";
import PageHeader from "./PageHeader";
import CouponsTab from "./offers/CouponsTab";
import LoyaltyTab from "./offers/LoyaltyTab";
import { LoadingState } from "./ui/StateBoxes";
import "../offers.css";

const TABS = ["coupons", "loyalty"] as const;

/**
 * Offers: coupons and the loyalty program. A person sees only the parts they were given (`coupon.manage`, `loyalty.manage`),
 * and a part shows only when the business plan has it. With neither permission the page is not in the sidebar at all.
 */
export default function OffersView() {
  const features = useFeatures();
  const { canAnywhere } = useAuth();
  const [wanted, setTab] = useTabParam(TABS);
  const hasCoupons = features.on("coupons");
  const hasLoyalty = features.on("loyalty");
  const mayCoupons = canAnywhere("coupon.manage");
  const mayLoyalty = canAnywhere("loyalty.manage");
  const allowed = TABS.filter((t) => (t === "coupons" ? mayCoupons : mayLoyalty));
  const tab = allowed.includes(wanted) ? wanted : allowed[0];
  const title = mayCoupons && mayLoyalty ? "Coupons and loyalty" : mayCoupons ? "Coupons" : "Loyalty points";
  const subtitle = mayCoupons && mayLoyalty ? "Make coupons the cashier can apply on a bill, and decide how guests earn and spend loyalty points."
    : mayCoupons ? "Make coupons the cashier can apply on a bill, for the outlets you manage." : "Decide how guests earn and spend loyalty points.";

  if (allowed.length === 0) {
    return (
      <div className="of-page">
        <PageHeader badge="Offers" title="Offers" icon={<FaGift />} subtitle="Coupons and loyalty points." />
        <div className="pos-surface of-lock">
          <div className="ic"><FaLock /></div>
          <h4>You do not have access to offers</h4>
          <p>Ask the owner to give you coupon or loyalty access for your outlet.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="of-page">
      <PageHeader badge="Offers" title={title} icon={<FaGift />} subtitle={subtitle} />
      {!features.ready ? <LoadingState label="Checking your plan..." /> : (
        <>
          {allowed.length > 1 && (
            <div className="of-tabs" role="tablist" aria-label="Offers">
              {mayCoupons && (
                <button type="button" role="tab" id="of-t-coupons" aria-selected={tab === "coupons"} aria-controls="of-p-coupons" className="of-tab" onClick={() => setTab("coupons")}>
                  <FaTicketAlt size={13} />Coupons{!hasCoupons && <FaLock className="lock" aria-label="Not in your plan" />}
                </button>
              )}
              {mayLoyalty && (
                <button type="button" role="tab" id="of-t-loyalty" aria-selected={tab === "loyalty"} aria-controls="of-p-loyalty" className="of-tab" onClick={() => setTab("loyalty")}>
                  <FaStar size={13} />Loyalty points{!hasLoyalty && <FaLock className="lock" aria-label="Not in your plan" />}
                </button>
              )}
            </div>
          )}
          <div role="tabpanel" id={`of-p-${tab}`} aria-labelledby={allowed.length > 1 ? `of-t-${tab}` : undefined}>
            {tab === "coupons" ? (hasCoupons ? <CouponsTab /> : <NotInPlan what="Coupons" />) : hasLoyalty ? <LoyaltyTab /> : <NotInPlan what="Loyalty points" />}
          </div>
        </>
      )}
    </div>
  );
}

function NotInPlan({ what }: { what: string }) {
  return (
    <div className="pos-surface of-lock">
      <div className="ic"><FaLock /></div>
      <h4>{what} are not part of your plan</h4>
      <p>Ask Funova to switch this on for your business. Nothing else changes until then.</p>
    </div>
  );
}
