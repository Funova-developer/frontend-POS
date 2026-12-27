import { BOX_H, BOX_W, filledChairs, seatFillOrder, seatLayout } from "../../lib/tableLayout";

/**
 * The table and its chairs, drawn from the shape and the seats. `scale` makes a smaller copy.
 * `occupied` marks a running table. Then `guests` (the order's guest count) decides how many chairs are filled,
 * clockwise from the top, and the table says "5/6". When nobody entered the guest count, every chair shows as taken.
 * A free table has only outlined chairs.
 */
export default function SeatDrawing({ shape, seats, joined = false, label, scale = 1, occupied = false, guests = null }: { shape: string; seats: number; joined?: boolean; label?: string; scale?: number; occupied?: boolean; guests?: number | null }) {
  const l = seatLayout(shape, seats, joined);
  const px = (n: number) => `${n}px`;
  const count = occupied ? filledChairs(seats, guests, l.chairs.length) : 0;
  const on = new Set(seatFillOrder(l).slice(0, count));
  const text = label ?? (occupied && guests !== null && guests > 0 ? `${guests}/${seats}` : String(seats));
  return (
    <div className="tb-draw" style={{ width: BOX_W * scale, height: BOX_H * scale }} aria-hidden="true">
      <div className="tb-draw-in" style={{ transform: `scale(${scale})` }}>
        <div className="tb-body" style={{ left: px(l.body.x), top: px(l.body.y), width: px(l.body.w), height: px(l.body.h), borderRadius: l.body.round ? "50%" : "12px" }}><span>{text}</span></div>
        {l.seamX !== null && <i className="tb-seam" style={{ left: px(l.seamX), top: px(l.body.y), height: px(l.body.h) }} />}
        {l.chairs.map((c, i) => <i key={i} className={`tb-chair ${on.has(i) ? "on" : ""}`} style={{ left: px(c.x), top: px(c.y), transform: `rotate(${c.rot}deg)` }} />)}
        {l.extra > 0 && <span className="tb-more">+{l.extra}</span>}
      </div>
    </div>
  );
}
