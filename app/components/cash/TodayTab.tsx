"use client";

import { useCallback, useEffect, useState } from "react";
import { FaArrowDown, FaArrowUp, FaCashRegister, FaExclamationCircle, FaInfoCircle, FaLock, FaMoon, FaPiggyBank, FaWallet } from "react-icons/fa";
import type { BookLine, CashApi, Overview } from "../../lib/api/cashApi";
import { ATTENTION_TONE, dayText, rulesLine } from "../../lib/cashText";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";
import { ErrorState, LoadingState } from "../ui/StateBoxes";
import { LineRow } from "./BookTab";
import MoneyDialog, { type MoneyMode } from "./MoneyDialog";
import { errText, Money, timeOnly, when } from "./shared";

export type CashTab = "today" | "book" | "counters" | "handovers" | "day" | "rules";

const Box = ({ icon, label, value, hint, tone, color }: { icon: React.ReactNode; label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "warning"; color: string }) => (
  <div className="pos-surface p-3 h-100" style={{ borderTop: `3px solid ${color}` }}>
    <div className="d-flex align-items-center gap-2 text-secondary" style={{ fontSize: "0.85rem" }}><span style={{ color }}>{icon}</span>{label}</div>
    <div className="fw-bold mt-1" style={{ fontSize: "1.9rem", lineHeight: 1.1, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em", color: tone === "warning" ? "#b54708" : undefined }}>{value}</div>
    {hint && <div className="text-secondary mt-1" style={{ fontSize: "0.78rem" }}>{hint}</div>}
  </div>
);

/** The state of the outlet's cash right now: where the money is, what needs a look, the open counters and the latest things that happened. */
export default function TodayTab({ api, refreshKey, onChanged, go }: { api: CashApi; refreshKey: number; onChanged: () => void; go: (tab: CashTab, shiftId?: string) => void }) {
  const [o, setO] = useState<Overview | null>(null);
  const [recent, setRecent] = useState<BookLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<MoneyMode | null>(null);
  const load = useCallback(async () => {
    try {
      const [ov, bk] = await Promise.all([api.overview(), api.book({ limit: 8 })]);
      setO((prev) => (JSON.stringify(prev) === JSON.stringify(ov) ? prev : ov)); setRecent(bk.data); setError(null);
    } catch (e) { setError(errText(e)); }
  }, [api]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load, refreshKey]);

  if (error && !o) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!o) return <LoadingState label="Counting the cash..." />;
  const pettyOn = o.settings.petty_enabled;
  const closed = o.day.status === "closed";
  const lowPetty = pettyOn && o.settings.petty_low_paise > 0 && o.petty_paise < o.settings.petty_low_paise;
  const run = o.auto_close.last_run;

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div>
          <div className="fw-bold" style={{ fontSize: "1.15rem" }}>{dayText(o.business_date)}</div>
          <div className="text-secondary" style={{ fontSize: "0.82rem" }}>{rulesLine(o.settings)}</div>
        </div>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          {o.auto_close.enabled
            ? <StatusChip tone="neutral"><FaMoon className="me-1" size={10} />Closes by itself at {o.auto_close.time}</StatusChip>
            : <StatusChip tone="neutral">Auto-close is off</StatusChip>}
          {closed ? <StatusChip tone="neutral"><FaLock className="me-1" size={10} />Day closed</StatusChip> : <StatusChip tone="success">Day open</StatusChip>}
          {error && <StatusChip tone="warning">Not updating</StatusChip>}
        </div>
      </div>

      {run && (run.problem || run.shifts_closed > 0) && (
        <div className={`fv-banner ${run.problem ? "fv-banner-warn" : ""}`} role="status">
          <span>
            <strong>{run.problem ? "Auto-close could not finish" : "Closed by itself"}</strong> for {dayText(run.business_date)}, {when(run.ran_at)}.{" "}
            {run.shifts_closed > 0 && <>{run.shifts_closed} {run.shifts_closed === 1 ? "counter" : "counters"} closed without a count, <Money paise={run.moved_to_safe_paise} /> moved to the safe. </>}
            {run.problem}
          </span>
        </div>
      )}

      <div className="row g-3">
        <div className="col-6 col-lg-3"><Box color="var(--accent)" icon={<FaPiggyBank />} label="In the safe" value={<Money paise={o.main_paise} />} hint="As the book says" /></div>
        <div className="col-6 col-lg-3">
          {pettyOn
            ? <Box color="#C27A00" icon={<FaWallet />} label="In the petty box" value={<Money paise={o.petty_paise} />} tone={lowPetty ? "warning" : undefined} hint={lowPetty ? "Running low. Top it up from the safe." : "For small daily costs"} />
            : <Box color="#C27A00" icon={<FaWallet />} label="Petty box" value="Not used" hint="The owner can switch it on in Rules" />}
        </div>
        <div className="col-6 col-lg-3"><Box color="#0B7A75" icon={<FaCashRegister />} label="In the counters" value={<Money paise={o.in_drawers_paise} />} hint={`${o.drawers.length} ${o.drawers.length === 1 ? "drawer" : "drawers"} open now`} /></div>
        <div className="col-6 col-lg-3"><Box color="#7A4FE0" icon={<FaArrowDown />} label="Today in the safe and petty box" value={<span style={{ fontSize: "1.3rem" }}><Money paise={o.today_came_in_paise} tone="good" /> <span className="text-secondary" style={{ fontSize: "0.8rem" }}>in</span></span>} hint={<><Money paise={o.today_went_out_paise} tone="bad" /> went out</>} /></div>
      </div>

      {o.attention.length > 0 && (
        <div className="pos-surface p-3 p-md-4">
          <div className="fw-bold mb-2">Needs a look · {o.attention.length}</div>
          <div className="d-flex flex-column gap-2">
            {o.attention.map((a, i) => {
              const tone = ATTENTION_TONE[a.severity];
              const color = tone === "danger" ? "#b42318" : tone === "warning" ? "#b54708" : "var(--accent)";
              const Icon = a.severity === "info" ? FaInfoCircle : FaExclamationCircle;
              const target = a.code === "HANDOVER_WAITING" ? () => go("handovers") : a.code === "DAY_CLOSED" ? () => go("day") : a.shift_id ? () => go("counters", a.shift_id) : undefined;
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
        <div className="d-flex flex-wrap gap-2 align-items-center">
          <Button leftIcon={<FaArrowDown />} variant="soft" onClick={() => setDialog("add")} disabled={closed}>Add cash</Button>
          <Button leftIcon={<FaArrowUp />} variant="soft" onClick={() => setDialog("takeOut")} disabled={closed}>Take cash out</Button>
          <Button variant="secondary" onClick={() => setDialog("bank")} disabled={closed}>Bank</Button>
          {pettyOn && <Button variant="secondary" onClick={() => setDialog("transfer")} disabled={closed}>Safe ⇄ Petty box</Button>}
          {o.can.adjust && <Button variant="ghost" onClick={() => setDialog("adjust")} disabled={closed}>Correct a balance</Button>}
          {closed && <span className="text-secondary" style={{ fontSize: "0.82rem" }}>The day is closed. Open it again from &ldquo;Close the day&rdquo; to move cash.</span>}
        </div>
      )}

      <div className="pos-surface p-3 p-md-4">
        <div className="d-flex justify-content-between align-items-center mb-2">
          <div className="fw-bold">Counters open now</div>
          <Button size="sm" variant="ghost" onClick={() => go("counters")}>All counters</Button>
        </div>
        {!o.drawers.length ? (
          <p className="text-secondary mb-0" style={{ fontSize: "0.9rem" }}>No counter is open. When a cashier opens a shift, the drawer shows up here, live.</p>
        ) : (
          <div className="row g-3">
            {o.drawers.map((d) => (
              <div key={d.shift_id} className="col-12 col-md-6 col-xl-4">
                <button type="button" onClick={() => go("counters", d.shift_id)} className="text-start w-100 h-100 rounded-3 p-3 bg-transparent" style={{ border: `1px solid ${d.forgotten ? "#b42318" : "var(--border-color)"}` }}>
                  <div className="d-flex justify-content-between gap-2">
                    <div><div className="fw-semibold">{d.register_name}</div><div className="text-secondary" style={{ fontSize: "0.8rem" }}>{d.cashier_name ?? "Cashier"} · since {d.forgotten ? `${d.business_date} ` : ""}{timeOnly(d.opened_at)}</div></div>
                    {d.forgotten ? <StatusChip tone="danger">Not closed</StatusChip> : <StatusChip tone="success">Open</StatusChip>}
                  </div>
                  <div className="text-secondary mt-2" style={{ fontSize: "0.78rem" }}>Should hold</div>
                  <div className="fw-bold" style={{ fontSize: "1.4rem", fontVariantNumeric: "tabular-nums" }}><Money paise={d.expected_cash_paise} /></div>
                  <div className="text-secondary" style={{ fontSize: "0.78rem" }}>Started with <Money paise={d.opening_cash_paise} /> · sold <Money paise={d.sales_total_paise} /></div>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {(o.incoming_handovers.length > 0 || o.outgoing_handovers.length > 0) && (
        <div className="pos-surface p-3 p-md-4">
          <div className="d-flex justify-content-between align-items-center mb-2"><div className="fw-bold">Cash between outlets</div><Button size="sm" variant="ghost" onClick={() => go("handovers")}>Open</Button></div>
          <div className="d-flex flex-column gap-2">
            {o.incoming_handovers.map((h) => <div key={h.id}><strong><Money paise={h.amount_paise} /></strong> is coming from {h.from_outlet_name ?? "another outlet"}. Count it when it arrives.</div>)}
            {o.outgoing_handovers.map((h) => <div key={h.id}><strong><Money paise={h.amount_paise} /></strong> is on its way to {h.to_outlet_name ?? "another outlet"}.</div>)}
          </div>
        </div>
      )}

      <div className="pos-surface p-3 p-md-4">
        <div className="d-flex justify-content-between align-items-center mb-1"><div className="fw-bold">Latest in the cash book</div><Button size="sm" variant="ghost" onClick={() => go("book")}>See everything</Button></div>
        {!recent?.length ? <p className="text-secondary mb-0" style={{ fontSize: "0.9rem" }}>Nothing yet. Every sale, expense and cash move will be listed here with who did it.</p> : recent.map((l) => <LineRow key={l.id} l={l} compact />)}
      </div>

      {dialog && <MoneyDialog api={api} mode={dialog} open onClose={() => setDialog(null)} onDone={() => { onChanged(); void load(); }} pettyOn={pettyOn} main={o.main_paise} petty={o.petty_paise} />}
    </div>
  );
}
