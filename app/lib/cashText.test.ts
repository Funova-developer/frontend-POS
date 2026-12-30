import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cashErrorText, cleanCounts, denominationTotalPaise, dayText, rulesLine, signedRupees, todayYmd, varianceVerdict } from "./cashText.ts";
import type { CashSettings } from "./api/cashApi";

const base: CashSettings = {
  drawer_mode: "shared", shift_opening: "manual", float_paise: 0, petty_enabled: false, petty_target_paise: 0, petty_low_paise: 0, blind_count: "off", require_denominations: false,
  variance_tolerance_paise: 5000, variance_action: "none", paid_out_limit_paise: 0, drop_alert_paise: 0, day_close_needs_settled_bills: true, auto_close_enabled: false, auto_close_time: "02:00",
};

describe("cash text", () => {
  it("shows signed rupees", () => {
    assert.equal(signedRupees(50000), "+₹500");
    assert.equal(signedRupees(-12050), "-₹120.50");
    assert.equal(signedRupees(0), "₹0");
  });
  it("adds up counted notes and coins in paise and ignores junk", () => {
    assert.equal(denominationTotalPaise({ "500": 3, "100": 2, "1": 5 }), 3 * 50000 + 2 * 10000 + 5 * 100);
    assert.equal(denominationTotalPaise({ "500": -2, "200": 1.9, "7": 4 }), 20000);
    assert.equal(denominationTotalPaise({}), 0);
  });
  it("keeps only what was counted", () => {
    assert.deepEqual(cleanCounts({ "500": 2, "200": 0, "100": 0.7, "50": 3 }), { "500": 2, "50": 3 });
  });
  it("says whether a difference is inside the allowed limit", () => {
    assert.equal(varianceVerdict(0, 5000).tone, "success");
    assert.equal(varianceVerdict(-3000, 5000).tone, "warning");
    assert.equal(varianceVerdict(-6000, 5000).tone, "danger");
    assert.match(varianceVerdict(2000, 5000).text, /Over by ₹20/);
    assert.match(varianceVerdict(-6000, 5000).text, /Short by ₹60.*₹50/);
  });
  it("describes the rules in one line", () => {
    assert.equal(rulesLine(base), "Cashier types it · drawers are shared");
    assert.equal(rulesLine({ ...base, shift_opening: "fixed_float", drawer_mode: "personal", blind_count: "cashier", variance_action: "approval" }),
      "Fixed float from the safe · one drawer per cashier · blind count · approval above ₹50");
  });
  it("turns server codes into plain advice", () => {
    assert.match(cashErrorText("DAY_CLOSED", "x"), /owner/);
    assert.match(cashErrorText("NOT_ENOUGH_CASH", "x", { available_paise: 25000 }), /only ₹250/);
    assert.equal(cashErrorText("SOMETHING_NEW", "Server said this"), "Server said this");
    assert.equal(cashErrorText(undefined, ""), "Could not do that. Try again.");
  });
  it("writes dates without moving the day", () => {
    assert.match(dayText("2026-12-25"), /25/);
    assert.equal(todayYmd(new Date(2026, 11, 5, 23, 59)), "2026-12-05");
  });
});
