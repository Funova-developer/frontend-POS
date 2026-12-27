"use client";

import { FaGift, FaLock, FaStar, FaTicketAlt } from "react-icons/fa";
import { useFeatures } from "../lib/useFeatures";
import { useTabParam } from "../lib/useTabParam";
import PageHeader from "./PageHeader";
import CouponsTab from "./offers/CouponsTab";
import LoyaltyTab from "./offers/LoyaltyTab";
import { LoadingState } from "./ui/StateBoxes";
import "../offers.css";

const TABS = ["coupons", "loyalty"] as const;

/** Offers: coupons and the loyalty program. Each part shows only when the business plan has it. */
export default function OffersView() {
  const features = useFeatures();
  const [tab, setTab] = useTabParam(TABS);
  const hasCoupons = features.on("coupons");
  const hasLoyalty = features.on("loyalty");

  return (
    <div className="of-page">
      <PageHeader badge="Offers" title="Coupons and loyalty" icon={<FaGift />}
        subtitle="Make coupons the cashier can apply on a bill, and decide how guests earn and spend loyalty points." />
      {!features.ready ? <LoadingState label="Checking your plan..." /> : (
        <>
          <div className="of-tabs" role="tablist" aria-label="Offers">
            <button type="button" role="tab" id="of-t-coupons" aria-selected={tab === "coupons"} aria-controls="of-p-coupons" className="of-tab" onClick={() => setTab("coupons")}>
              <FaTicketAlt size={13} />Coupons{!hasCoupons && <FaLock className="lock" aria-label="Not in your plan" />}
            </button>
            <button type="button" role="tab" id="of-t-loyalty" aria-selected={tab === "loyalty"} aria-controls="of-p-loyalty" className="of-tab" onClick={() => setTab("loyalty")}>
              <FaStar size={13} />Loyalty points{!hasLoyalty && <FaLock className="lock" aria-label="Not in your plan" />}
            </button>
          </div>
          <div role="tabpanel" id={`of-p-${tab}`} aria-labelledby={`of-t-${tab}`}>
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
