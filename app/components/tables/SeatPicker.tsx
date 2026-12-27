"use client";

import { FaMinus, FaPlus } from "react-icons/fa";
import { MAX_SEATS, drawnNote, seatsProblem } from "../../lib/tableText";
import SeatDrawing from "./SeatDrawing";

export const SEAT_CHIPS = [2, 4, 6, 8, 10, 12];
export const SHAPE_OPTIONS = [{ value: "rectangle", label: "Rectangle" }, { value: "square", label: "Square" }, { value: "round", label: "Round" }];

/** Seats as quick chips plus a stepper for any number from 1 to 99. */
export function SeatsField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string | null }) {
  const n = Number(value);
  const ok = seatsProblem(value) === null;
  const set = (k: number) => onChange(String(Math.min(MAX_SEATS, Math.max(1, k))));
  return (
    <div className="d-flex flex-column gap-2">
      <div className="tb-chips" role="group" aria-label="Quick seat counts">
        {SEAT_CHIPS.map((k) => <button type="button" key={k} className="tb-chip" aria-pressed={ok && n === k} onClick={() => set(k)}>{k}</button>)}
      </div>
      <div className="tb-step">
        <button type="button" className="tb-chip" aria-label="One seat less" onClick={() => set((ok ? n : 4) - 1)}><FaMinus size={11} /></button>
        <input className="fv-input" inputMode="numeric" aria-label="Seats" value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 3))} />
        <button type="button" className="tb-chip" aria-label="One seat more" onClick={() => set((ok ? n : 4) + 1)}><FaPlus size={11} /></button>
        <span className="small text-secondary">any number, 1 to {MAX_SEATS}</span>
      </div>
      {error ? <div className="small text-danger">{error}</div> : <div className="small text-secondary">{drawnNote(ok ? n : 4)}</div>}
    </div>
  );
}

/** Three tiles that show the shape with the chosen seats. */
export function ShapeTiles({ value, seats, onChange }: { value: string; seats: number; onChange: (v: string) => void }) {
  const n = Number.isInteger(seats) && seats >= 1 ? seats : 4;
  return (
    <div className="tb-shapes tb-tone-free" role="group" aria-label="Shape">
      {SHAPE_OPTIONS.map((o) => (
        <button type="button" key={o.value} className="tb-shape" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          <SeatDrawing shape={o.value} seats={n} scale={0.55} occupied />{o.label}
        </button>
      ))}
    </div>
  );
}

/** What the captain will see. */
export function LivePreview({ name, shape, seats }: { name: string; shape: string; seats: number }) {
  const n = Number.isInteger(seats) && seats >= 1 ? seats : 4;
  return (
    <div className="tb-preview tb-tone-free">
      <div className="small text-secondary fw-bold align-self-start">What the captain sees</div>
      <div className="fw-bold align-self-start" style={{ fontSize: "1.1rem" }}>{name || "T?"}</div>
      <SeatDrawing shape={shape} seats={n} occupied />
      <div className="small text-secondary">{n} {n === 1 ? "seat" : "seats"}, {shape}</div>
    </div>
  );
}
