import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { couponLook, multiplierText, signed } from "./crmText.ts";

const base = { active: true, starts_at: null, ends_at: null, max_uses: null, used_count: 0 };
const NOW = Date.parse("2026-12-24T10:00:00Z");

describe("crmText", () => {
  it("writes points with a sign", () => { assert.equal(signed(120), "+120"); assert.equal(signed(-50), "-50"); });
  it("writes the tier speed-up", () => { assert.equal(multiplierText(10000), "1x"); assert.equal(multiplierText(12500), "1.25x"); assert.equal(multiplierText(15000), "1.5x"); });
  it("reads where a coupon stands", () => {
    assert.equal(couponLook(base, NOW).label, "Live");
    assert.equal(couponLook({ ...base, active: false }, NOW).label, "Switched off");
    assert.equal(couponLook({ ...base, ends_at: "2026-12-01T00:00:00Z" }, NOW).label, "Ended");
    assert.equal(couponLook({ ...base, starts_at: "2027-01-01T00:00:00Z" }, NOW).label, "Starts later");
    assert.equal(couponLook({ ...base, max_uses: 5, used_count: 5 }, NOW).label, "Used up");
  });
});
