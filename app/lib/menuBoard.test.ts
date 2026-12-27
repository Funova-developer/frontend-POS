import assert from "node:assert/strict";
import { test } from "node:test";
import type { Category, MenuProduct } from "./api/menuApi.ts";
import { ago, countByCategory, matchesText, moveCategory, sameBoard, siblings, sortItems } from "./menuBoard.ts";

const item = (o: Partial<MenuProduct>): MenuProduct => ({ id: "i", name: "Item", price_paise: 100, sort_order: 0, category_id: null, tax_rate_id: null, sku: "S", short_code: null, name_local: null, category_name: null, ...o }) as MenuProduct;
const cat = (id: string, sort_order: number, parent_id: string | null = null): Category => ({ id, name: id, sort_order, parent_id, is_active: true }) as Category;

test("sorting by price and name", () => {
  const l = [item({ id: "a", name: "Zed", price_paise: 50 }), item({ id: "b", name: "Amy", price_paise: 90 })];
  assert.deepEqual(sortItems(l, "name").map((x) => x.id), ["b", "a"]);
  assert.deepEqual(sortItems(l, "price_up").map((x) => x.id), ["a", "b"]);
  assert.deepEqual(sortItems(l, "price_down").map((x) => x.id), ["b", "a"]);
});
test("text match covers name, code and category", () => {
  assert.ok(matchesText(item({ short_code: "PT1" }), "pt1"));
  assert.ok(matchesText(item({ category_name: "Starters" }), "start"));
  assert.ok(!matchesText(item({}), "xyz"));
  assert.ok(matchesText(item({}), "  "));
});
test("moving a category renumbers its siblings and returns only what changed", () => {
  const all = [cat("a", 0), cat("b", 0), cat("c", 0), cat("sub", 0, "a")];
  assert.deepEqual(siblings(all, null).map((c) => c.id), ["a", "b", "c"]);
  // b is already 0, so only a and c need a new number: b 0, a 1, c 2
  assert.deepEqual(moveCategory(all, "b", -1), [{ id: "a", sort_order: 1 }, { id: "c", sort_order: 2 }]);
  assert.deepEqual(moveCategory(all, "a", -1), []);
  assert.deepEqual(moveCategory(all, "c", 1), []);
  assert.deepEqual(moveCategory(all, "sub", 1), []);
});
test("counts by category", () => {
  const r = countByCategory([item({ category_id: "x" }), item({ category_id: "x" }), item({})]);
  assert.equal(r.byId.get("x"), 2); assert.equal(r.none, 1);
});
test("ago and sameBoard", () => {
  assert.equal(ago(0, 3000), "just now"); assert.equal(ago(0, 30000), "30s ago"); assert.equal(ago(0, 120000), "2 min ago");
  assert.ok(sameBoard(new Map([["a", "x"]]), new Map([["a", "x"]])));
  assert.ok(!sameBoard(new Map([["a", "x"]]), new Map([["a", "y"]])));
  assert.ok(!sameBoard(new Map(), new Map([["a", null]])));
});
