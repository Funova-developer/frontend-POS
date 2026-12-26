/**
 * Where the table and its chairs are drawn. Pure numbers, so the rules can be tested.
 * Everything sits in a 170 x 112 box. A rectangle gets chairs on both long sides (and on the short ends from 6 seats),
 * a square gets one chair per side up to 4 seats and two per side up to 8, a round table gets its chairs in a circle.
 * More than 12 seats draws 12 chairs and a "+N" badge; the real number is still used for billing and capacity.
 */
export type SeatShape = "square" | "rectangle" | "round";
export interface SeatBox { x: number; y: number; w: number; h: number }
/** A chair also says how far it is turned (degrees) so its back faces away from the table. */
export interface Chair extends SeatBox { rot: number }
export interface SeatLayout {
  body: SeatBox & { round: boolean };
  chairs: Chair[];
  /** x of the line that shows two tables pushed together, or null. */
  seamX: number | null;
  /** Seats that are not drawn (more than 12). */
  extra: number;
}
export const BOX_W = 170;
export const BOX_H = 112;
export const MAX_DRAWN = 12;
const PITCH = 22;
const CHAIR = 13;
const GUTTER = 17;

export function seatLayout(shape: SeatShape | string, seats: number, joined = false): SeatLayout {
  const n = Math.max(1, Math.floor(Number.isFinite(seats) ? seats : 1));
  const shown = Math.min(n, MAX_DRAWN);
  const extra = Math.max(0, n - MAX_DRAWN);
  const chairs: Chair[] = [];
  let body: SeatLayout["body"];
  let w: number;
  let h: number;
  let seamX: number | null = null;
  const chair = (x: number, y: number, rot: number) => chairs.push({ x, y, w: CHAIR, h: CHAIR, rot });

  if (joined || shape === "rectangle" || (shape === "square" && shown > 8)) {
    const ends = shown <= 2 ? shown : shown >= 6 ? 2 : 0;
    const rest = shown <= 2 ? 0 : shown - ends;
    const top = Math.ceil(rest / 2);
    const bottom = Math.floor(rest / 2);
    const most = Math.max(top, bottom, 2);
    const bw = Math.max(joined ? 120 : 70, PITCH * most + 16);
    const bh = 40;
    body = { x: GUTTER, y: GUTTER, w: bw, h: bh, round: false };
    w = bw + GUTTER * 2; h = bh + GUTTER * 2;
    for (let i = 0; i < top; i++) chair(GUTTER + (bw / top) * (i + 0.5) - CHAIR / 2, 2, 0);
    for (let i = 0; i < bottom; i++) chair(GUTTER + (bw / bottom) * (i + 0.5) - CHAIR / 2, GUTTER + bh + 2, 180);
    if (ends >= 1) chair(2, GUTTER + bh / 2 - CHAIR / 2, 270);
    if (ends >= 2) chair(GUTTER + bw + 2, GUTTER + bh / 2 - CHAIR / 2, 90);
    if (joined) seamX = GUTTER + bw / 2;
  } else if (shape === "square") {
    const k = shown <= 4 ? 44 : 62;
    const side = [0, 0, 0, 0];
    for (let i = 0; i < shown; i++) side[i % 4]++;
    body = { x: GUTTER, y: GUTTER, w: k, h: k, round: false };
    w = k + GUTTER * 2; h = w;
    for (let i = 0; i < side[0]; i++) chair(GUTTER + (k / side[0]) * (i + 0.5) - CHAIR / 2, 2, 0);
    for (let i = 0; i < side[1]; i++) chair(GUTTER + (k / side[1]) * (i + 0.5) - CHAIR / 2, GUTTER + k + 2, 180);
    for (let i = 0; i < side[2]; i++) chair(2, GUTTER + (k / side[2]) * (i + 0.5) - CHAIR / 2, 270);
    for (let i = 0; i < side[3]; i++) chair(GUTTER + k + 2, GUTTER + (k / side[3]) * (i + 0.5) - CHAIR / 2, 90);
  } else {
    const d = Math.min(72, 40 + Math.max(0, shown - 4) * 5);
    const r = d / 2 + 10.5;
    w = d + GUTTER * 2; h = w;
    body = { x: GUTTER, y: GUTTER, w: d, h: d, round: true };
    for (let i = 0; i < shown; i++) {
      const a = (Math.PI * 2 * i) / shown - Math.PI / 2;
      chair(w / 2 + Math.cos(a) * r - CHAIR / 2, h / 2 + Math.sin(a) * r - CHAIR / 2, Math.round((360 * i) / shown));
    }
  }
  const ox = (BOX_W - w) / 2;
  const oy = (BOX_H - h) / 2;
  const move = <B extends SeatBox>(b: B): B => ({ ...b, x: b.x + ox, y: b.y + oy });
  return { body: { ...move(body), round: body.round }, chairs: chairs.map(move), seamX: seamX === null ? null : seamX + ox, extra };
}

/** Chair numbers in the order guests fill them: clockwise, starting at the top left. */
export function seatFillOrder(l: SeatLayout): number[] {
  const cx = l.body.x + l.body.w / 2;
  const cy = l.body.y + l.body.h / 2;
  const turn = (c: SeatBox) => {
    const a = Math.atan2(c.y + c.h / 2 - cy, c.x + c.w / 2 - cx) + Math.PI / 2 + 0.0001;
    return a < 0 ? a + Math.PI * 2 : a;
  };
  return l.chairs.map((c, i) => ({ i, a: turn(c) })).sort((x, y) => x.a - y.a).map((x) => x.i);
}

/** How many of the drawn chairs show a guest. `guests` null means nobody counted them: every chair shows as taken. */
export function filledChairs(seats: number, guests: number | null | undefined, drawn: number): number {
  if (guests === null || guests === undefined) return drawn;
  const g = Math.max(0, Math.floor(guests));
  if (g === 0) return 0;
  if (seats <= drawn) return Math.min(g, drawn);
  return Math.max(1, Math.min(drawn, Math.round((g / seats) * drawn)));
}
