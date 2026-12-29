"use client";

import { FaCashRegister, FaChevronRight, FaExchangeAlt, FaExclamationTriangle, FaMoon, FaPiggyBank, FaWallet } from "react-icons/fa";
import type { AllOutlets, OutletLine } from "../../lib/api/cashApi";
import StatusChip from "../ui/StatusChip";
import { Money } from "./shared";

const COLORS = { safe: "var(--accent)", counters: "#0B7A75", petty: "#C27A00", way: "#7A4FE0" };

const Legend = ({ color, label, paise }: { color: string; label: string; paise: number }) => (
  <div>
    <div className="d-flex align-items-center gap-2 text-secondary" style={{ fontSize: "0.82rem" }}><span style={{ width: 10, height: 10, borderRadius: 3, background: color, flex: "none" }} />{label}</div>
    <div className="fw-bold" style={{ fontSize: "1.2rem", fontVariantNumeric: "tabular-nums" }}><Money paise={paise} /></div>
  </div>
);

/** What needs the owner, across outlets, in plain words. */
function attention(d: AllOutlets): { key: string; text: string; outletId: string; tone: "danger" | "warning" | "info" }[] {
  const out: { key: string; text: string; outletId: string; tone: "danger" | "warning" | "info" }[] = [];
  for (const o of d.outlets) {
    if (o.forgotten_shifts > 0) out.push({ key: `f${o.outlet_id}`, outletId: o.outlet_id, tone: "danger", text: `${o.name}: ${o.forgotten_shifts} ${o.forgotten_shifts === 1 ? "counter was" : "counters were"} not closed on an earlier day. Its cash is still in the drawer.` });
    if (o.handovers_waiting > 0) out.push({ key: `h${o.outlet_id}`, outletId: o.outlet_id, tone: "info", text: `${o.name}: cash sent from another outlet is waiting to be counted.` });
  }
  return out;
}

const OutletCard = ({ o, onPick }: { o: OutletLine; onPick: (id: string) => void }) => {
  const total = o.main_paise + o.petty_paise + o.in_drawers_paise;
  return (
    <button type="button" onClick={() => onPick(o.outlet_id)} className="pos-surface text-start p-3 p-md-4 w-100 h-100 border-0" style={{ cursor: "pointer" }} aria-label={`Open the cash of ${o.name}`}>
      <div className="d-flex justify-content-between align-items-start gap-2">
        <div>
          <div className="fw-bold" style={{ fontSize: "1.1rem" }}>{o.name}</div>
          <div className="text-secondary" style={{ fontSize: "0.8rem" }}>{o.code ?? "Outlet"} · {o.open_shifts} {o.open_shifts === 1 ? "counter" : "counters"} open</div>
        </div>
        <StatusChip tone={o.day_status === "closed" ? "neutral" : "success"}>{o.day_status === "closed" ? "Day closed" : "Day open"}</StatusChip>
      </div>
      <div className="text-secondary mt-3" style={{ fontSize: "0.8rem" }}>Cash at this outlet</div>
      <div className="fw-bold" style={{ fontSize: "1.9rem", lineHeight: 1.1, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}><Money paise={total} /></div>
      <div className="row g-2 mt-2" style={{ fontSize: "0.82rem" }}>
        <div className="col-4"><div className="text-secondary d-flex align-items-center gap-1"><FaPiggyBank size={11} />Safe</div><div className="fw-semibold"><Money paise={o.main_paise} /></div></div>
        <div className="col-4"><div className="text-secondary d-flex align-items-center gap-1"><FaCashRegister size={11} />Counters</div><div className="fw-semibold"><Money paise={o.in_drawers_paise} /></div></div>
        <div className="col-4"><div className="text-secondary d-flex align-items-center gap-1"><FaWallet size={11} />Petty</div><div className="fw-semibold"><Money paise={o.petty_paise} /></div></div>
      </div>
      <div className="d-flex justify-content-between align-items-center mt-3 pt-2" style={{ borderTop: "1px solid var(--border-color)", fontSize: "0.82rem" }}>
        <span className="text-secondary">Today <Money paise={o.today_came_in_paise} tone="good" /> in · <Money paise={o.today_went_out_paise} tone="bad" /> out</span>
        <FaChevronRight className="text-secondary" size={11} />
      </div>
      {(o.forgotten_shifts > 0 || o.handovers_waiting > 0 || o.on_the_way_paise > 0 || o.auto_close_enabled) && (
        <div className="d-flex flex-wrap gap-1 mt-2">
          {o.forgotten_shifts > 0 && <StatusChip tone="danger"><FaExclamationTriangle size={10} className="me-1" />{o.forgotten_shifts} not closed</StatusChip>}
          {o.handovers_waiting > 0 && <StatusChip tone="info">{o.handovers_waiting} to count</StatusChip>}
          {o.on_the_way_paise > 0 && <StatusChip tone="neutral">On the way</StatusChip>}
          {o.auto_close_enabled && <StatusChip tone="neutral"><FaMoon size={10} className="me-1" />Auto-close</StatusChip>}
        </div>
      )}
    </button>
  );
};

/** The owner's first screen: all the cash of all outlets, without opening any outlet. A card opens that outlet. */
export default function OwnerHome({ d, onPick }: { d: AllOutlets; onPick: (id: string) => void }) {
  const total = d.total_main_paise + d.total_petty_paise + d.total_in_drawers_paise + d.total_on_the_way_paise;
  const share = (v: number) => (total > 0 ? Math.max(v > 0 ? 1.5 : 0, (v / total) * 100) : 0);
  const net = d.total_today_came_in_paise - d.total_today_went_out_paise;
  const alerts = attention(d);
  return (
    <div className="d-flex flex-column gap-3">
      <div>
        <h2 style={{ margin: 0, fontSize: 28, fontWeight: 700, letterSpacing: "-0.02em" }}>Cash across your business</h2>
        <div style={{ marginTop: 2, fontSize: 14, color: "var(--text-secondary)" }}>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {d.outlets.length} {d.outlets.length === 1 ? "outlet" : "outlets"} · updates live</div>
      </div>
      <div className="pos-surface p-3 p-md-4">
        <div className="row g-4">
          <div className="col-12 col-lg-8">
            <div className="text-secondary fw-semibold" style={{ fontSize: "0.9rem" }}>Total cash across {d.outlets.length} {d.outlets.length === 1 ? "outlet" : "outlets"}</div>
            <div className="fw-bold my-1" style={{ fontSize: "clamp(2rem, 5vw, 3rem)", lineHeight: 1.05, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}><Money paise={total} /></div>
            <div className="d-flex gap-1 my-3" style={{ height: 14 }} role="img" aria-label="How the cash is split between safes, counters, petty boxes and cash on the way">
              {[[d.total_main_paise, COLORS.safe], [d.total_in_drawers_paise, COLORS.counters], [d.total_petty_paise, COLORS.petty], [d.total_on_the_way_paise, COLORS.way]].map(([v, c], i) => (
                (v as number) > 0 ? <div key={i} style={{ width: `${share(v as number)}%`, background: c as string, borderRadius: 7 }} /> : null
              ))}
            </div>
            <div className="d-flex flex-wrap gap-4">
              <Legend color={COLORS.safe} label="In the safes" paise={d.total_main_paise} />
              <Legend color={COLORS.counters} label="In the counters" paise={d.total_in_drawers_paise} />
              <Legend color={COLORS.petty} label="In petty boxes" paise={d.total_petty_paise} />
              {d.total_on_the_way_paise > 0 && <Legend color={COLORS.way} label="On the way" paise={d.total_on_the_way_paise} />}
            </div>
          </div>
          <div className="col-12 col-lg-4">
            <div className="h-100 d-flex flex-column justify-content-center gap-2 ps-lg-4" style={{ borderLeft: "1px solid var(--border-color)" }}>
              <div className="text-secondary fw-semibold" style={{ fontSize: "0.9rem" }}>Today, all outlets</div>
              <div className="d-flex justify-content-between align-items-baseline"><span>Came in</span><span className="fw-bold fs-5"><Money paise={d.total_today_came_in_paise} tone="good" /></span></div>
              <div className="d-flex justify-content-between align-items-baseline"><span>Went out</span><span className="fw-bold fs-5"><Money paise={d.total_today_went_out_paise} tone="bad" /></span></div>
              <div className="d-flex justify-content-between align-items-baseline pt-2" style={{ borderTop: "1px solid var(--border-color)" }}><span className="fw-semibold">Net today</span><span className="fw-bold fs-5"><Money paise={Math.abs(net)} tone={net >= 0 ? "good" : "bad"} /> <span className="text-secondary fw-normal" style={{ fontSize: "0.8rem" }}>{net >= 0 ? "more" : "less"}</span></span></div>
              <div className="text-secondary" style={{ fontSize: "0.75rem" }}>Counted in the safes and petty boxes. Takings that only move from a counter into the safe are not counted twice.</div>
            </div>
          </div>
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="pos-surface p-3 p-md-4">
          <div className="fw-bold mb-2">Needs your attention · {alerts.length}</div>
          <div className="d-flex flex-column">
            {alerts.map((a) => (
              <button key={a.key} type="button" onClick={() => onPick(a.outletId)} className="d-flex align-items-center justify-content-between gap-3 text-start border-0 bg-transparent py-2" style={{ borderTop: "1px solid var(--border-color)" }}>
                <span className="d-flex align-items-start gap-2"><FaExclamationTriangle style={{ color: a.tone === "danger" ? "#b42318" : a.tone === "warning" ? "#b54708" : "var(--accent)", marginTop: 4, flex: "none" }} /><span style={{ fontSize: "0.92rem" }}>{a.text}</span></span>
                <span className="text-secondary text-nowrap" style={{ fontSize: "0.82rem" }}>Open <FaChevronRight size={9} /></span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="fw-bold mb-2 d-flex align-items-center gap-2"><FaExchangeAlt style={{ color: "var(--accent)" }} />Your outlets <span className="text-secondary fw-normal" style={{ fontSize: "0.85rem" }}>Tap one to see its safe, counters and book</span></div>
        <div className="row g-3">
          {d.outlets.map((o) => <div key={o.outlet_id} className="col-12 col-md-6 col-xl-4"><OutletCard o={o} onPick={onPick} /></div>)}
        </div>
      </div>
    </div>
  );
}
