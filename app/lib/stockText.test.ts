import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { foodCostPercent, fmtNum, fmtQty, ledgerText, lineCostPaise, parseQty, shortText, signed, toUnit, unitsFor } from "./stockText.ts";

describe("stock text", () => {
  it("shows numbers the way people read them", () => {
    assert.equal(fmtNum(2.5), "2.5"); assert.equal(fmtNum(2), "2"); assert.equal(fmtNum(0.1 + 0.2), "0.3"); assert.equal(fmtNum(null), "—");
    assert.equal(fmtQty(0.44, "kg"), "0.44 kg"); assert.equal(signed(-0.44, "kg"), "−0.44 kg"); assert.equal(signed(5, "pcs"), "+5 pcs");
  });
  it("accepts only sensible typed quantities", () => {
    assert.equal(parseQty("250"), 250); assert.equal(parseQty("0.25"), 0.25); assert.equal(parseQty("1,250"), 1250);
    for (const bad of ["", "abc", "-1", "0", "1.23456", "1e3", " "]) assert.equal(parseQty(bad), null, bad);
    assert.equal(parseQty("0", { allowZero: true }), 0);
  });
  it("converts only inside the same kind of unit", () => {
    assert.equal(toUnit(200, "g", "kg"), 0.2); assert.equal(toUnit(1.5, "l", "ml"), 1500); assert.ok(Number.isNaN(toUnit(1, "kg", "l")));
    assert.deepEqual(unitsFor("g"), ["g", "kg"]); assert.deepEqual(unitsFor("pcs"), ["pcs"]);
  });
  it("works out the cost of a recipe line with trimming loss, from the price per kg", () => {
    assert.equal(lineCostPaise(200, "g", 10, 40_000, "kg"), 8_800);          // 0.2 kg + 10 % at Rs 400 per kg
    assert.equal(lineCostPaise(50, "ml", 0, 20_000, "l"), 1_000);
    assert.equal(lineCostPaise(1, "kg", 0, 40_000, "l"), 0);                 // wrong kind of unit: nothing, the server will refuse it
    assert.equal(foodCostPercent(8_800, 30_000), 29.3); assert.equal(foodCostPercent(0, 30_000), null);
  });
  it("tells the history in plain words", () => {
    assert.match(ledgerText({ kind: "waste", reason: "cancelled_after_cooking", waste_quantity: 0.22, unit: "kg", ref_label: "Order #12" }), /Order #12 was cancelled after cooking/);
    assert.equal(ledgerText({ kind: "sale", reason: null, waste_quantity: 0, unit: "kg", ref_label: "Order #3" }), "Used in an order · Order #3");
    assert.match(shortText([{ name: "Paneer", needed: 440, available: 100, unit: "g" }]), /Paneer \(needs 440, has 100 g\)/);
  });
});
