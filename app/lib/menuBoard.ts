import type { Category, MenuProduct } from "./api/menuApi";

/** Pure rules of the menu page (sorting, counting, re-numbering, "x seconds ago"). Kept apart from the screen so they can be tested. */

export type SortKey = "menu" | "name" | "price_up" | "price_down";
export const SORT_LABEL: Record<SortKey, string> = { menu: "Menu order", name: "Name A to Z", price_up: "Price, low to high", price_down: "Price, high to low" };

export function sortItems(list: MenuProduct[], key: SortKey): MenuProduct[] {
  const byName = (a: MenuProduct, b: MenuProduct) => a.name.localeCompare(b.name);
  const copy = [...list];
  if (key === "name") return copy.sort(byName);
  if (key === "price_up") return copy.sort((a, b) => a.price_paise - b.price_paise || byName(a, b));
  if (key === "price_down") return copy.sort((a, b) => b.price_paise - a.price_paise || byName(a, b));
  return copy.sort((a, b) => a.sort_order - b.sort_order || byName(a, b));
}

export function matchesText(p: MenuProduct, q: string): boolean {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  return [p.name, p.name_local, p.sku, p.short_code, p.category_name].some((x) => x?.toLowerCase().includes(t));
}

/** Categories of one level, in the order the menu shows them. */
export function siblings(all: Category[], parentId: string | null): Category[] {
  return all.filter((c) => (c.parent_id ?? null) === parentId).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}

/**
 * Moves one category up or down among its siblings and gives every sibling a clean number 0, 1, 2...
 * Returns only the categories whose number changed (those are the ones to save), or [] when it cannot move.
 */
export function moveCategory(all: Category[], id: string, dir: -1 | 1): { id: string; sort_order: number }[] {
  const me = all.find((c) => c.id === id);
  if (!me) return [];
  const list = siblings(all, me.parent_id ?? null);
  const from = list.findIndex((c) => c.id === id);
  const to = from + dir;
  if (from < 0 || to < 0 || to >= list.length) return [];
  const next = [...list];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next.map((c, i) => ({ id: c.id, sort_order: i })).filter((u) => list.find((c) => c.id === u.id)?.sort_order !== u.sort_order);
}

/** How many items sit in each category (a sub-category counts for itself only) and how many have none. */
export function countByCategory(items: MenuProduct[]): { byId: Map<string, number>; none: number } {
  const byId = new Map<string, number>(); let none = 0;
  for (const p of items) { if (p.category_id) byId.set(p.category_id, (byId.get(p.category_id) ?? 0) + 1); else none += 1; }
  return { byId, none };
}

export function countByTax(items: MenuProduct[]): { byId: Map<string, number>; none: number } {
  const byId = new Map<string, number>(); let none = 0;
  for (const p of items) { if (p.tax_rate_id) byId.set(p.tax_rate_id, (byId.get(p.tax_rate_id) ?? 0) + 1); else none += 1; }
  return { byId, none };
}

export function ago(fromMs: number, nowMs: number): string {
  const s = Math.max(0, Math.round((nowMs - fromMs) / 1000));
  if (s < 8) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

/** Same board? (used so a poll that changes nothing does not redraw the page) */
export function sameBoard(a: Map<string, string | null>, b: Map<string, string | null>): boolean {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) if (!b.has(k) || b.get(k) !== v) return false;
  return true;
}
