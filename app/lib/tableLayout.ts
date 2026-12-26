/**
 * Where the table and its chairs are drawn. Pure numbers, so the rules can be tested.
 * Everything sits in a 170 x 112 box. A rectangle gets chairs on both long sides (and on the short ends from 6 seats),
 * a square gets one chair per side up to 4 seats and two per side up to 8, a round table gets its chairs in a circle.
 * More than 12 seats draws 12 chairs and a "+N" badge; the real number is still used for billing and capacity.
 */
export type SeatShape = "square" | "rectangle" | "round";
export interface SeatBox { x: number; y: number; w: number; h: number }
export interface SeatLayout {
  body: SeatBox & { round: boolean };
  chairs: SeatBox[];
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
  const chairs: SeatBox[] = [];
  let body: SeatLayout["body"];
  let w: number;
  let h: number;
  let seamX: number | null = null;
  const chair = (x: number, y: number) => chairs.push({ x, y, w: CHAIR, h: CHAIR });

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
    for (let i = 0; i < top; i++) chair(GUTTER + (bw / top) * (i + 0.5) - CHAIR / 2, 2);
    for (let i = 0; i < bottom; i++) chair(GUTTER + (bw / bottom) * (i + 0.5) - CHAIR / 2, GUTTER + bh + 2);
    if (ends >= 1) chair(2, GUTTER + bh / 2 - CHAIR / 2);
    if (ends >= 2) chair(GUTTER + bw + 2, GUTTER + bh / 2 - CHAIR / 2);
    if (joined) seamX = GUTTER + bw / 2;
  } else if (shape === "square") {
    const k = shown <= 4 ? 44 : 62;
    const side = [0, 0, 0, 0];
    for (let i = 0; i < shown; i++) side[i % 4]++;
    body = { x: GUTTER, y: GUTTER, w: k, h: k, round: false };
    w = k + GUTTER * 2; h = w;
    for (let i = 0; i < side[0]; i++) chair(GUTTER + (k / side[0]) * (i + 0.5) - CHAIR / 2, 2);
    for (let i = 0; i < side[1]; i++) chair(GUTTER + (k / side[1]) * (i + 0.5) - CHAIR / 2, GUTTER + k + 2);
    for (let i = 0; i < side[2]; i++) chair(2, GUTTER + (k / side[2]) * (i + 0.5) - CHAIR / 2);
    for (let i = 0; i < side[3]; i++) chair(GUTTER + k + 2, GUTTER + (k / side[3]) * (i + 0.5) - CHAIR / 2);
  } else {
    const d = Math.min(72, 40 + Math.max(0, shown - 4) * 5);
    const r = d / 2 + 10.5;
    w = d + GUTTER * 2; h = w;
    body = { x: GUTTER, y: GUTTER, w: d, h: d, round: true };
    for (let i = 0; i < shown; i++) {
      const a = (Math.PI * 2 * i) / shown - Math.PI / 2;
      chair(w / 2 + Math.cos(a) * r - CHAIR / 2, h / 2 + Math.sin(a) * r - CHAIR / 2);
    }
  }
  const ox = (BOX_W - w) / 2;
  const oy = (BOX_H - h) / 2;
  const move = (b: SeatBox): SeatBox => ({ ...b, x: b.x + ox, y: b.y + oy });
  return { body: { ...move(body), round: body.round }, chairs: chairs.map(move), seamX: seamX === null ? null : seamX + ox, extra };
}
