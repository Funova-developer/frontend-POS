import { test } from "node:test";
import assert from "node:assert/strict";
import { cell, columns, inheritMoney, label, parts } from "./autoView.ts";

test("labels and cells read like words", () => {
  assert.equal(label("net_sales_paise"), "Net sales");
  assert.equal(label("gst_tax_paise"), "GST tax");
  assert.match(cell("total_paise", 123450), /1,234\.50/);
  assert.equal(cell("rate_bp", 500), "5%");
  assert.equal(cell("method", "store_credit"), "Store credit");
  assert.equal(cell("name", "paneer"), "paneer");
  assert.equal(cell("note", null), "-");
});

test("a report splits into tiles, tables and sections, without ids", () => {
  const p = parts({ bills: 3, order_id: "x", totals: { a: 1 }, data: [{ id: "1", name: "Tea", empty: null }], none: [] });
  assert.deepEqual(p.stats.map(([k]) => k), ["bills"]);
  assert.deepEqual(p.groups.map(([k]) => k), ["totals"]);
  assert.deepEqual(p.tables.map(([k]) => k), ["data"]);
  assert.deepEqual(columns(p.tables[0][1]), ["name"]);
});

test("money marked on the parent reaches the numbers inside", () => {
  const p = parts({ net_sales_paise: { now: 604695, change_percent: 5 }, bills: { now: 12 }, compared: { previous_day: null } });
  assert.deepEqual(p.groups.map(([k]) => k), ["net_sales_paise", "bills"]);
  assert.match(cell("now_paise", p.groups[0][1].now_paise), /6,046\.95/);
  assert.equal(p.groups[0][1].change_percent, 5);
  assert.deepEqual(inheritMoney("bills", { now: 12 }), { now: 12 });
});

test("amounts and percentages are named apart, and rows start with their name", () => {
  assert.notEqual(label("food_cost_paise"), label("food_cost_percent"));
  assert.equal(label("closed_by_name"), "Closed by");
  assert.deepEqual(columns([{ net_paise: 1, count: 2, method: "upi" }]), ["method", "net_paise", "count"]);
});
