/**
 * Money maths for splitting a bill. Everything is whole paise: the parts always add up to the total, to the paisa.
 */

/** Divides a total into `ways` shares. The few paise that do not divide go to the first shares, one each. */
export function splitEvenly(totalPaise: number, ways: number): number[] {
  const n = Math.max(1, Math.floor(ways));
  const total = Math.max(0, Math.round(totalPaise));
  const base = Math.floor(total / n);
  const extra = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}

/** What a part of a line costs, from the line's total (price with tax) and its quantity. Rounded to the paisa. */
export function partOfLine(lineTotalPaise: number, lineQuantity: number, partQuantity: number): number {
  if (lineQuantity <= 0) return 0;
  return Math.round((lineTotalPaise * partQuantity) / lineQuantity);
}

/** How many of a line stay with the first bill, once the others took theirs. Never below zero. */
export function quantityLeft(lineQuantity: number, taken: number[]): number {
  return Math.max(0, lineQuantity - taken.reduce((s, q) => s + q, 0));
}
