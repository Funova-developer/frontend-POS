import test from "node:test";
import assert from "node:assert/strict";
import { normalizeOrder, normalizeOrderList } from "./orderModel.ts";

// This is the shape the real backend sends (names differ from what the counter reads).
const backendOrder = {
  id: "o1",
  status: "billed",
  bill_number: "RST/2627/00005",
  covers: 3,
  grand_total_paise: 48300,
  tax_total_paise: 2300,
  discount_total_paise: 0,
  amount_paid_paise: 10000,
  refunded_paise: 0,
  ordered_at: "2026-12-24T10:00:00Z",
  tables: [
    { id: "t1", name: "T5", floor_id: "f1", floor_name: "Ground" },
    { id: "t2", name: "T6", floor_id: "f1", floor_name: "Ground" },
  ],
  payments: [
    { kind: "advance", method: "cash", amount_paise: 10000, change_paise: 0 },
  ],
  items: [{ id: "i1", product_name: "Paneer Tikka", quantity: "2.000", item_note: "less spicy", modifiers: [] }],
};

test("backend order fields become the names the counter reads", () => {
  const o = normalizeOrder(backendOrder);
  assert.equal(o.total_paise, 48300);
  assert.equal(o.bill_no, "RST/2627/00005");
  assert.equal(o.table_name, "T5 + T6");
  assert.equal(o.table_id, "t1");
  assert.equal(o.guests, 3);
  assert.equal(o.paid_paise, 10000);
  assert.equal(o.tax_paise, 2300);
  assert.equal(o.created_at, "2026-12-24T10:00:00Z");
});

test("money still to collect only counts for open or billed orders", () => {
  assert.equal(normalizeOrder(backendOrder).due_paise, 38300);
  assert.equal(normalizeOrder({ ...backendOrder, status: "completed", amount_paid_paise: 48300 }).due_paise, 0);
  assert.equal(normalizeOrder({ ...backendOrder, status: "cancelled", amount_paid_paise: 0 }).due_paise, 0);
  assert.equal(normalizeOrder({ ...backendOrder, amount_paid_paise: 90000 }).due_paise, 0);
});

test("items get a plain name and a numeric quantity", () => {
  const [item] = normalizeOrder(backendOrder).items ?? [];
  assert.equal(item.name, "Paneer Tikka");
  assert.equal(item.quantity, 2);
  assert.equal(item.note, "less spicy");
});

test("a half-empty order does not crash", () => {
  const o = normalizeOrder({ id: "x" });
  assert.equal(o.total_paise, 0);
  assert.equal(o.due_paise, 0);
  assert.deepEqual(o.items, []);
});

test("lists come as an array or as {data, meta}", () => {
  assert.equal(normalizeOrderList([backendOrder]).length, 1);
  assert.equal(normalizeOrderList({ data: [backendOrder, backendOrder] }).length, 2);
});
