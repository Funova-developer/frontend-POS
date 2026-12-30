"use client";

import { useState } from "react";
import type { AlertRule, InsightsApi } from "../../lib/api/insightsApi";
import { cell } from "../../lib/autoView";
import { useAction } from "../../lib/useAction";
import { useLoad } from "../../lib/useLoad";
import { DataTable } from "../data/AutoView";
import Button from "../ui/Button";
import { EmptyState, ErrorState, LoadingState, PagedControls } from "../ui/StateBoxes";

/** The warnings of the outlet and the rules that raise them. */
export default function Alerts({ api, canManage }: { api: InsightsApi; canManage: boolean }) {
  const [page, setPage] = useState(1);
  const list = useLoad(() => api.alerts(page), [api, page]);
  const rules = useLoad(() => api.alertRules(), [api]);
  const { busy, run } = useAction();
  return (
    <div className="d-flex flex-column gap-4">
      <section>
        {list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : !list.data ? <LoadingState /> : !list.data.data.length ? <EmptyState title="No warning" description="Nothing has looked wrong so far." /> : (
          <>
            <DataTable rows={list.data.data} only={["business_date", "severity", "message", "created_at", "seen_at"]}
              actions={(a) => (a.seen_at ? null : <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => api.seeAlert(String(a.id)), { onSuccess: list.reload })}>Mark as seen</Button>)} />
            <PagedControls page={page} pages={Math.ceil(list.data.meta.total / list.data.meta.limit)} limit={list.data.meta.limit} total={list.data.meta.total} onPageChange={setPage} />
          </>
        )}
      </section>
      <section>
        <h3 className="fw-semibold mb-2" style={{ fontSize: "0.95rem" }}>When to warn</h3>
        {rules.error ? <ErrorState message={rules.error} onRetry={rules.reload} /> : !rules.data ? <LoadingState /> : (
          <div className="d-flex flex-column gap-2">{rules.data.data.map((r) => <Rule key={`${r.kind}:${r.threshold}:${r.is_active}`} api={api} rule={r} canManage={canManage} reload={rules.reload} />)}</div>
        )}
      </section>
    </div>
  );
}

function Rule({ api, rule, canManage, reload }: { api: InsightsApi; rule: AlertRule; canManage: boolean; reload: () => void }) {
  const money = rule.unit === "paise";
  const [value, setValue] = useState(String(money ? rule.threshold / 100 : rule.threshold));
  const [on, setOn] = useState(rule.is_active);
  const { busy, run } = useAction();
  const n = Math.round(Number(value) * (money ? 100 : 1));
  const valid = value.trim() !== "" && Number.isFinite(n) && n >= 0;
  return (
    <div className="d-flex flex-wrap align-items-center gap-3 border rounded-3 p-2 px-3">
      <label className="d-flex gap-2 align-items-center flex-grow-1" style={{ minWidth: 220 }}><input type="checkbox" className="form-check-input m-0" checked={on} disabled={!canManage} onChange={(e) => setOn(e.target.checked)} /> {rule.label ?? rule.kind}</label>
      <div className="input-group" style={{ width: 190 }}>
        <input className="form-control fv-input" inputMode="decimal" aria-label={`Limit for ${rule.label ?? rule.kind}`} value={value} disabled={!canManage} onChange={(e) => setValue(e.target.value)} />
        <span className="input-group-text">{money ? "₹" : rule.unit}</span>
      </div>
      {canManage && (
        <>
          <Button size="sm" variant="secondary" disabled={busy || !valid} onClick={() => void run(() => api.saveRule(rule.kind, { threshold: n, is_active: on }), { success: "Rule saved", onSuccess: reload })}>Save</Button>
          {rule.snoozed_until
            ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => api.snoozeRule(rule.kind, 0), { onSuccess: reload })}>Quiet until {cell("at", rule.snoozed_until)}. Warn again</Button>
            : <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => api.snoozeRule(rule.kind, 24), { success: "Quiet for 24 hours", onSuccess: reload })}>Quiet for a day</Button>}
        </>
      )}
    </div>
  );
}
