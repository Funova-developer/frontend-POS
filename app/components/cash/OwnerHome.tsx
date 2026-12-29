"use client";

import { FaArrowRight, FaCashRegister, FaExclamationTriangle, FaMoon, FaPiggyBank, FaWallet } from "react-icons/fa";
import type { AllOutlets, OutletLine } from "../../lib/api/cashApi";
import Button from "../ui/Button";
import { Money } from "./shared";
import { Card, Chip, COLOR, Grid, Num, Tile, tint } from "./ui";

const Mini = ({ icon, label, paise, color }: { icon: React.ReactNode; label: string; paise: number; color: string }) => (
  <div style={{ background: tint(color, 12), border: `1px solid ${tint(color, 28)}`, borderRadius: 12, padding: "10px 12px", minWidth: 0 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, color: COLOR.mute }}><span style={{ color }}>{icon}</span>{label}</div>
    <div style={{ fontSize: 16, fontWeight: 700, fontVariantNumeric: "tabular-nums", marginTop: 2 }}><Money paise={paise} /></div>
  </div>
);

/** What needs the owner, across outlets, in plain words. */
function attention(d: AllOutlets): { key: string; text: string; outletId: string; bad: boolean }[] {
  const out: { key: string; text: string; outletId: string; bad: boolean }[] = [];
  for (const o of d.outlets) {
    if (o.forgotten_shifts > 0) out.push({ key: `f${o.outlet_id}`, outletId: o.outlet_id, bad: true, text: `${o.name}: ${o.forgotten_shifts} ${o.forgotten_shifts === 1 ? "counter was" : "counters were"} not closed on an earlier day. Its cash is still in the drawer.` });
    if (o.handovers_waiting > 0) out.push({ key: `h${o.outlet_id}`, outletId: o.outlet_id, bad: false, text: `${o.name}: cash sent from another outlet is waiting to be counted.` });
  }
  return out;
}

const OutletCard = ({ o, onPick }: { o: OutletLine; onPick: (id: string) => void }) => {
  const total = o.main_paise + o.petty_paise + o.in_drawers_paise;
  const closed = o.day_status === "closed";
  return (
    <Card pad="0" style={{ overflow: "hidden", height: "100%" }}>
      <div style={{ background: "var(--hero-fill, linear-gradient(135deg, var(--accent), #0F1B2D))", color: "#fff", padding: "18px 22px" }}>
        <div className="d-flex justify-content-between align-items-start gap-2">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{o.name}</div>
            <div style={{ fontSize: 13, opacity: 0.85 }}>{o.code ?? "Outlet"} · {o.open_shifts} {o.open_shifts === 1 ? "counter" : "counters"} open</div>
          </div>
          <span style={{ background: "rgba(255,255,255,0.18)", borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 600, whiteSpace: "nowrap" }}>{closed ? "Day closed" : "Day open"}</span>
        </div>
        <div style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", opacity: 0.85, marginTop: 14 }}>Cash at this outlet</div>
        <Num size={34}><Money paise={total} /></Num>
      </div>
      <div style={{ padding: "16px 22px 18px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
          <Mini icon={<FaPiggyBank size={12} />} label="Safe" paise={o.main_paise} color="var(--accent)" />
          <Mini icon={<FaCashRegister size={12} />} label="Counters" paise={o.in_drawers_paise} color={COLOR.counter} />
          <Mini icon={<FaWallet size={12} />} label="Petty" paise={o.petty_paise} color={COLOR.petty} />
        </div>
        <div className="d-flex justify-content-between align-items-center gap-2 mt-3" style={{ fontSize: 13.5 }}>
          <span style={{ color: COLOR.mute }}>Today <Money paise={o.today_came_in_paise} tone="good" /> in · <Money paise={o.today_went_out_paise} tone="bad" /> out</span>
        </div>
        {(o.forgotten_shifts > 0 || o.handovers_waiting > 0 || o.on_the_way_paise > 0 || o.auto_close_enabled) && (
          <div className="d-flex flex-wrap gap-2 mt-2">
            {o.forgotten_shifts > 0 && <Chip tone="red"><FaExclamationTriangle size={10} />{o.forgotten_shifts} not closed</Chip>}
            {o.handovers_waiting > 0 && <Chip tone="blue">{o.handovers_waiting} to count</Chip>}
            {o.on_the_way_paise > 0 && <Chip tone="purple">Cash on the way</Chip>}
            {o.auto_close_enabled && <Chip tone="grey"><FaMoon size={10} />Auto-close</Chip>}
          </div>
        )}
        <div className="mt-3"><Button size="sm" rightIcon={<FaArrowRight size={11} />} onClick={() => onPick(o.outlet_id)} aria-label={`Open the cash of ${o.name}`}>Open this outlet</Button></div>
      </div>
    </Card>
  );
};

/** The owner's first screen: all the cash of all outlets, without opening any outlet. A card opens that outlet. */
export default function OwnerHome({ d, onPick }: { d: AllOutlets; onPick: (id: string) => void }) {
  const total = d.total_main_paise + d.total_petty_paise + d.total_in_drawers_paise + d.total_on_the_way_paise;
  const net = d.total_today_came_in_paise - d.total_today_went_out_paise;
  const alerts = attention(d);
  return (
    <div className="d-flex flex-column gap-3">
      <div>
        <h2 style={{ margin: 0, fontSize: 28, fontWeight: 700, letterSpacing: "-0.02em" }}>Cash across your business</h2>
        <div style={{ marginTop: 2, fontSize: 14, color: COLOR.mute }}>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {d.outlets.length} {d.outlets.length === 1 ? "outlet" : "outlets"} · updates live</div>
      </div>

      <Grid min={230} gap={16}>
        <Tile fill="theme" label={`Total cash, ${d.outlets.length} ${d.outlets.length === 1 ? "outlet" : "outlets"}`} value={<Money paise={total} />} hint="Safes + petty boxes + counters" />
        <Tile fill="theme" label="In the safes" value={<Money paise={d.total_main_paise} />} hint="Counted into the books" />
        <Tile fill="teal" label="In the counters" value={<Money paise={d.total_in_drawers_paise} />} hint="Still in open drawers" />
        <Tile fill="amber" label="In petty boxes" value={<Money paise={d.total_petty_paise} />} hint="Small daily spends" />
        {d.total_on_the_way_paise > 0 && <Tile fill="purple" label="On the way" value={<Money paise={d.total_on_the_way_paise} />} hint="Sent, not counted yet" />}
      </Grid>

      <Card>
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
          <div style={{ fontSize: 17, fontWeight: 700 }}>Today, all outlets</div>
          <div className="d-flex flex-wrap gap-4 align-items-baseline">
            <span>Came in <Num size={22} color={COLOR.good}><Money paise={d.total_today_came_in_paise} /></Num></span>
            <span>Went out <Num size={22} color={COLOR.bad}><Money paise={d.total_today_went_out_paise} /></Num></span>
            <span style={{ fontWeight: 600 }}>Net <Num size={22} color={net >= 0 ? COLOR.good : COLOR.bad}><Money paise={Math.abs(net)} /></Num> <span style={{ color: COLOR.mute, fontWeight: 400, fontSize: 13 }}>{net >= 0 ? "more" : "less"}</span></span>
          </div>
        </div>
        <div style={{ fontSize: 12.5, color: COLOR.mute, marginTop: 8 }}>Counted in the safes and petty boxes. Takings that only move from a counter into the safe are not counted twice.</div>
      </Card>

      {alerts.length > 0 && (
        <Card pad="16px 22px" style={{ background: tint(COLOR.bad, 8), border: `1px solid ${tint(COLOR.bad, 30)}` }}>
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Needs your attention · {alerts.length}</div>
          {alerts.map((a, i) => (
            <div key={a.key} className="d-flex align-items-center justify-content-between gap-3 flex-wrap" style={{ padding: "10px 0", borderTop: i ? `1px solid ${COLOR.line}` : undefined }}>
              <span className="d-flex align-items-start gap-2"><FaExclamationTriangle style={{ color: a.bad ? COLOR.bad : "var(--accent)", marginTop: 4, flex: "none" }} /><span style={{ fontSize: 14.5 }}>{a.text}</span></span>
              <Button size="sm" variant="secondary" onClick={() => onPick(a.outletId)}>Open</Button>
            </div>
          ))}
        </Card>
      )}

      <div>
        <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 10 }}>Your outlets <span style={{ fontSize: 13.5, fontWeight: 400, color: COLOR.mute }}>Open one to see its safe, counters and book</span></div>
        <Grid min={340} gap={16}>{d.outlets.map((o) => <OutletCard key={o.outlet_id} o={o} onPick={onPick} />)}</Grid>
      </div>
    </div>
  );
}
