import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { addLine, billFor, cashCheck, DEFAULT_BILL_SETTINGS, DEFAULT_SHORTCUTS, findByTerm, keyName, parseQuick, readShortcuts, rebind, splitCheck, type CartLine } from "./counterModel.ts";

const line = (o: Partial<CartLine> = {}): CartLine => ({ key: "k" + Math.random(), itemId: "a", name: "Tea", diet: "veg", variantId: null, variantName: null, unitPaise: 10_000, taxBp: 500, taxInclusive: false, modifiers: [], qty: 1, note: "", ...o });

describe("cart", () => {
  it("the same dish is one line with more quantity; a different size or a note is a new line", () => {
    let c = addLine([], line()); c = addLine(c, line());
    assert.equal(c.length, 1); assert.equal(c[0].qty, 2);
    c = addLine(c, line({ variantId: "half" })); assert.equal(c.length, 2);
    c = addLine(c, line({ note: "no sugar" })); assert.equal(c.length, 3);
  });
  it("a line already in the kitchen is never merged into", () => {
    const c = addLine([line({ locked: true, serverId: "s1" })], line());
    assert.equal(c.length, 2);
  });
  it("the bill matches the server maths: GST on top, discount, free bill and an over-big discount", () => {
    const b = billFor([line({ unitPaise: 28_000, qty: 2 })], { ...DEFAULT_BILL_SETTINGS, rounding_mode: "nearest_rupee" }, { kind: "none" }, true);
    assert.equal(b?.grand_total_paise, 58_800);
    const d = billFor([line({ unitPaise: 10_000, qty: 1, taxBp: 0 })], DEFAULT_BILL_SETTINGS, { kind: "percent", percent: 10 }, true);
    assert.equal(d?.grand_total_paise, 9_000);
    assert.equal(billFor([], DEFAULT_BILL_SETTINGS, { kind: "none" }, true), null);
    assert.equal(billFor([line({ unitPaise: 100, taxBp: 0 })], DEFAULT_BILL_SETTINGS, { kind: "amount", amount_paise: 500 }, true), null);
    assert.equal(billFor([line()], DEFAULT_BILL_SETTINGS, { kind: "free" }, true)?.grand_total_paise, 0);
  });
  it("service charge only when the outlet has it on and the cashier has not switched it off", () => {
    const s = { ...DEFAULT_BILL_SETTINGS, service_charge_enabled: true, service_charge_bp: 1000 };
    assert.equal(billFor([line({ taxBp: 0 })], s, { kind: "none" }, true)?.service_charge_paise, 1_000);
    assert.equal(billFor([line({ taxBp: 0 })], s, { kind: "none" }, false)?.service_charge_paise, 0);
  });
});

describe("cash and split", () => {
  it("a customer gives 700 for a bill of 675: give back 25; less than the bill is short; empty is exact", () => {
    assert.deepEqual(cashCheck(67_500, 70_000), { given: 70_000, change: 2_500, short: 0 });
    assert.deepEqual(cashCheck(67_500, 60_000), { given: 60_000, change: 0, short: 7_500 });
    assert.deepEqual(cashCheck(67_500, null), { given: 67_500, change: 0, short: 0 });
  });
  it("a split is settled only when nothing is left", () => {
    assert.equal(splitCheck(10_000, [{ method: "cash", amount_paise: 4_000 }]).ok, false);
    assert.equal(splitCheck(10_000, [{ method: "cash", amount_paise: 4_000 }]).left, 6_000);
    assert.equal(splitCheck(10_000, [{ method: "cash", amount_paise: 4_000 }, { method: "upi", amount_paise: 6_000 }]).ok, true);
  });
  it("cash may be more than the rest (change); UPI and card may not", () => {
    const c = splitCheck(10_000, [{ method: "upi", amount_paise: 6_000 }, { method: "cash", amount_paise: 5_000 }]);
    assert.equal(c.ok, true); assert.equal(c.change, 1_000);
    assert.equal(splitCheck(10_000, [{ method: "upi", amount_paise: 12_000 }]).ok, false);
    assert.equal(splitCheck(10_000, []).ok, false);
  });
});

describe("quick typing", () => {
  it("reads a quantity in front of the word", () => {
    assert.deepEqual(parseQuick("2 pt"), { qty: 2, term: "pt" });
    assert.deepEqual(parseQuick("3x tea"), { qty: 3, term: "tea" });
    assert.deepEqual(parseQuick("paneer tikka"), { qty: 1, term: "paneer tikka" });
    assert.deepEqual(parseQuick("12"), { qty: 1, term: "12" });
  });
  it("finds an item by its quick code first, then by name", () => {
    const items = [{ id: "1", name: "Paneer Tikka", short_code: "PT" }, { id: "2", name: "Pizza Tikka", short_code: null }, { id: "3", name: "Dal Makhani", short_code: "DM" }];
    assert.equal(findByTerm(items, "pt")?.id, "1");
    assert.equal(findByTerm(items, "piz")?.id, "2");
    assert.equal(findByTerm(items, "makh")?.id, "3");
    assert.equal(findByTerm(items, "zzz"), null);
    assert.equal(findByTerm(items, " "), null);
  });
});

describe("shortcuts", () => {
  const ev = (key: string, mods: { ctrl?: boolean; alt?: boolean; shift?: boolean } = {}) => ({ key, ctrlKey: !!mods.ctrl, altKey: !!mods.alt, shiftKey: !!mods.shift });
  it("names key presses the same way every time; plain typing is not a shortcut", () => {
    assert.equal(keyName(ev("F8")), "F8");
    assert.equal(keyName(ev("1", { alt: true })), "Alt+1");
    assert.equal(keyName(ev("p", { ctrl: true })), "Ctrl+P");
    assert.equal(keyName(ev("a")), null);
    assert.equal(keyName(ev("Control", { ctrl: true })), null);
    assert.equal(keyName(ev("F8", { shift: true })), "Shift+F8");
  });
  it("a key can do one thing: taking it for another action empties the first", () => {
    const m = rebind(DEFAULT_SHORTCUTS, "kot", "F8");
    assert.equal(m.kot, "F8"); assert.equal(m.pay, ""); assert.equal(m.hold, "F5");
  });
  it("saved shortcuts with missing or odd values fall back to the default", () => {
    const s = readShortcuts({ pay: "F9", hold: 5, bogus: "x" });
    assert.equal(s.pay, "F9"); assert.equal(s.hold, DEFAULT_SHORTCUTS.hold);
    assert.deepEqual(readShortcuts(null), DEFAULT_SHORTCUTS);
  });
});
