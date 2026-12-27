"use client";

import { useCallback, useEffect, useState } from "react";
import { FaBoxOpen, FaCoins, FaExclamationTriangle, FaTrashAlt, FaUtensils } from "react-icons/fa";
import type { StockApi, Summary } from "../../lib/api/stockApi";
import { useAction } from "../../lib/useAction";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { errText, LevelChip, Money } from "./shared";

const Stat = ({ icon, label, value, tone, onClick, hint }: { icon: React.ReactNode; label: string; value: React.ReactNode; tone?: "danger" | "warning"; onClick?: () => void; hint?: string }) => {
  const color = tone === "danger" ? "#b42318" : tone === "warning" ? "#b54708" : "var(--accent)";
  const body = (
    <div className="pos-surface-muted rounded-3 p-3 h-100 text-start w-100">
      <div className="d-flex align-items-center gap-2 text-secondary" style={{ fontSize: "0.8rem" }}><span style={{ color }}>{icon}</span>{label}</div>
      <div className="fw-bold mt-1" style={{ fontSize: "1.55rem", lineHeight: 1.1, color: tone ? color : undefined, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {hint && <div className="text-secondary mt-1" style={{ fontSize: "0.76rem" }}>{hint}</div>}
    </div>
  );
  return onClick ? <button type="button" className="border-0 bg-transparent p-0 w-100 h-100" onClick={onClick}>{body}</button> : body;
};

/** What a manager wants to see first: what is wrong, what is worth, and the one rule about running out. */
export default function OverviewTab({ api, caps, refreshKey, onChanged, go }: {
  api: StockApi; caps: { manage: boolean; purchase: boolean; waste: boolean }; refreshKey: number; onChanged: () => void; go: (tab: "items" | "recipes" | "purchases", level?: string) => void;
}) {
  const { busy, run } = useAction();
  const [s, setS] = useState<Summary | null>(null);
  const [rule, setRule] = useState<"allow" | "block" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { const [a, b] = await Promise.all([api.summary(), api.settings()]); setS(a); setRule(b.negative_stock); setError(null); } catch (e) { setError(errText(e)); }
  }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  if (error && !s) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!s || !rule) return <LoadingState label="Checking your stock..." />;
  const bad = s.counts.negative + s.counts.out + s.counts.low;
  const setRuleTo = (v: "allow" | "block") => run(() => api.saveSettings(v), { success: v === "block" ? "Orders are now refused when an ingredient is short." : "Orders are now accepted even when stock is short.", onSuccess: () => { setRule(v); onChanged(); } });
  return (
    <div className="d-flex flex-column gap-3">
      <div className="row g-3">
        <div className="col-6 col-lg-3"><Stat icon={<FaBoxOpen />} label="Items on your shelves" value={s.items} onClick={() => go("items")} /></div>
        <div className="col-6 col-lg-3"><Stat icon={<FaCoins />} label="What the shelves are worth" value={<Money paise={s.value_paise} />} hint="At the average price you paid" /></div>
        <div className="col-6 col-lg-3"><Stat icon={<FaExclamationTriangle />} label="Need attention" value={bad} tone={bad ? (s.counts.negative || s.counts.out ? "danger" : "warning") : undefined} hint={bad ? `${s.counts.negative} below zero · ${s.counts.out} finished · ${s.counts.low} low` : "Nothing is running low"} onClick={bad ? () => go("items", "attention") : undefined} /></div>
        <div className="col-6 col-lg-3"><Stat icon={<FaTrashAlt />} label="Wasted this week" value={<Money paise={s.waste_7d_paise} />} tone={s.waste_7d_paise > 0 ? "warning" : undefined} hint="At cost" /></div>
      </div>

      {s.menu_items_without_recipe > 0 && (
        <div className="fv-banner fv-banner-warn d-flex flex-wrap align-items-center justify-content-between gap-2" role="status">
          <span><FaUtensils className="me-2" />{s.menu_items_without_recipe} {s.menu_items_without_recipe === 1 ? "dish has" : "dishes have"} no recipe yet, so selling {s.menu_items_without_recipe === 1 ? "it" : "them"} does not reduce any stock.</span>
          <Button size="sm" variant="secondary" onClick={() => go("recipes")}>Add recipes</Button>
        </div>
      )}

      <div className="row g-3">
        <div className="col-12 col-xl-8">
          <div className="pos-surface-muted rounded-3 p-3 h-100">
            <div className="fw-bold mb-2">Needs attention</div>
            {!s.needs_attention.length ? (
              <p className="text-secondary mb-0" style={{ fontSize: "0.9rem" }}>Everything is above its low level. Items that run low, finish or go below zero will be listed here, the worst first.</p>
            ) : (
              <div className="table-responsive">
                <table className="pos-table w-100">
                  <thead><tr><th>Item</th><th className="text-end">On the shelf</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {s.needs_attention.slice(0, 12).map((i) => (
                      <tr key={i.id}>
                        <td className="fw-semibold">{i.name}<div className="text-secondary fw-normal" style={{ fontSize: "0.78rem" }}>{i.group_name ?? ""}</div></td>
                        <td className="text-end fw-semibold" style={{ fontVariantNumeric: "tabular-nums", color: i.level === "negative" ? "#b42318" : undefined }}>{i.quantity_text}</td>
                        <td><LevelChip level={i.level} /></td>
                        <td className="text-end">{caps.purchase && <Button size="sm" variant="soft" onClick={() => go("purchases")}>Buy</Button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {s.needs_attention.length > 12 && <Button variant="ghost" size="sm" onClick={() => go("items", "attention")}>See all {s.needs_attention.length}</Button>}
              </div>
            )}
            {s.counts.negative > 0 && <p className="text-secondary mt-2 mb-0" style={{ fontSize: "0.82rem" }}>Below zero means dishes were sold when the shelf was already empty. Buy or count the item to put the real amount back.</p>}
          </div>
        </div>
        <div className="col-12 col-xl-4">
          <div className="pos-surface-muted rounded-3 p-3 h-100">
            <div className="d-flex justify-content-between align-items-start gap-2"><div className="fw-bold">When an ingredient runs out</div><span className="text-nowrap flex-shrink-0"><StatusChip tone={rule === "allow" ? "info" : "warning"}>{rule === "allow" ? "Keep selling" : "Refuse orders"}</StatusChip></span></div>
            <p className="text-secondary mt-2" style={{ fontSize: "0.86rem" }}>{rule === "allow"
              ? "Orders are never stopped because of stock. The item goes below zero and you see it under Needs attention."
              : "An order is refused when it is sent to the kitchen if an ingredient is short. Nothing is taken and nothing is cooked."}</p>
            {caps.manage ? (
              <div className="d-flex flex-column gap-2">
                <label className="fv-choice"><input type="radio" name="rule" checked={rule === "allow"} disabled={busy} onChange={() => void setRuleTo("allow")} /><span className="fv-choice-text"><span className="fv-choice-title">Keep selling and warn me</span></span></label>
                <label className="fv-choice"><input type="radio" name="rule" checked={rule === "block"} disabled={busy} onChange={() => void setRuleTo("block")} /><span className="fv-choice-text"><span className="fv-choice-title">Refuse the order</span></span></label>
              </div>
            ) : <p className="text-secondary mb-0" style={{ fontSize: "0.82rem" }}>Only a manager can change this.</p>}
            <p className="text-secondary mt-3 mb-0" style={{ fontSize: "0.78rem" }}>This is for this outlet only. Work saved while a counter was offline is never refused, because the food was already made.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
