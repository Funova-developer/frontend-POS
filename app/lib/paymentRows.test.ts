import test from "node:test";
import assert from "node:assert/strict";
import { checkRows, equalRows, newRow, toPaise } from "./paymentRows.ts";

test("a clean amount becomes paise, rubbish is refused", () => {
  assert.equal(toPaise("250"), 25000);
  assert.equal(toPaise("250.5"), 25050);
  assert.equal(toPaise("1e3"), null);
  assert.equal(toPaise("-5"), null);
  assert.equal(toPaise(""), null);
});
test("500 UPI + 400 cash + 100 card on a 1000 bill covers it exactly", () => {
  const rows = [newRow("upi", 50000), newRow("cash", 40000), newRow("card", 10000)];
  const c = checkRows(rows, 100000);
  assert.equal(c.covers, true); assert.equal(c.remainingPaise, 0); assert.equal(c.changePaise, 0); assert.equal(c.problem, null);
});
test("part payment shows what is left and does not cover", () => {
  const c = checkRows([newRow("upi", 50000)], 100000);
  assert.equal(c.covers, false); assert.equal(c.remainingPaise, 50000); assert.equal(c.problem, null);
});
test("cash may be more than the bill and the rest is change", () => {
  const c = checkRows([newRow("upi", 50000), newRow("cash", 60000)], 100000);
  assert.equal(c.covers, true); assert.equal(c.changePaise, 10000);
});
test("UPI or card above the bill is refused", () => {
  const c = checkRows([newRow("upi", 110000)], 100000);
  assert.ok(c.problem);
  const d = checkRows([newRow("upi", 90000), newRow("cash", 5000), newRow("card", 10000)], 100000);
  assert.equal(d.problem, null, "cash 50 + card 100 + upi 900 = 1050, 50 of it is cash, so 50 change is fine");
  assert.equal(d.changePaise, 5000);
});
test("equal rows add up to the bill", () => {
  const rows = equalRows(100001, 3);
  assert.equal(rows.reduce((s, r) => s + (toPaise(r.amount) ?? 0), 0), 100001);
});
