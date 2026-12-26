"use client";

import { FaStar } from "react-icons/fa";
import type { CustomerProfile } from "../../lib/api/crmApi";
import { multiplierText } from "../../lib/crmText";
import { barHeights, birthdayText, lastVisitText, mixPercents, monthName, shortRupees } from "../../lib/customerText";
import { formatDate, formatDateTime } from "../../lib/format";
import { formatRupees } from "../../lib/money";
import { orderStatusLabel } from "../../lib/orderLabels";
import StatusChip from "../ui/StatusChip";

/** First tab: the numbers, the 12-month chart, loyalty, what they eat and their latest bills. */
export default function ProfileOverview({ p, onSeeBills }: { p: CustomerProfile; onSeeBills: () => void }) {
  const { customer: c, stats, loyalty, top_items, monthly_spend, order_mix, recent_orders } = p;
  const heights = barHeights(monthly_spend.map((m) => m.spend_paise));
  const mix = mixPercents(order_mix);
  const maxQty = Math.max(1, ...top_items.map((t) => Number(t.quantity)));
  const yearTotal = monthly_spend.reduce((n, m) => n + m.spend_paise, 0);
  const progress = loyalty?.next_tier ? Math.min(100, Math.round((stats.spend_paise / Math.max(1, stats.spend_paise + loyalty.next_tier.to_go_paise)) * 100)) : 100;

  return (
    <div className="d-flex flex-column gap-3">
      <div className="row g-3">
        <Tile label="Spent in total" value={formatRupees(stats.spend_paise)} note={stats.first_visit_at ? `Since ${formatDate(stats.first_visit_at)}` : "No paid bill yet"} />
        <Tile label="Visits" value={String(stats.visits)} note={stats.visits ? `${stats.visits === 1 ? "1 paid bill" : `${stats.visits} paid bills`}` : "Nothing yet"} />
        <Tile label="Average bill" value={stats.visits ? formatRupees(stats.average_bill_paise) : "-"} note="Per visit" />
        <Tile label="Last visit" value={lastVisitText(stats.last_visit_at)} note={stats.last_visit_at ? formatDate(stats.last_visit_at) : "Never billed"} />
      </div>

      <div className="row g-3">
        <div className="col-12 col-xl-8">
          <div className="cu-card h-100">
            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-1">
              <div><div className="cu-card-title">Spending, last 12 months</div><div className="cu-muted">Each bar is one month of paid bills.</div></div>
              <div className="text-end"><div className="fw-bold" style={{ fontSize: "1.05rem" }}>{formatRupees(yearTotal)}</div><div className="cu-muted">in 12 months</div></div>
            </div>
            {yearTotal === 0 ? <div className="cu-muted py-5 text-center">No paid bills in the last 12 months.</div> : (
              <div className="cu-chart" role="img" aria-label={`Spending by month, ${formatRupees(yearTotal)} in total`}>
                {monthly_spend.map((m, i) => (
                  <div key={m.month} className={`cu-bar ${i === monthly_spend.length - 1 ? "now" : ""} ${m.spend_paise ? "" : "zero"}`} title={`${monthName(m.month)}: ${formatRupees(m.spend_paise)}, ${m.visits} ${m.visits === 1 ? "visit" : "visits"}`}>
                    <div className="area">
                      <span className="top" style={{ bottom: `calc(${(heights[i] ?? 0) * 86}% + 6px)` }}>{m.spend_paise ? shortRupees(m.spend_paise) : ""}</span>
                      <div className="fill" style={{ height: `${(heights[i] ?? 0) * 86}%` }} />
                    </div>
                    <span className="m">{monthName(m.month)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="col-12 col-xl-4 d-flex flex-column gap-3">
          {loyalty && (
            <div className="cu-card">
              <div className="d-flex justify-content-between align-items-center mb-2"><div className="cu-card-title mb-0">Loyalty</div>{loyalty.tier && <span className="cu-tier"><FaStar size={11} />{loyalty.tier.name}</span>}</div>
              <div className="d-flex align-items-baseline gap-2"><span className="fw-bold tabular-nums" style={{ fontSize: "1.6rem", color: "var(--accent)" }}>{loyalty.points}</span><span className="cu-muted">points, worth {formatRupees(loyalty.worth_paise)}</span></div>
              <div className="cu-meter mt-3" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${progress}%` }} /></div>
              <div className="cu-muted mt-2">{loyalty.next_tier ? <>Spend <strong>{formatRupees(loyalty.next_tier.to_go_paise)}</strong> more to reach <strong>{loyalty.next_tier.name}</strong>{loyalty.tier ? ` (now earns ${multiplierText(loyalty.tier.earn_multiplier_bp)} points)` : ""}.</> : loyalty.tier ? "Top tier reached." : "No tiers set up yet."}</div>
            </div>
          )}
          <div className="cu-card">
            <div className="cu-card-title">How they eat</div>
            {mix.length === 0 ? <div className="cu-muted">Fills up after a few paid bills.</div> : (
              <>
                <div className="cu-meter mix mt-2">{mix.map((m) => <i key={m.label} style={{ width: `${m.percent}%` }} />)}</div>
                <div className="d-flex flex-column gap-2 mt-3" style={{ fontSize: "0.9rem" }}>{mix.map((m, i) => <div key={m.label} className="d-flex justify-content-between"><span><span className={`cu-dot d${i % 4}`} />{m.label}</span><strong>{m.percent}%</strong></div>)}</div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-12 col-lg-6">
          <div className="cu-card h-100">
            <div className="cu-card-title mb-3">Orders the most</div>
            {top_items.length === 0 ? <div className="cu-muted">Nothing yet. This fills up after a few paid bills.</div> : (
              <div className="cu-rank">{top_items.map((t) => (
                <div key={t.name} className="cu-rank-row"><span className="fw-semibold text-truncate">{t.name}</span><span className="cu-muted">{Number(t.quantity)} in {t.orders} {t.orders === 1 ? "bill" : "bills"}</span><div className="bar"><i style={{ width: `${(Number(t.quantity) / maxQty) * 100}%` }} /></div></div>
              ))}</div>
            )}
          </div>
        </div>
        <div className="col-12 col-lg-6">
          <div className="cu-card h-100">
            <div className="d-flex justify-content-between align-items-center mb-1"><div className="cu-card-title mb-0">Latest bills</div>{recent_orders.length > 0 && <button type="button" className="btn btn-link p-0 fw-semibold text-decoration-none" onClick={onSeeBills}>See all</button>}</div>
            {recent_orders.length === 0 ? <div className="cu-muted mt-2">No bills yet. Pick this customer on a bill and it shows up here.</div> : (
              <div className="cu-list">{recent_orders.slice(0, 5).map((o) => (
                <div key={o.id} className="cu-list-row"><div><div className="fw-semibold">{o.bill_number ?? `Order ${o.order_no}`}</div><div className="cu-sub">{formatDateTime(o.completed_at ?? o.ordered_at)}</div></div>
                  <div className="text-end"><div className="fw-bold tabular-nums">{formatRupees(o.grand_total_paise)}</div>{o.status !== "completed" && <StatusChip tone="neutral" dot={false}>{orderStatusLabel(o.status)}</StatusChip>}</div></div>
              ))}</div>
            )}
          </div>
        </div>
      </div>

      <div className="cu-card">
        <div className="cu-card-title mb-2">Details</div>
        <div className="row g-3" style={{ fontSize: "0.9rem" }}>
          <Detail k="Phone" v={c.phone} /><Detail k="Email" v={c.email} /><Detail k="Birthday" v={birthdayText(c.date_of_birth)} /><Detail k="Customer since" v={formatDate(c.created_at)} />
          <Detail k="GST number" v={c.tax_number} /><Detail k="Address" v={c.address} wide /><Detail k="Note" v={c.notes} wide />
        </div>
      </div>
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return <div className="col-6 col-lg-3"><div className="cu-tile h-100"><div className="l">{label}</div><div className="v">{value}</div>{note && <div className="s">{note}</div>}</div></div>;
}
function Detail({ k, v, wide }: { k: string; v: string | null | undefined; wide?: boolean }) {
  return <div className={wide ? "col-12 col-md-6" : "col-6 col-md-3"}><div className="cu-muted">{k}</div><div className="fw-semibold">{v || <span className="text-secondary fw-normal">-</span>}</div></div>;
}
