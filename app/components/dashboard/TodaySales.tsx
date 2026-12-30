"use client";

import Link from "next/link";
import { useState } from "react";
import { insightsApi } from "../../lib/api/insightsApi";
import type { Row } from "../../lib/autoView";
import { useLoad } from "../../lib/useLoad";
import { useOutletChoice } from "../../lib/useOutletChoice";
import AutoView, { DataTable, Stats } from "../data/AutoView";
import Button from "../ui/Button";
import Select from "../ui/Select";
import { ErrorState, LoadingState } from "../ui/StateBoxes";

/** Sales of today, live, for people who may see reports. */
export default function TodaySales() {
  const { outlets, outletId, setOutletId, loading } = useOutletChoice(["report.view"]);
  if (loading || !outletId) return null;
  return (
    <div className="pos-surface p-3 p-md-4">
      <div className="d-flex flex-wrap align-items-center gap-2 justify-content-between mb-3">
        <h2 className="fw-bold mb-0" style={{ fontSize: "1.05rem" }}>Today&apos;s sales</h2>
        <div className="d-flex gap-2 align-items-center">
          {outlets.length > 1 && <div style={{ width: 220 }}><Select size="sm" value={outletId} onValueChange={setOutletId} options={outlets.map((o) => ({ value: o.id, label: o.name }))} aria-label="Outlet" /></div>}
          <Link href="/reports" className="fv-btn fv-btn-secondary fv-btn-sm text-decoration-none">All reports</Link>
        </div>
      </div>
      <Live key={outletId} outletId={outletId} many={outlets.length > 1} />
    </div>
  );
}

function Live({ outletId, many }: { outletId: string; many: boolean }) {
  const [api] = useState(() => insightsApi(outletId));
  const { data, error, reload } = useLoad(() => api.live(), [api]);
  const all = useLoad(() => (many ? api.rollup() : Promise.resolve(null)), [api, many]);
  const [more, setMore] = useState(false);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  const today = data.today as Row;
  const alerts = (data.alerts ?? []) as string[];
  return (
    <div className="d-flex flex-column gap-3">
      {alerts.map((a) => <div key={a} className="alert alert-warning mb-0 py-2">{a}</div>)}
      <Stats items={[["net_sales_paise", today.net_sales_paise], ["bills", today.bills], ["average_bill_paise", today.average_bill_paise], ["against_last_week_percent", data.against_last_week_percent ?? "-"]]} />
      {all.data && all.data.outlets.length > 1 && <DataTable rows={all.data.outlets} only={["outlet", "bills", "net_sales_paise", "average_bill_paise", "last_week_sales_paise"]} />}
      <div><Button size="sm" variant="ghost" onClick={() => setMore(!more)}>{more ? "Show less" : "Show more"}</Button></div>
      {more && <AutoView data={data} skip={["today", "alerts", "business_date", "against_last_week_percent", "generated_at"]} />}
    </div>
  );
}
