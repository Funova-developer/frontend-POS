import "./tableText.test.ts"; // the Tables page rules are tested with the sync text (one entry in the test:web script)
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canResolve, clockText, commandTypes, deviceState, durationText, flagText, hubAddress, hubState, lastDays, RESOLVE_TEXT, syncDiff, syncErrorText, syncProblems, typeLabel, warningText } from "./syncText.ts";
import type { Hub, SyncDevice, SyncSettings } from "./api/syncApi.ts";

const S: SyncSettings = {
  outlet_id: "o", enabled: true, max_offline_hours: 24, max_late_sync_days: 7, max_clock_skew_seconds: 300, honor_offline_prices: true, allow_negative_stock: false,
  allow_offline_refund: false, allow_offline_reopen: false, allow_offline_cancel_bill: false, backup_warn_days: 3, device_offline_after_seconds: 120, version: 4, updated_at: "2026-12-24T10:00:00Z",
};
const D = (o: Partial<SyncDevice>): SyncDevice => ({ device_id: "d", name: "Counter", kind: null, platform: null, app_version: null, series_no: 1, status: "active", block_reason: null, blocked_at: null, online: true, last_seen_at: null, last_push_at: null, last_pull_at: null, offline_since: null, pending_count: 0, oldest_pending_at: null, clock_offset_ms: 0, clock_off: false, last_backup_at: null, backup_overdue: false, pass_expires_at: null, pass_hours_left: null, hub_id: null, via_hub_at: null, storage_free_mb: null, last_seq: 0, ...o });
const H = (o: Partial<Hub>): Hub => ({ id: "h", outlet_id: "o", name: "Hub", priority: 100, status: "active", online: true, platform: null, app_version: null, lan_addresses: [], devices_seen: [], enrolled_at: null, last_seen_at: null, last_relay_at: null, cloud_offline_since: null, snapshot_at: null, clock_offset_ms: 0, pending_count: 0, oldest_pending_at: null, storage_free_mb: null, enrollment_pending: false, enrollment_expires_at: null, blocked_at: null, block_reason: null, retired_at: null, version: 1, created_at: "", updated_at: "", ...o });

describe("sync text", () => {
  it("labels every command type in words", () => {
    assert.ok(commandTypes.length >= 25);
    for (const t of commandTypes) assert.ok(!typeLabel(t).includes("."), t);
    assert.equal(typeLabel("order.future_thing"), "order future thing");
  });
  it("writes durations", () => {
    assert.equal(durationText(10), "under 1 min"); assert.equal(durationText(600), "10 min"); assert.equal(durationText(7500), "2 h 5 min"); assert.equal(durationText(3 * 86400), "3 days"); assert.equal(durationText(null), "-"); assert.equal(durationText(-5), "-");
  });
  it("says how far a clock is off", () => {
    assert.equal(clockText(1000), "correct"); assert.equal(clockText(600000), "10 min ahead"); assert.equal(clockText(-600000), "10 min behind");
  });
  it("shows terminal and hub states", () => {
    assert.equal(deviceState(D({ status: "blocked" })).label, "Blocked");
    assert.equal(deviceState(D({})).label, "Online");
    assert.equal(deviceState(D({ online: false, offline_since: "x" })).label, "Working offline");
    assert.equal(deviceState(D({ online: false, last_seen_at: "x" })).label, "No signal");
    assert.equal(deviceState(D({ online: false })).label, "Never connected");
    assert.equal(hubState(H({ status: "pending", enrollment_pending: true })).label, "Waiting to be set up");
    assert.equal(hubState(H({ status: "pending" })).label, "Code expired");
    assert.equal(hubState(H({ online: false })).label, "Offline");
    assert.equal(hubState(H({ status: "retired" })).label, "Retired");
  });
  it("has a sentence for every warning", () => { for (const c of ["BACKUP_OVERDUE", "CLOCK_OFF", "PASS_EXPIRING", "HUB_OFFLINE", "HUB_HOLDING_WORK"] as const) assert.ok(!warningText(c).includes("_"), c); });
  it("checks the rules", () => {
    assert.deepEqual(syncProblems(S), {});
    assert.deepEqual(Object.keys(syncProblems({ ...S, max_late_sync_days: 0, device_offline_after_seconds: 10, backup_warn_days: NaN })).sort(), ["backup_warn_days", "device_offline_after_seconds", "max_late_sync_days"]);
    assert.deepEqual(syncProblems({ ...S, max_offline_hours: 0 }), {}, "0 hours means no limit");
  });
  it("sends only what changed, never ids or versions", () => {
    assert.deepEqual(syncDiff(S, S), {});
    assert.deepEqual(syncDiff(S, { ...S, enabled: false, allow_offline_refund: true, version: 9, outlet_id: "z" }), { enabled: false, allow_offline_refund: true });
  });
  it("only lets a manager decide commands that are stuck", () => {
    assert.ok(canResolve("attention") && canResolve("rejected"));
    assert.ok(!canResolve("blocked") && !canResolve("applied") && !canResolve("dismissed"));
    assert.ok(RESOLVE_TEXT.force.needsNote && RESOLVE_TEXT.dismiss.needsNote && !RESOLVE_TEXT.retry.needsNote);
  });
  it("explains flags and version conflicts", () => {
    assert.equal(flagText("clock_skew"), "The terminal clock was wrong"); assert.equal(flagText("some_new_flag"), "some new flag");
    assert.ok(syncErrorText("VERSION_CONFLICT", "x").includes("Someone else")); assert.equal(syncErrorText(undefined, "fallback"), "fallback");
  });
  it("lists a hub address without the scheme", () => {
    assert.equal(hubAddress(H({})), "-");
    assert.equal(hubAddress(H({ lan_addresses: [{ url: "http://192.168.1.5:8787", kind: "lan" }, { url: "https://10.0.0.2:8787", kind: "vpn" }] })), "192.168.1.5:8787, 10.0.0.2:8787");
  });
  it("gives the last N days, ending today, across a month start", () => {
    assert.deepEqual(lastDays(7, new Date(2026, 11, 24)), { from: "2026-12-18", to: "2026-12-24" });
    assert.deepEqual(lastDays(1, new Date(2026, 0, 1)), { from: "2026-01-01", to: "2026-01-01" });
    assert.deepEqual(lastDays(3, new Date(2026, 0, 2)), { from: "2025-12-31", to: "2026-01-02" });
  });
});
