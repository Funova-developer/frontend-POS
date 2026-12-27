import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { heroTone, addTag, barHeights, birthdaySoon, cleanTag, couponWhat, initialsOf, isQuiet, lastVisitText, mixPercents, monthName, shortRupees, toneOf } from "./customerText.ts";

const NOW = Date.parse("2026-12-27T10:00:00Z");
const ago = (d: number) => new Date(NOW - d * 86_400_000).toISOString();

describe("customerText", () => {
  it("makes initials", () => {
    assert.equal(initialsOf("Rohit Bisht"), "RB");
    assert.equal(initialsOf("Himalaya Trekkers Pvt Ltd"), "HT");
    assert.equal(initialsOf("9100000003"), "03");
    assert.equal(initialsOf("  "), "?");
  });
  it("gives one person one colour", () => { assert.equal(toneOf("abc"), toneOf("abc")); assert.ok(toneOf("zzz") >= 0 && toneOf("zzz") < 5); });
  it("cleans labels and refuses more than ten", () => {
    assert.equal(cleanTag("  #VIP  Guest "), "vip guest");
    assert.deepEqual(addTag(["vip"], "VIP"), ["vip"]);
    assert.deepEqual(addTag(["vip"], "family"), ["vip", "family"]);
    assert.equal(addTag(Array.from({ length: 10 }, (_, i) => `t${i}`), "more").length, 10);
  });
  it("says when somebody last came", () => {
    assert.equal(lastVisitText(null, NOW), "Never");
    assert.equal(lastVisitText(ago(0), NOW), "Today");
    assert.equal(lastVisitText(ago(1), NOW), "Yesterday");
    assert.equal(lastVisitText(ago(6), NOW), "6 days ago");
    assert.equal(lastVisitText(ago(21), NOW), "3 weeks ago");
    assert.equal(lastVisitText(ago(75), NOW), "2 months ago");
    assert.equal(isQuiet(ago(45), NOW), true); assert.equal(isQuiet(ago(5), NOW), false); assert.equal(isQuiet(null, NOW), true);
  });
  it("writes short rupees", () => {
    assert.equal(shortRupees(45000), "₹450"); assert.equal(shortRupees(120000), "₹1.2k"); assert.equal(shortRupees(1500000), "₹15k"); assert.equal(shortRupees(25000000), "₹2.5L");
  });
  it("names months and sizes bars", () => {
    assert.equal(monthName("2026-11"), "Nov");
    assert.deepEqual(barHeights([0, 50, 100]), [0, 0.5, 1]);
    assert.equal(barHeights([1, 1000])[0], 0.04);
    assert.deepEqual(barHeights([0, 0]), [0, 0]);
  });
  it("makes the order mix add up to 100", () => {
    const m = mixPercents([{ order_type: "dine_in", orders: 1 }, { order_type: "takeaway", orders: 1 }, { order_type: "delivery", orders: 1 }]);
    assert.equal(m.reduce((n, x) => n + x.percent, 0), 100);
    assert.equal(m[0]!.label, "Dine-in");
    assert.deepEqual(mixPercents([]), []);
  });
  it("finds a birthday in the next week, any year", () => {
    const now = new Date(2026, 11, 27);
    assert.equal(birthdaySoon("1990-12-29", 7, now), true);
    assert.equal(birthdaySoon("1990-01-05", 7, now), false);
    assert.equal(birthdaySoon("1990-01-02", 7, now), true);   // across the new year
    assert.equal(birthdaySoon(null, 7, now), false);
  });
  it("describes a coupon", () => {
    assert.equal(couponWhat({ kind: "percent", value: 1000, max_discount_paise: 20000 }), "10% off, up to ₹200");
    assert.equal(couponWhat({ kind: "amount", value: 10000, max_discount_paise: null }), "₹100 off");
  });
  it("picks the header look: VIP first, then tier", () => {
    assert.equal(heroTone(["vip"], "Silver"), "vip");
    assert.equal(heroTone([], "Gold member"), "gold");
    assert.equal(heroTone(["family"], "SILVER"), "silver");
    assert.equal(heroTone([], "Platinum"), "platinum");
    assert.equal(heroTone([], null), "plain");
  });
});
