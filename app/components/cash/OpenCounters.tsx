"use client";

import { useState } from "react";
import { FaChevronDown } from "react-icons/fa";
import type { Overview } from "../../lib/api/cashApi";
import { formatRupees } from "../../lib/money";
import Button from "../ui/Button";
import { timeOnly } from "./shared";
import { Card, Chip, COLOR, H, Num, tint } from "./ui";

type Drawer = Overview["drawers"][number];

/** The counters that are open now. One counter shows its figures at once; many counters fold up, and a click opens the one you want. */
export default function OpenCounters({ drawers, onAll, onOpen }: { drawers: Drawer[]; onAll: () => void; onOpen: (shiftId: string) => void }) {
  const many = drawers.length > 2;
  const [open, setOpen] = useState<Set<string>>(new Set());
  const isOpen = (id: string) => !many || open.has(id);
  const toggle = (id: string) => setOpen((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allOpen = open.size === drawers.length;
  const sum = drawers.reduce((n, d) => n + d.expected_cash_paise, 0);
  return (
    <Card>
      <H right={<div className="d-flex gap-1">{many && <Button size="sm" variant="ghost" onClick={() => setOpen(allOpen ? new Set() : new Set(drawers.map((d) => d.shift_id)))}>{allOpen ? "Fold all" : "Open all"}</Button>}<Button size="sm" variant="ghost" onClick={onAll}>All counters</Button></div>}
        sub={drawers.length ? `${drawers.length} ${drawers.length === 1 ? "drawer" : "drawers"} · ${formatRupees(sum)} should be in them` : undefined}>Counters open right now</H>
      {!drawers.length ? <p style={{ fontSize: 14, color: COLOR.mute, margin: "8px 0 0" }}>No counter is open. When a cashier opens a shift, the drawer shows up here, live.</p> : (
        <div className="d-flex flex-column gap-2" style={{ marginTop: 10 }}>
          {drawers.map((d) => {
            const on = isOpen(d.shift_id);
            const color = d.forgotten ? COLOR.bad : COLOR.counter;
            return (
              <div key={d.shift_id} style={{ border: `1px solid ${d.forgotten ? tint(COLOR.bad, 45) : COLOR.line}`, borderRadius: 14, overflow: "hidden", background: d.forgotten ? tint(COLOR.bad, 6) : undefined }}>
                <button type="button" onClick={() => many && toggle(d.shift_id)} aria-expanded={on} disabled={!many} className="w-100 bg-transparent border-0 d-flex align-items-center gap-3" style={{ padding: "14px 18px", textAlign: "left", color: "inherit", cursor: many ? "pointer" : "default" }}>
                  <span style={{ width: 8, alignSelf: "stretch", borderRadius: 999, background: color, flex: "none" }} />
                  <span style={{ flexGrow: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontWeight: 700, fontSize: 16 }}>{d.register_name}</span>
                    <span style={{ display: "block", fontSize: 13, color: COLOR.mute }}>{d.cashier_name ?? "Cashier"}</span>
                  </span>
                  {d.forgotten ? <Chip tone="red">Not closed since {d.business_date}</Chip> : <Chip tone="teal">Open since {timeOnly(d.opened_at)}</Chip>}
                  {many && <span style={{ textAlign: "right" }}><span style={{ display: "block", fontSize: 11.5, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: COLOR.mute }}>Should hold</span><Num size={18}>{formatRupees(d.expected_cash_paise)}</Num></span>}
                  {many && <FaChevronDown size={12} style={{ color: COLOR.mute, transform: on ? "rotate(180deg)" : undefined, transition: "transform .15s", flex: "none" }} />}
                </button>
                {on && (
                  <div style={{ padding: "0 18px 16px" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
                      <Mini label="Started with" value={formatRupees(d.opening_cash_paise)} />
                      <Mini label="Cash sales" value={formatRupees(d.cash_taken_paise)} />
                      <Mini label="Should hold" value={formatRupees(d.expected_cash_paise)} hot />
                    </div>
                    <div style={{ marginTop: 12 }}><Button size="sm" variant="secondary" onClick={() => onOpen(d.shift_id)}>Open this counter</Button></div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

const Mini = ({ label, value, hot }: { label: string; value: string; hot?: boolean }) => (
  <div style={{ borderRadius: 12, padding: "12px 14px", border: `1px solid ${hot ? "var(--accent)" : COLOR.line}`, background: hot ? "var(--accent-soft)" : "transparent" }}>
    <div style={{ fontSize: 12.5, fontWeight: 600, color: COLOR.mute }}>{label}</div>
    <Num size={20}>{value}</Num>
  </div>
);
