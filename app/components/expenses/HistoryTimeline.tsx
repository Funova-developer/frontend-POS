"use client";

import { FaBan, FaCheckCircle, FaPen, FaPlus } from "react-icons/fa";
import type { HistoryRow } from "../../lib/api/expenseApi";
import { ACTION_TEXT, changeLines } from "../../lib/expenseText";
import { when } from "../cash/shared";
import { Chip, COLOR, tint, type Tone } from "../cash/ui";

const ACTION_TONE: Record<string, Tone> = { created: "green", edited: "blue", voided: "red", file_added: "teal" };

/** Every change ever made to one expense, newest first: who, when, why and what changed. */
export default function HistoryTimeline({ history }: { history: HistoryRow[] }) {
  const e = { history };
  return (
    <ol className="list-unstyled mb-0 d-flex flex-column gap-3" style={{ position: "relative" }}>
      {[...e.history].reverse().map((h, i, all) => (
        <li key={h.n} className="d-flex gap-3">
          <div className="d-flex flex-column align-items-center flex-shrink-0">
            <span aria-hidden="true" className="d-inline-flex align-items-center justify-content-center" style={{ width: 28, height: 28, borderRadius: 999, background: tint(h.action === "voided" ? COLOR.bad : h.action === "created" ? COLOR.good : "var(--accent)", 16), color: h.action === "voided" ? COLOR.bad : h.action === "created" ? COLOR.good : "var(--accent)" }}>{h.action === "voided" ? <FaBan size={12} /> : h.action === "edited" ? <FaPen size={11} /> : h.action === "file_added" ? <FaPlus size={11} /> : <FaCheckCircle size={13} />}</span>
            {i < all.length - 1 && <span style={{ flex: 1, width: 2, background: COLOR.line, marginTop: 4 }} />}
          </div>
          <div style={{ minWidth: 0, paddingBottom: 4 }}>
            <div className="d-flex flex-wrap gap-2 align-items-center"><Chip tone={ACTION_TONE[h.action] ?? "grey"}>{ACTION_TEXT[h.action]}</Chip><span style={{ fontSize: 14.5, fontWeight: 600 }}>{h.by_name ?? "Someone"}</span><span style={{ fontSize: 13, color: COLOR.mute }}>{when(h.at)}</span></div>
            {h.reason && <div style={{ fontSize: 14, marginTop: 4 }}>Reason: {h.reason}</div>}
            {changeLines(h.changes).map((l) => <div key={l} style={{ fontSize: 13.5, color: COLOR.mute, marginTop: 2 }}>{l}</div>)}
          </div>
        </li>
      ))}
    </ol>
  );
}
