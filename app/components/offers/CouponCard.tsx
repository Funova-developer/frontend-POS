"use client";

import type { ReactNode } from "react";
import { FaCheck, FaCopy, FaHashtag, FaRegClock, FaRupeeSign, FaStar, FaStore, FaUser } from "react-icons/fa";
import type { Coupon } from "../../lib/api/crmApi";
import { formatRupees } from "../../lib/money";
import { lookOf, offerBig, offerCap, ruleChips, stateOf, usagePercent } from "../../lib/offerText";
import "../../offers.css";

const ICONS = { bill: FaRupeeSign, clock: FaRegClock, user: FaUser, count: FaHashtag, star: FaStar };

/** The coupon as the owner sees it: the offer on the left stub, the code, the rules and the use so far on the right. */
export function CouponTicket({ coupon, bigText, scope, copied, onCopy, children }: {
  coupon: Coupon; bigText?: string; /** Where it works, in words. Left out for a business with one outlet. */ scope?: string; copied?: boolean; onCopy?: () => void; children?: ReactNode;
}) {
  const state = stateOf(coupon);
  const rules = ruleChips(coupon);
  const pct = usagePercent(coupon);
  const cap = offerCap(coupon);
  return (
    <div className="of-ticket">
    <div className="of-card" data-state={state}>
      <div className="of-stub">
        <div className="big">{bigText ?? offerBig(coupon)}</div>
        <div className="off">OFF</div>
        {cap && <div className="cap">{cap}</div>}
      </div>
      <div className="of-perf" aria-hidden />
      <div className="of-body">
        <div className="of-top">
          {onCopy ? (
            <button type="button" className={`of-code ${copied ? "done" : ""}`} onClick={onCopy} title="Copy the code" aria-label={`Copy code ${coupon.code}`}>
              <span>{coupon.code}</span>{copied ? <FaCheck size={11} /> : <FaCopy size={11} />}
            </button>
          ) : <span className="of-code" style={{ cursor: "default" }}><span>{coupon.code}</span></span>}
          <span className="of-state">{lookOf(coupon).label}</span>
        </div>
        <div className="of-name" title={coupon.name}>{coupon.name}</div>
        <div className="of-rules">
          {scope && <span className="of-rule of-scope" title="Where it works"><FaStore />{scope}</span>}
          {rules.length === 0 ? <span className="of-rule">Works on any bill</span> : rules.map((r) => { const I = ICONS[r.icon]; return <span key={r.text} className="of-rule"><I />{r.text}</span>; })}
        </div>
        <div className="of-use">
          {pct !== null && <div className="of-meter" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.max(pct, coupon.used_count ? 4 : 0)}%` }} /></div>}
          <span>
            {coupon.used_count === 0 ? "Not used yet" : <>Used <b>{coupon.used_count}</b>{coupon.max_uses ? <> of <b>{coupon.max_uses}</b></> : ""} {coupon.used_count === 1 ? "time" : "times"}{coupon.discount_given_paise ? <> · <b>{formatRupees(coupon.discount_given_paise)}</b> given</> : null}</>}
          </span>
        </div>
        {children}
      </div>
    </div>
    </div>
  );
}
