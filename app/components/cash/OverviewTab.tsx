"use client";

import { useCallback, useEffect, useState } from "react";
import { FaArrowDown, FaArrowUp, FaCashRegister, FaCoins, FaExclamationCircle, FaInfoCircle, FaLock, FaPiggyBank, FaWallet } from "react-icons/fa";
import type { CashApi, Overview } from "../../lib/api/cashApi";
import { ATTENTION_TONE, dayText, rulesLine } from "../../lib/cashText";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import MoneyDialog, { type MoneyMode } from "./MoneyDialog";
import { errText, Money, Stat, timeOnly } from "./shared";

/** How often the numbers refresh while the page is open and looked at. */
const POLL_MS = 4000;

/** The state of the outlet's cash right now: the boxes, the drawers that are open, and what needs a look. */
export default function OverviewTab({ api, refreshKey, onChanged, go }: { api: CashApi; refreshKey: number; onChanged: () => void; go: (tab: "history" | "shifts" | "handovers" | "day" | "settings", shiftId?: string) => void }) {
  const [o, setO] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<MoneyMode | null>(null);
  const load = useCallback(async () => {
    try { setO(await api.overview()); setError(null); } catch (e) { setError(errText(e)); }
  }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") void load(); }, POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  if (error && !o) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!o) return <LoadingState label="Counting the cash..." />;
  const pettyOn = o.settings.petty_enabled;
  const closed = o.day.status === "closed";
  const lowPetty = pettyOn && o.settings.petty_low_paise > 0 && o.petty_paise < o.settings.petty_low_paise;

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div>
          <div className="fw-bold" style={{ fontSize: "1.05rem" }}>{dayText(o.business_date)}</div>
          <div className="text-secondary" style={{ fontSize: "0.82rem" }}>{rulesLine(o.settings)}</div>
        </div>
        <div className="d-flex align-items-center gap-2">
          {closed ? <StatusChip tone="neutral"><FaLock className="me-1" size={10} />Day closed</StatusChip> : <StatusChip tone="success">Day open</StatusChip>}
          {error && <StatusChip tone="warning">Not updating</StatusChip>}
        </div>
      </div>

      <div className="row g-3">
        <div className="col-6 col-lg-3"><Stat icon={<FaPiggyBank />} label="In the safe" value={<Money paise={o.main_paise} />} hint="Counted into the book" /></div>
        {pettyOn
          ? <div className="col-6 col-lg-3"><Stat icon={<FaWallet />} label="In the petty box" value={<Money paise={o.petty_paise} />} tone={lowPetty ? "warning" : undefined} hint={lowPetty ? "Running low, top it up" : "For small daily costs"} /></div>
          : <div className="col-6 col-lg-3"><Stat icon={<FaWallet />} label="Petty box" value="Not used" hint="The owner can switch it on in Settings" /></div>}
        <div className="col-6 col-lg-3"><Stat icon={<FaCashRegister />} label="In the counters" value={<Money paise={o.in_drawers_paise} />} hint={`${o.drawers.length} ${o.drawers.length === 1 ? "drawer" : "drawers"} open`} onClick={() => go("shifts")} /></div>
        <div className="col-6 col-lg-3"><Stat icon={<FaCoins />} label="Today" value={<span><Money paise={o.today_came_in_paise} tone="good" /> <span className="text-secondary" style={{ fontSize: "0.9rem" }}>in</span></span>} hint={<span><Money paise={o.today_went_out_paise} tone="bad" /> went out</span>} onClick={() => go("history")} /></div>
      </div>

      {o.attention.length > 0 && (
        <div className="pos-surface-muted rounded-3 p-3">
          <div className="fw-bold mb-2">Needs a look</div>
          <div className="d-flex flex-column gap-2">
            {o.attention.map((a, i) => {
              const tone = ATTENTION_TONE[a.severity];
              const color = tone === "danger" ? "#b42318" : tone === "warning" ? "#b54708" : "var(--accent)";
              const Icon = a.severity === "info" ? FaInfoCircle : FaExclamationCircle;
              const target = a.code === "HANDOVER_WAITING" ? () => go("handovers") : a.code === "DAY_CLOSED" ? () => go("day") : a.shift_id ? () => go("shifts", a.shift_id) : undefined;
              return (
                <div key={`${a.code}-${i}`} className="d-flex align-items-start justify-content-between gap-2">
                  <div className="d-flex gap-2"><Icon style={{ color, marginTop: 3, flex: "none" }} /><span style={{ fontSize: "0.9rem" }}>{a.text}</span></div>
                  {target && <Button size="sm" variant="ghost" onClick={target}>Open</Button>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {o.can.move && (
        <div className="d-flex flex-wrap gap-2">
          <Button leftIcon={<FaArrowDown />} variant="soft" onClick={() => setDialog("add")} disabled={closed}>Add cash</Button>
          <Button leftIcon={<FaArrowUp />} variant="soft" onClick={() => setDialog("takeOut")} disabled={closed}>Take cash out</Button>
          <Button variant="secondary" onClick={() => setDialog("bank")} disabled={closed}>Bank</Button>
          {pettyOn && <Button variant="secondary" onClick={() => setDialog("transfer")} disabled={closed}>Safe ⇄ Petty box</Button>}
          {o.can.adjust && <Button variant="ghost" onClick={() => setDialog("adjust")} disabled={closed}>Correct a balance</Button>}
          {closed && <span className="text-secondary align-self-center" style={{ fontSize: "0.82rem" }}>The day is closed. Open it again from the Day tab to move cash.</span>}
        </div>
      )}

      <div className="pos-surface-muted rounded-3 p-3">
        <div className="fw-bold mb-2">Counters that are open</div>
        {!o.drawers.length ? (
          <p className="text-secondary mb-0" style={{ fontSize: "0.9rem" }}>No counter is open right now. When a cashier opens a shift, the drawer shows up here, live.</p>
        ) : (
          <div className="table-responsive">
            <table className="pos-table w-100">
              <thead><tr><th>Counter</th><th>Cashier</th><th>Since</th><th className="text-end">Started with</th><th className="text-end">Sold</th><th className="text-end">Cash it should hold</th><th /></tr></thead>
              <tbody>
                {o.drawers.map((d) => (
                  <tr key={d.shift_id}>
                    <td className="fw-semibold">{d.register_name}</td>
                    <td>{d.cashier_name ?? "-"}</td>
                    <td className="text-secondary">{timeOnly(d.opened_at)}</td>
                    <td className="text-end"><Money paise={d.opening_cash_paise} /></td>
                    <td className="text-end"><Money paise={d.sales_total_paise} /></td>
                    <td className="text-end"><Money paise={d.expected_cash_paise} strong /></td>
                    <td className="text-end"><Button size="sm" variant="ghost" onClick={() => go("shifts", d.shift_id)}>Details</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(o.incoming_handovers.length > 0 || o.outgoing_handovers.length > 0) && (
        <div className="pos-surface-muted rounded-3 p-3">
          <div className="fw-bold mb-2">Cash between outlets</div>
          <div className="d-flex flex-column gap-2">
            {o.incoming_handovers.map((h) => <div key={h.id} className="d-flex justify-content-between gap-2"><span><strong><Money paise={h.amount_paise} /></strong> is coming from {h.from_outlet_name ?? "another outlet"}. Count it when it arrives.</span><Button size="sm" variant="soft" onClick={() => go("handovers")}>Count</Button></div>)}
            {o.outgoing_handovers.map((h) => <div key={h.id} className="d-flex justify-content-between gap-2"><span><strong><Money paise={h.amount_paise} /></strong> is on its way to {h.to_outlet_name ?? "another outlet"}.</span><Button size="sm" variant="ghost" onClick={() => go("handovers")}>See</Button></div>)}
          </div>
        </div>
      )}

      {dialog && <MoneyDialog api={api} mode={dialog} open onClose={() => setDialog(null)} onDone={() => { onChanged(); void load(); }} pettyOn={pettyOn} main={o.main_paise} petty={o.petty_paise} />}
    </div>
  );
}
