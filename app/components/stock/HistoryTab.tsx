"use client";

import { useCallback, useEffect, useState } from "react";
import type { LedgerRow, Report, StockApi } from "../../lib/api/stockApi";
import { fmtNum, kindText, ledgerText, reasonLabel, signed, UNIT_SHORT } from "../../lib/stockText";
import Button from "../ui/Button";
import Select from "../ui/Select";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { errText, Money, useAllItems } from "./shared";

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const KINDS = [{ value: "", label: "Everything" }, ...Object.entries(kindText).map(([value, label]) => ({ value, label }))];

/** Every movement of stock, newest first, in plain words. */
export function HistoryTab({ api, refreshKey }: { api: StockApi; refreshKey: number }) {
  const { items } = useAllItems(api, refreshKey);
  const [rows, setRows] = useState<LedgerRow[] | null>(null);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [item, setItem] = useState(""); const [kind, setKind] = useState("");
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { const r = await api.ledger({ page, item_id: item || undefined, kind: kind || undefined }); setRows(r.data); setMeta({ page: r.meta.page, pages: r.meta.pages, total: r.meta.total }); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, page, item, kind]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  if (error && !rows) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!rows) return <LoadingState label="Loading the history..." />;
  return (
    <div>
      <div className="d-flex flex-wrap gap-2 mb-3">
        <div style={{ width: 240 }}><Select value={item} onValueChange={(v) => { setItem(v); setPage(1); }} searchable aria-label="Item" options={[{ value: "", label: "All items" }, ...(items ?? []).map((i) => ({ value: i.id, label: i.name }))]} /></div>
        <div style={{ width: 200 }}><Select value={kind} onValueChange={(v) => { setKind(v); setPage(1); }} aria-label="What happened" options={KINDS} /></div>
      </div>
      {!rows.length ? <EmptyState title="Nothing here yet" description="Every purchase, sale, waste and correction shows up here with who did it." /> : (
        <div className="table-responsive"><table className="pos-table w-100"><thead><tr><th>When</th><th>Item</th><th>What happened</th><th className="text-end">Change</th><th className="text-end">Left</th><th>By</th></tr></thead><tbody>
          {rows.map((r) => {
            const wasted = r.kind === "waste" && r.waste_quantity > 0 && r.quantity_change === 0;
            return (
              <tr key={r.id}>
                <td className="text-nowrap text-secondary">{when(r.created_at)}</td>
                <td className="fw-semibold">{r.item_name}</td>
                <td>{ledgerText(r)}{r.note && r.note !== kindText[r.kind] && r.kind !== "opening" && <div className="text-secondary" style={{ fontSize: "0.78rem" }}>{r.note}</div>}</td>
                <td className="text-end fw-semibold text-nowrap" style={{ color: r.quantity_change < 0 || wasted ? "#b42318" : r.quantity_change > 0 ? "#067647" : undefined }}>{wasted ? `${fmtNum(r.waste_quantity)} ${UNIT_SHORT[r.unit]} wasted` : signed(r.quantity_change, r.unit)}</td>
                <td className="text-end text-nowrap">{fmtNum(r.balance_after)} {UNIT_SHORT[r.unit]}</td>
                <td className="text-secondary">{r.user_name ?? "Automatic"}</td>
              </tr>
            );
          })}
        </tbody></table></div>
      )}
      {meta.pages > 1 && <div className="d-flex align-items-center justify-content-between mt-3"><span className="text-secondary" style={{ fontSize: "0.85rem" }}>{meta.total} entries · page {meta.page} of {meta.pages}</span><div className="d-flex gap-2"><Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</Button><Button variant="secondary" size="sm" disabled={page >= meta.pages} onClick={() => setPage(page + 1)}>Older</Button></div></div>}
    </div>
  );
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const RANGES = [{ value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" }];

/** What was used, wasted and bought over a period, and the reasons behind the waste. */
export function ReportTab({ api, refreshKey }: { api: StockApi; refreshKey: number }) {
  const [days, setDays] = useState("30");
  const [r, setR] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const to = new Date(); const from = new Date(); from.setDate(to.getDate() - (Number(days) - 1));
    try { setR(await api.report(iso(from), iso(to))); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, days]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  if (error && !r) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!r) return <LoadingState label="Working out the report..." />;
  const rows = r.items.filter((i) => i.used || i.wasted || i.bought).sort((a, b) => b.used_paise + b.wasted_paise - (a.used_paise + a.wasted_paise));
  return (
    <div className="d-flex flex-column gap-3">
      <div style={{ width: 200 }}><Select value={days} onValueChange={(v) => { setR(null); setDays(v); }} options={RANGES} aria-label="Period" /></div>
      <div className="row g-3">
        {[["Used in dishes", r.used_paise], ["Wasted", r.wasted_paise], ["Bought", r.bought_paise]].map(([l, v]) => <div key={l as string} className="col-12 col-md-4"><div className="pos-surface-muted rounded-3 p-3"><div className="text-secondary" style={{ fontSize: "0.8rem" }}>{l}</div><div className="fw-bold" style={{ fontSize: "1.5rem" }}><Money paise={v as number} /></div><div className="text-secondary" style={{ fontSize: "0.76rem" }}>At cost</div></div></div>)}
      </div>
      {!rows.length ? <EmptyState title="Nothing moved in this period" description="Once dishes are sold, or stock is bought or wasted, the numbers appear here." /> : (
        <div className="row g-3">
          <div className="col-12 col-xl-8"><div className="table-responsive"><table className="pos-table w-100"><thead><tr><th>Item</th><th className="text-end">Used</th><th className="text-end">Wasted</th><th className="text-end">Bought</th></tr></thead><tbody>
            {rows.map((i) => <tr key={i.item_id}><td className="fw-semibold">{i.name}</td><td className="text-end">{fmtNum(i.used)} {UNIT_SHORT[i.unit]}<div className="text-secondary" style={{ fontSize: "0.75rem" }}><Money paise={i.used_paise} /></div></td><td className="text-end">{i.wasted ? <>{fmtNum(i.wasted)} {UNIT_SHORT[i.unit]}<div className="text-secondary" style={{ fontSize: "0.75rem" }}><Money paise={i.wasted_paise} /></div></> : "—"}</td><td className="text-end">{i.bought ? <>{fmtNum(i.bought)} {UNIT_SHORT[i.unit]}<div className="text-secondary" style={{ fontSize: "0.75rem" }}><Money paise={i.bought_paise} /></div></> : "—"}</td></tr>)}
          </tbody></table></div></div>
          <div className="col-12 col-xl-4"><div className="pos-surface-muted rounded-3 p-3"><div className="fw-bold mb-2">Why stock was wasted</div>
            {!r.waste_by_reason.length ? <p className="text-secondary mb-0" style={{ fontSize: "0.88rem" }}>No waste in this period.</p> : r.waste_by_reason.map((w) => <div key={w.reason} className="d-flex justify-content-between py-1" style={{ fontSize: "0.9rem" }}><span>{reasonLabel(w.reason)} <span className="text-secondary">({w.entries})</span></span><Money paise={w.value_paise} /></div>)}
          </div></div>
        </div>
      )}
    </div>
  );
}
