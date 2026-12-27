import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { distanceText, isUpiId, laneText, parseCoordinates, paymentLook, qrErrorText, settingsDiff, settingsProblems, splitPastedPair, waitText } from "./qrText.ts";
import { printHtml } from "./qrPrint.ts";
import type { QrSettings } from "./api/qrApi.ts";

const S: QrSettings = {
  enabled: true, mode: "approval", verification: "none", start_session: "guest", allow_pickup: false, pending_timeout_minutes: 10, max_pending_orders: 3,
  max_items_per_order: 30, max_qty_per_item: 10, max_order_paise: 500000, session_hours: 6, last_order_time: null, closed_message: null,
  waiter_call_enabled: true, bill_request_enabled: true, show_prices: true, group_cart: true, suggestions_enabled: true, ask_phone: "off",
  location_check: false, outlet_lat: null, outlet_lng: null, range_meters: 50, far_policy: "request_only",
  coupons_enabled: true, feedback_enabled: true, remember_enabled: true, low_rating_at: 2,
  pay_provider: "none", pay_upi_id: null, pay_payee_name: null, pay_policy: "off", pickup_qr_version: 1, version: 3, updated_at: "2026-12-24T10:00:00Z",
};

describe("qrText", () => {
  it("says where a guest is in plain words", () => {
    assert.equal(laneText("near", 12).label, "At the table");
    assert.equal(laneText("near", 12).detail, "about 10 m away");
    assert.equal(laneText("near", 2).detail, "right here");
    assert.equal(laneText("far", 2400).detail, "about 2.4 km away");
    assert.equal(laneText("unknown", null).detail, null);
    assert.equal(laneText(null, null).label, "Place not known");
  });
  it("rounds distances to something a person can read", () => {
    assert.equal(distanceText(3), "under 5 m");
    assert.equal(distanceText(0), "under 5 m");
    assert.equal(distanceText(12), "10 m");
    assert.equal(distanceText(999), "1000 m");
    assert.equal(distanceText(1500), "1.5 km");
  });
  it("formats waiting time", () => {
    assert.equal(waitText(null), "");
    assert.equal(waitText(20), "just now");
    assert.equal(waitText(185), "3 min");
    assert.equal(waitText(3900), "1 h 5 min");
  });
  it("puts refunds first when describing a payment", () => {
    assert.equal(paymentLook({ status: "paid", needs_refund: true, provider: "razorpay" }).label, "Money to give back");
    assert.equal(paymentLook({ status: "awaiting_confirmation", needs_refund: false, provider: "manual_upi" }).label, "Check your bank app");
    assert.equal(paymentLook({ status: "paid", needs_refund: false, provider: "razorpay" }).tone, "success");
  });
  it("reads coordinates and refuses places that do not exist", () => {
    assert.deepEqual(parseCoordinates("30.0869", " 78.2676,"), { lat: 30.0869, lng: 78.2676 });
    assert.equal(parseCoordinates("91", "10"), null);
    assert.equal(parseCoordinates("10", "181"), null);
    assert.equal(parseCoordinates("", "10"), null);
    assert.equal(parseCoordinates("abc", "10"), null);
  });
  it("splits a pasted Google Maps pair", () => {
    assert.deepEqual(splitPastedPair("30.0869, 78.2676"), ["30.0869", "78.2676"]);
    assert.deepEqual(splitPastedPair("-12.5 77"), ["-12.5", "77"]);
    assert.equal(splitPastedPair("Rishikesh"), null);
  });
  it("checks UPI ids", () => {
    assert.equal(isUpiId("cafe@okbank"), true);
    assert.equal(isUpiId("my.shop-1@ybl"), true);
    assert.equal(isUpiId("nope"), false);
    assert.equal(isUpiId("a@b"), false);
  });
  it("finds what would stop a save, like the server does", () => {
    assert.deepEqual(settingsProblems(S), {});
    assert.ok(settingsProblems({ ...S, location_check: true }).location);
    assert.ok(settingsProblems({ ...S, location_check: true, outlet_lat: 1, outlet_lng: 2, range_meters: 5 }).range);
    assert.deepEqual(settingsProblems({ ...S, location_check: true, outlet_lat: 1, outlet_lng: 2, range_meters: 50 }), {});
    assert.ok(settingsProblems({ ...S, pay_provider: "manual_upi", pay_policy: "optional" }).upi);
    assert.deepEqual(settingsProblems({ ...S, pay_provider: "manual_upi", pay_policy: "optional", pay_upi_id: "cafe@okbank" }), {});
    assert.ok(settingsProblems({ ...S, pay_policy: "optional" }).policy);
    assert.ok(settingsProblems({ ...S, last_order_time: "25:00" }).last);
  });
  it("sends only what changed", () => {
    assert.deepEqual(settingsDiff(S, S), {});
    assert.deepEqual(settingsDiff(S, { ...S, mode: "auto", version: 9 }), { mode: "auto" });
    assert.deepEqual(settingsDiff(S, { ...S, closed_message: "Closed" }), { closed_message: "Closed" });
  });
  it("turns known error codes into plain advice", () => {
    assert.match(qrErrorText("SETTINGS_VERSION_CONFLICT", "x"), /Someone else/);
    assert.match(qrErrorText("QR_DISCONTINUED_FINAL", "x"), /retired/);
    assert.equal(qrErrorText("SOMETHING_ELSE", "keep me"), "keep me");
  });
});

describe("qrPrint", () => {
  it("makes one card per table and never lets a table name break the page", () => {
    const html = printHtml([{ title: "T1 <b>&", subtitle: "Ground", url: "https://guest.example.com/q/abc" }, { title: "T2", url: "https://guest.example.com/q/def" }], "Cafe");
    assert.equal((html.match(/<section>/g) ?? []).length, 2);
    assert.ok(html.includes("T1 &lt;b&gt;&amp;"));
    assert.ok(!html.includes("<b>&"));
    assert.ok(html.includes("<svg"));
  });
});
