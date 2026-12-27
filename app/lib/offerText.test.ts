import test from "node:test";
import assert from "node:assert/strict";
import { appliesAt, datePresets, endsSoon, lockedReason, makeCode, maxSpend, offerBig, offerCap, offerHeadline, pointsFor, ruleChips, saving, scopeLabel, shareText, stateOf, usagePercent } from "./offerText.ts";
import type { Coupon } from "./api/crmApi.ts";

const base: Coupon = {
  id: "1", code: "WELCOME10", name: "Welcome", description: null, kind: "percent", value: 1000, max_discount_paise: 20000, min_bill_paise: 50000,
  starts_at: null, ends_at: null, max_uses: null, max_uses_per_customer: null, customer_id: null, customer_name: null,
  active: true, used_count: 0, discount_given_paise: 0, created_at: "2026-01-01T00:00:00Z", outlet_ids: null, can_edit: true,
};
const NOW = new Date("2026-12-27T10:00:00+05:30").getTime();

test("headline and cap", () => {
  assert.equal(offerBig(base), "10%");
  assert.equal(offerHeadline({ kind: "amount", value: 10000 }), "₹100 off");
  assert.equal(offerCap(base), "up to ₹200");
  assert.equal(offerCap({ kind: "amount", max_discount_paise: null }), "");
});

test("saving follows the server sum", () => {
  assert.equal(saving(base, 100000), 10000);          // 10% of 1000
  assert.equal(saving(base, 400000), 20000);          // capped at 200
  assert.equal(saving(base, 40000), null);            // under the minimum
  assert.equal(saving({ ...base, kind: "amount", value: 30000, max_discount_paise: null, min_bill_paise: 0 }, 20000), 20000); // never more than the bill
});

test("rule chips", () => {
  const chips = ruleChips({ ...base, ends_at: "2026-12-31T18:00:00Z", max_uses_per_customer: 1, customer_name: "Rohit" }).map((c) => c.text);
  assert.deepEqual(chips.length, 4);
  assert.ok(chips[0].includes("Rohit"));
  assert.ok(chips.includes("Once per guest"));
  assert.ok(chips.some((t) => t.includes("500")));
});

test("state, usage and ending soon", () => {
  assert.equal(stateOf(base, NOW), "live");
  assert.equal(stateOf({ ...base, active: false }, NOW), "off");
  assert.equal(stateOf({ ...base, starts_at: "2027-01-01T00:00:00Z" }, NOW), "later");
  assert.equal(stateOf({ ...base, ends_at: "2026-12-01T00:00:00Z" }, NOW), "ended");
  assert.equal(stateOf({ ...base, max_uses: 5, used_count: 5 }, NOW), "used_up");
  assert.equal(usagePercent({ max_uses: 4, used_count: 1 }), 25);
  assert.equal(usagePercent({ max_uses: null, used_count: 9 }), null);
  assert.equal(endsSoon({ ...base, ends_at: "2026-12-30T00:00:00Z" }, 7, NOW), true);
  assert.equal(endsSoon({ ...base, ends_at: "2027-03-01T00:00:00Z" }, 7, NOW), false);
});

test("makeCode", () => {
  assert.equal(makeCode("Diwali 10% off"), "DIWALI10");
  assert.match(makeCode("a", () => 0.5), /^A\d{4}$/);
  assert.ok(/^[A-Z0-9_-]{3,30}$/.test(makeCode("Festive special weekend bonanza")));
});

test("date presets are in order and end after they start", () => {
  const now = new Date(2026, 11, 28, 10, 0, 0); // a Monday
  const p = datePresets(now);
  assert.deepEqual(p.map((x) => x.id), ["today", "weekend", "7", "30", "none"]);
  for (const x of p) if (x.starts && x.ends) assert.ok(x.ends > x.starts, x.id);
  assert.equal(p[1].starts?.getDay(), 6);
  assert.equal(p[1].ends?.getDay(), 0);
  assert.equal(p[4].ends, null);
});

test("share text", () => {
  assert.equal(shareText(base, "Hotel Ganga"), "Hotel Ganga: Show code WELCOME10 at the counter and get 10% off (up to ₹200) on bills of ₹500+.");
});

test("points sums match the server", () => {
  assert.equal(pointsFor(100000, 5), 50);
  assert.equal(pointsFor(100000, 5, 12500), 62);
  assert.equal(pointsFor(0, 5), 0);
  assert.equal(maxSpend(100000, 50, 100, 800), 500);
  assert.equal(maxSpend(100000, 50, 100, 200), 200);
  assert.equal(maxSpend(100000, 50, 0, 200), 0);
});

test("tier tone", async () => {
  const { tierTone } = await import("./offerText.ts");
  assert.equal(tierTone("Gold Club"), "gold");
  assert.equal(tierTone("DIAMOND"), "platinum");
  assert.equal(tierTone("Regular"), "plain");
});

test("where a coupon works", () => {
  const names = { a: "Main", b: "Garden", c: "Lake" };
  assert.equal(scopeLabel(null, names), "All outlets");
  assert.equal(scopeLabel(["a"], names), "Main");
  assert.equal(scopeLabel(["a", "b"], names), "Main and Garden");
  assert.equal(scopeLabel(["a", "b", "c"], names), "3 outlets");
  assert.equal(scopeLabel(["zzz"], names), "An outlet");
  assert.equal(appliesAt({ outlet_ids: null }, "a"), true);
  assert.equal(appliesAt({ outlet_ids: ["b"] }, "a"), false);
  assert.equal(appliesAt({ outlet_ids: ["a", "b"] }, "b"), true);
});

test("why a coupon is read-only", () => {
  assert.equal(lockedReason({ outlet_ids: null, can_edit: true }), "");
  assert.match(lockedReason({ outlet_ids: null, can_edit: false }), /owner/);
  assert.match(lockedReason({ outlet_ids: ["a", "b"], can_edit: false }), /do not manage/);
});
