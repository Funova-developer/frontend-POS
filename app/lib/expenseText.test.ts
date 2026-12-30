import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ACTION_TEXT, changeLines, expenseErrorText, fitWithin, gstSplit, looksLikeGstin, problemsOf, rangeFor, sizeText, splitTotal, taxLines, type FormState } from "./expenseText.ts";

const form = (o: Partial<FormState> = {}): FormState => ({
  category_id: "c1", amountPaise: 118000, description: "Gas cylinders", paid_to: "", paid_from: "main", shift_id: "", reference: "", bill_type: "none", bill_number: "", bill_date: "", vendor_gstin: "",
  rateMode: "rate", rateBp: null, interstate: false, taxable: null, cgst: null, sgst: null, igst: null, today: "2026-12-25", ...o,
});

describe("gstSplit", () => {
  it("takes the tax out of the amount and splits it between CGST and SGST", () => {
    assert.deepEqual(gstSplit(118000, 1800, false), { taxable_paise: 100000, cgst_paise: 9000, sgst_paise: 9000, igst_paise: 0 });
  });
  it("puts all of it in IGST when the seller is in another state", () => {
    assert.deepEqual(gstSplit(118000, 1800, true), { taxable_paise: 100000, cgst_paise: 0, sgst_paise: 0, igst_paise: 18000 });
  });
  it("never loses a paisa", () => {
    for (const amount of [1, 99, 118001, 250050, 999999]) for (const rate of [0, 500, 1200, 1800, 2800]) for (const inter of [false, true])
      assert.equal(splitTotal(gstSplit(amount, rate, inter)), amount);
  });
  it("gives the odd paisa to SGST", () => assert.deepEqual(gstSplit(118100, 1800, false), { taxable_paise: 100085, cgst_paise: 9007, sgst_paise: 9008, igst_paise: 0 }));
});

describe("GSTIN look", () => {
  it("accepts the right shape in any case and refuses a short or odd one", () => {
    assert.equal(looksLikeGstin("29ABCDE1234F1Z5"), true);
    assert.equal(looksLikeGstin(" 29abcde1234f1z5 "), true);
    assert.equal(looksLikeGstin("29ABCDE1234F1Z"), false);
    assert.equal(looksLikeGstin("ABCDE1234F"), false);
  });
});

describe("periods", () => {
  it("knows today, yesterday and the last 7 days, across a month end", () => {
    assert.deepEqual(rangeFor("today", "2026-03-02"), { from: "2026-03-02", to: "2026-03-02" });
    assert.deepEqual(rangeFor("yesterday", "2026-03-01"), { from: "2026-02-28", to: "2026-02-28" });
    assert.deepEqual(rangeFor("week", "2026-03-03"), { from: "2026-02-25", to: "2026-03-03" });
  });
  it("knows this month and last month, also in January", () => {
    assert.deepEqual(rangeFor("quarter", "2026-11-25"), { from: "2026-10-01", to: "2026-11-25" });
    assert.deepEqual(rangeFor("year", "2026-12-25"), { from: "2026-01-01", to: "2026-12-25" });
    assert.deepEqual(rangeFor("month", "2026-12-25"), { from: "2026-12-01", to: "2026-12-25" });
    assert.deepEqual(rangeFor("last_month", "2026-12-25"), { from: "2026-11-01", to: "2026-11-30" });
    assert.deepEqual(rangeFor("last_month", "2026-01-10"), { from: "2025-12-01", to: "2025-12-31" });
    assert.deepEqual(rangeFor("last_month", "2024-03-05"), { from: "2024-02-01", to: "2024-02-29" });
  });
  it("has no limit for all time and for picked dates", () => {
    assert.deepEqual(rangeFor("all", "2026-12-25"), { from: "", to: "" });
    assert.deepEqual(rangeFor("custom", "2026-12-25"), { from: "", to: "" });
  });
});

describe("history lines", () => {
  it("shows money in rupees and words for modes", () => {
    assert.deepEqual(changeLines({ amount_paise: [40000, 45000], paid_from: ["main", "upi"], bill_type: ["none", "gst"], gst_rate_bp: [null, 1800] }),
      ["Amount: ₹400 → ₹450", "Paid from: Cash from the safe → UPI", "Bill: No bill → GST bill", "GST rate: empty → 18%"]);
  });
  it("only says that the category changed", () => assert.deepEqual(changeLines({ category_id: ["a", "b"] }), ["Category was changed"]));
  it("names every action", () => assert.equal(ACTION_TEXT.voided, "Cancelled"));
});

describe("errors", () => {
  it("has plain words for the expense codes and falls back to the cash words", () => {
    assert.match(expenseErrorText("EXPENSE_PAST_DAY", "x"), /Only the owner/);
    assert.match(expenseErrorText("DAY_CLOSED", "x"), /UPI/);
    assert.match(expenseErrorText("NOT_ENOUGH_CASH", "x"), /not enough cash/);
    assert.equal(expenseErrorText("UNKNOWN", "Server words"), "Server words");
  });
});

describe("tax lines and sizes", () => {
  it("shows CGST and SGST, or IGST, only for a GST bill", () => {
    assert.deepEqual(taxLines({ bill_type: "gst", taxable_paise: 100000, cgst_paise: 9000, sgst_paise: 9000, igst_paise: 0, gst_rate_bp: 1800 }), [["Value before tax", "₹1,000"], ["CGST", "₹90"], ["SGST", "₹90"], ["GST rate", "18%"]]);
    assert.deepEqual(taxLines({ bill_type: "gst", taxable_paise: 100000, cgst_paise: 0, sgst_paise: 0, igst_paise: 18000, gst_rate_bp: null }), [["Value before tax", "₹1,000"], ["IGST", "₹180"]]);
    assert.equal(taxLines({ bill_type: "none", taxable_paise: null, cgst_paise: null, sgst_paise: null, igst_paise: null, gst_rate_bp: null }), null);
  });
  it("writes sizes the way a person reads them", () => {
    assert.equal(sizeText(900), "900 B"); assert.equal(sizeText(482113), "471 KB"); assert.equal(sizeText(3 * 1024 * 1024), "3.0 MB");
  });
  it("scales a big camera picture down and leaves a small one alone", () => {
    assert.deepEqual(fitWithin(4000, 3000, 1600), { w: 1600, h: 1200 });
    assert.deepEqual(fitWithin(3000, 4000, 1600), { w: 1200, h: 1600 });
    assert.deepEqual(fitWithin(800, 600, 1600), { w: 800, h: 600 });
  });
});

describe("the form", () => {
  it("accepts a plain no-bill expense", () => assert.deepEqual(problemsOf(form()), {}));
  it("asks for what is missing, in words", () => {
    const p = problemsOf(form({ category_id: "", amountPaise: null, description: "ab" }));
    assert.ok(p.category_id && p.amount && p.description);
  });
  it("needs a counter for a drawer payment", () => assert.ok(problemsOf(form({ paid_from: "drawer" })).shift_id));
  it("lets a GST bill be saved with only the amount: seller, number, date and rate are optional", () => {
    assert.deepEqual(problemsOf(form({ bill_type: "gst" })), {});
    assert.deepEqual(problemsOf(form({ bill_type: "gst", paid_to: "Metro", bill_number: "77", bill_date: "2026-12-20", rateBp: 1800 })), {});
  });
  it("refuses a future bill date and a mistyped GSTIN", () => {
    const p = problemsOf(form({ bill_type: "gst", paid_to: "Metro", bill_number: "77", bill_date: "2026-12-30", rateBp: 1800, vendor_gstin: "29ABC" }));
    assert.ok(p.bill_date && p.vendor_gstin);
  });
  it("checks that a typed tax split adds up to the bill", () => {
    const base = { bill_type: "gst" as const, paid_to: "Metro", bill_number: "77", bill_date: "2026-12-20", rateMode: "own" as const };
    assert.deepEqual(problemsOf(form({ ...base, taxable: 100000, cgst: 9000, sgst: 9000 })), {});
    assert.match(problemsOf(form({ ...base, taxable: 100000, cgst: 9000, sgst: 8000 })).split ?? "", /add up to/);
    assert.match(problemsOf(form({ ...base, taxable: 100000, cgst: 9000, sgst: 0, igst: 9000 })).split ?? "", /Not both/);
  });
  it("does not ask for GST details on a bill without GST", () => assert.deepEqual(problemsOf(form({ bill_type: "non_gst" })), {}));
});
