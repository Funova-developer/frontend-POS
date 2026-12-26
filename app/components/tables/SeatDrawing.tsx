import { BOX_H, BOX_W, seatLayout } from "../../lib/tableLayout";

/** The table and its chairs, drawn from the shape and the seats. `scale` makes a smaller copy for phones and pickers. */
export default function SeatDrawing({ shape, seats, joined = false, label, scale = 1 }: { shape: string; seats: number; joined?: boolean; label?: string; scale?: number }) {
  const l = seatLayout(shape, seats, joined);
  const px = (n: number) => `${n}px`;
  return (
    <div className="tb-draw" style={{ width: BOX_W * scale, height: BOX_H * scale }} aria-hidden="true">
      <div className="tb-draw-in" style={{ transform: `scale(${scale})` }}>
        <div className="tb-body" style={{ left: px(l.body.x), top: px(l.body.y), width: px(l.body.w), height: px(l.body.h), borderRadius: l.body.round ? "50%" : "10px" }}><span>{label ?? seats}</span></div>
        {l.seamX !== null && <i className="tb-seam" style={{ left: px(l.seamX), top: px(l.body.y), height: px(l.body.h) }} />}
        {l.chairs.map((c, i) => <i key={i} className="tb-chair" style={{ left: px(c.x), top: px(c.y) }} />)}
        {l.extra > 0 && <span className="tb-more">+{l.extra}</span>}
      </div>
    </div>
  );
}
