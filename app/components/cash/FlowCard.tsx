"use client";

import { FaArrowDown, FaArrowUp } from "react-icons/fa";
import { formatRupees } from "../../lib/money";
import Button from "../ui/Button";
import { cardStyle, COLOR, Num, tint } from "./ui";

export interface FlowRow { label: string; v: number; n: number }

/**
 * "Came in" or "Went out" for a day: a coloured header with the total, then one line for each source with its share as a bar.
 * Sources with nothing are not listed one by one; they are named once at the bottom.
 */
export default function FlowCard({ kind, title, sub, total, rows, action }: { kind: "in" | "out"; title: string; sub: string; total: number; rows: FlowRow[]; action: { label: string; onClick: () => void } }) {
  const color = kind === "in" ? COLOR.good : COLOR.bad;
  const used = rows.filter((r) => r.v > 0).sort((a, b) => b.v - a.v);
  const empty = rows.filter((r) => r.v === 0);
  return (
    <div style={{ ...cardStyle, overflow: "hidden", display: "flex", flexDirection: "column" }}>
      <div style={{ padding: "16px 22px", background: `linear-gradient(135deg, ${tint(color, 18)}, transparent 75%)`, borderBottom: `1px solid ${tint(color, 28)}` }}>
        <div className="d-flex align-items-center justify-content-between gap-3">
          <div className="d-flex align-items-center gap-3" style={{ minWidth: 0 }}>
            <span style={{ width: 42, height: 42, borderRadius: 13, background: tint(color, 24), color, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{kind === "in" ? <FaArrowDown /> : <FaArrowUp />}</span>
            <div style={{ minWidth: 0 }}><div style={{ fontSize: 17, fontWeight: 700 }}>{title}</div><div style={{ fontSize: 13, color: COLOR.mute }}>{sub}</div></div>
          </div>
          <Num size={28} color={color}>{kind === "in" ? "+" : "−"}{formatRupees(total)}</Num>
        </div>
      </div>
      <div style={{ padding: "6px 22px 16px", flexGrow: 1 }}>
        {used.length === 0 && <div style={{ padding: "16px 0 6px", fontSize: 14, color: COLOR.mute }}>Nothing {kind === "in" ? "came in" : "went out"} yet today.</div>}
        {used.map((r, i) => (
          <div key={r.label} style={{ padding: "12px 0", borderTop: i ? `1px solid ${COLOR.line}` : undefined }}>
            <div className="d-flex justify-content-between align-items-baseline gap-3" style={{ fontSize: 14.5 }}>
              <span>{r.label} <span style={{ color: COLOR.mute, fontSize: 13 }}>· {r.n} {r.n === 1 ? "entry" : "entries"}</span></span>
              <strong style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{formatRupees(r.v)}</strong>
            </div>
            <div style={{ height: 6, borderRadius: 999, background: tint(color, 12), marginTop: 7, overflow: "hidden" }}>
              <div style={{ width: `${total > 0 ? Math.max(3, (r.v / total) * 100) : 0}%`, height: "100%", background: color, borderRadius: 999 }} />
            </div>
          </div>
        ))}
        {empty.length > 0 && <div style={{ fontSize: 12.5, color: COLOR.mute, paddingTop: used.length ? 6 : 0 }}>Nothing from: {empty.map((r) => r.label.toLowerCase()).join(", ")}.</div>}
      </div>
      <div style={{ padding: "0 14px 12px" }}><Button variant="ghost" size="sm" onClick={action.onClick}>{action.label}</Button></div>
    </div>
  );
}

