"use client";

import { useState } from "react";
import { FaArrowDown, FaArrowRight, FaArrowUp, FaBalanceScale, FaCashRegister, FaExclamationTriangle, FaMoon, FaPiggyBank, FaWallet } from "react-icons/fa";
import type { AllOutlets, OutletLine } from "../../lib/api/cashApi";
import Button from "../ui/Button";
import { formatRupees } from "../../lib/money";
import { Donut, Legend, type Part, StackBar } from "./Charts";
import { Seg } from "./CountCard";
import { Money } from "./shared";
import { Card, Chip, COLOR, Figure, Grid, Num, th, td, Tile, tint } from "./ui";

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

const SPLIT = { safe: "var(--accent)", counters: COLOR.counter, petty: COLOR.petty, way: COLOR.way };

/** Where the money sits: a ring for the whole business and one bar per outlet. */
function Split({ d, total, onPickOutlet }: { d: AllOutlets; total: number; onPickOutlet: (id: string) => void }) {
  const parts: Part[] = [
    { key: "safe", label: "In the safes", value: d.total_main_paise, color: SPLIT.safe },
    { key: "counters", label: "In the counters", value: d.total_in_drawers_paise, color: SPLIT.counters },
    { key: "petty", label: "In petty boxes", value: d.total_petty_paise, color: SPLIT.petty },
    ...(d.total_on_the_way_paise > 0 ? [{ key: "way", label: "On the way", value: d.total_on_the_way_paise, color: SPLIT.way }] : []),
  ];
  const ranked = d.outlets.map((o) => ({ o, sum: o.main_paise + o.petty_paise + o.in_drawers_paise })).sort((a, b) => b.sum - a.sum);
  const top = ranked.slice(0, 6);
  const max = top[0]?.sum ?? 0;
  return (
    <Grid min={380} gap={16}>
      <Card>
        <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 2 }}>Where the cash is</div>
        <div style={{ fontSize: 13.5, color: COLOR.mute, marginBottom: 14 }}>All outlets together</div>
        <div className="d-flex flex-wrap align-items-center gap-4">
          <Donut parts={parts} centre={<Money paise={total} />} sub="in total" />
          <Legend parts={parts} />
        </div>
      </Card>
      <Card>
        <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 2 }}>Cash by outlet</div>
        <div style={{ fontSize: 13.5, color: COLOR.mute, marginBottom: 14 }}>{ranked.length > top.length ? `The ${top.length} outlets with the most cash. See all of them below.` : "Safe, counters and petty box of each outlet"}</div>
        <div className="d-flex flex-column gap-3">
          {top.map(({ o, sum }) => (
            <button key={o.outlet_id} type="button" onClick={() => onPickOutlet(o.outlet_id)} className="border-0 bg-transparent p-0 text-start" aria-label={`Open the cash of ${o.name}`}>
              <div className="d-flex justify-content-between gap-2" style={{ fontSize: 14.5, marginBottom: 5 }}><strong style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.name}</strong><span style={{ fontVariantNumeric: "tabular-nums" }}><Money paise={sum} strong /></span></div>
              <StackBar max={max} parts={[{ key: "safe", label: "Safe", value: o.main_paise, color: SPLIT.safe }, { key: "counters", label: "Counters", value: o.in_drawers_paise, color: SPLIT.counters }, { key: "petty", label: "Petty box", value: o.petty_paise, color: SPLIT.petty }]} />
            </button>
          ))}
        </div>
      </Card>
    </Grid>
  );
}

/** Few outlets: big cards. Many outlets: a compact list with a search box, so ten or fifty outlets stay easy to scan. */
function Outlets({ d, onPick }: { d: AllOutlets; onPick: (id: string) => void }) {
  const many = d.outlets.length > 6;
  const [view, setView] = useState<"cards" | "list">(many ? "list" : "cards");
  const [q, setQ] = useState("");
  const rows = d.outlets.filter((o) => `${o.name} ${o.code ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2" style={{ marginBottom: 10 }}>
        <div style={{ fontSize: 17, fontWeight: 700 }}>Your outlets <span style={{ fontSize: 13.5, fontWeight: 400, color: COLOR.mute }}>Open one to see its safe, counters and book</span></div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          {d.outlets.length > 4 && <input className="fv-input" style={{ width: 220, minHeight: 38 }} placeholder="Find an outlet" aria-label="Find an outlet" value={q} onChange={(e) => setQ(e.target.value)} />}
          {d.outlets.length > 1 && <Seg label="View" value={view} onChange={setView} options={[{ value: "cards", label: "Cards" }, { value: "list", label: "List" }]} />}
        </div>
      </div>
      {!rows.length ? <Card><div style={{ color: COLOR.mute }}>No outlet matches &ldquo;{q}&rdquo;.</div></Card>
        : view === "cards" ? <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 340px), 420px))", gap: 16 }}>{rows.map((o) => <OutletCard key={o.outlet_id} o={o} onPick={onPick} />)}</div>
        : (
          <Card pad="0" style={{ overflow: "hidden" }}>
            <div className="table-responsive">
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 880 }}>
                <thead><tr><th style={th}>Outlet</th><th style={th}>Day</th><th style={{ ...th, textAlign: "right" }}>Safe</th><th style={{ ...th, textAlign: "right" }}>Counters</th><th style={{ ...th, textAlign: "right" }}>Petty</th><th style={{ ...th, textAlign: "right" }}>Total</th><th style={{ ...th, textAlign: "right" }}>Today in / out</th><th style={th}>Needs a look</th><th style={th} /></tr></thead>
                <tbody>
                  {rows.map((o) => {
                    const total = o.main_paise + o.petty_paise + o.in_drawers_paise;
                    return (
                      <tr key={o.outlet_id} onClick={() => onPick(o.outlet_id)} style={{ cursor: "pointer" }}>
                        <td style={td}><div style={{ fontWeight: 700 }}>{o.name}</div><div style={{ fontSize: 12.5, color: COLOR.mute }}>{o.code ?? "Outlet"} · {o.open_shifts} {o.open_shifts === 1 ? "counter" : "counters"} open</div></td>
                        <td style={td}><Chip tone={o.day_status === "closed" ? "grey" : "green"}>{o.day_status === "closed" ? "Closed" : "Open"}</Chip></td>
                        <td style={{ ...td, textAlign: "right" }}><Money paise={o.main_paise} /></td>
                        <td style={{ ...td, textAlign: "right" }}><Money paise={o.in_drawers_paise} /></td>
                        <td style={{ ...td, textAlign: "right" }}><Money paise={o.petty_paise} /></td>
                        <td style={{ ...td, textAlign: "right", fontWeight: 700 }}><Money paise={total} strong /></td>
                        <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}><Money paise={o.today_came_in_paise} tone="good" /> / <Money paise={o.today_went_out_paise} tone="bad" /></td>
                        <td style={td}>
                          <div className="d-flex flex-wrap gap-1">
                            {o.forgotten_shifts > 0 && <Chip tone="red"><FaExclamationTriangle size={10} />{o.forgotten_shifts} not closed</Chip>}
                            {o.handovers_waiting > 0 && <Chip tone="blue">{o.handovers_waiting} to count</Chip>}
                            {o.on_the_way_paise > 0 && <Chip tone="purple">On the way</Chip>}
                            {!o.forgotten_shifts && !o.handovers_waiting && !o.on_the_way_paise && <span style={{ color: COLOR.mute }}>-</span>}
                          </div>
                        </td>
                        <td style={{ ...td, textAlign: "right" }}><Button size="sm" variant="secondary" rightIcon={<FaArrowRight size={11} />} onClick={(e) => { e.stopPropagation(); onPick(o.outlet_id); }} aria-label={`Open the cash of ${o.name}`}>Open</Button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
    </div>
  );
}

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
        <Tile fill="dark" label={`Total cash, ${d.outlets.length} ${d.outlets.length === 1 ? "outlet" : "outlets"}`} value={<Money paise={total} />} hint="Safes + petty boxes + counters" />
        <Tile fill="theme" label="In the safes" value={<Money paise={d.total_main_paise} />} hint="Counted into the books" />
        <Tile fill="teal" label="In the counters" value={<Money paise={d.total_in_drawers_paise} />} hint="Still in open drawers" />
        <Tile fill="amber" label="In petty boxes" value={<Money paise={d.total_petty_paise} />} hint="Small daily spends" />
        {d.total_on_the_way_paise > 0 && <Tile fill="purple" label="On the way" value={<Money paise={d.total_on_the_way_paise} />} hint="Sent, not counted yet" />}
      </Grid>

      <Split d={d} total={total} onPickOutlet={onPick} />

      <div>
        <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 10 }}>Today, all outlets <span style={{ fontSize: 13.5, fontWeight: 400, color: COLOR.mute }}>Money that moved in the safes and petty boxes</span></div>
        <Grid min={240} gap={14}>
          <Figure icon={<FaArrowDown />} color={COLOR.good} label="Came in" value={`+${formatRupees(d.total_today_came_in_paise)}`} hint="Sales, cash added, other outlets" />
          <Figure icon={<FaArrowUp />} color={COLOR.bad} label="Went out" value={`−${formatRupees(d.total_today_went_out_paise)}`} hint="Expenses, bank, cash taken out" />
          <Figure icon={<FaBalanceScale />} color={net >= 0 ? COLOR.good : COLOR.bad} label={net >= 0 ? "Net today, more came in" : "Net today, more went out"} value={`${net >= 0 ? "+" : "−"}${formatRupees(Math.abs(net))}`} hint="Takings that only move from a counter into the safe are not counted twice" />
        </Grid>
      </div>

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

      <Outlets d={d} onPick={onPick} />
    </div>
  );
}
