import test from "node:test";
import assert from "node:assert/strict";
import { formatBp, formatRupees, paiseToInput, percentToBp, rupeesToPaise } from "./money.ts";

test("rupees to paise is exact", () => {
  assert.equal(rupeesToPaise("280.5"), 28050);
  assert.equal(rupeesToPaise("0.1"), 10);
  assert.equal(rupeesToPaise("19.99"), 1999);
  assert.equal(rupeesToPaise("1,250"), 125000);
  assert.equal(rupeesToPaise("0"), 0);
});
test("rupees to paise refuses bad text", () => {
  for (const bad of ["", "abc", "-5", "1.234", "1.2.3", " ", "₹5"]) assert.equal(rupeesToPaise(bad), null, bad);
});
test("paise to input box and to reading", () => {
  assert.equal(paiseToInput(28050), "280.50");
  assert.equal(paiseToInput(5), "0.05");
  assert.equal(paiseToInput(null), "");
  assert.equal(formatRupees(28000), "₹280");
  assert.equal(formatRupees(28050), "₹280.50");
  assert.equal(formatRupees(12345600), "₹1,23,456");
  assert.equal(formatRupees(undefined), "—");
});
test("tax percent and basis points", () => {
  assert.equal(percentToBp("5"), 500);
  assert.equal(percentToBp("2.5"), 250);
  assert.equal(percentToBp("18.55"), 1855);
  assert.equal(percentToBp("x"), null);
  assert.equal(formatBp(500), "5%");
  assert.equal(formatBp(1850), "18.5%");
  assert.equal(formatBp(250), "2.5%");
});
