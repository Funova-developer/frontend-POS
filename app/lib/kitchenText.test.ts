import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { KDS_NUMBERS, kdsDiff, kdsProblems, minutesText, newTicketKeys, skippedText, sortTickets, ticketTitle } from "./kitchenText.ts";
import type { KdsSettings, KdsTicket } from "./api/kdsApi.ts";

const S: KdsSettings = {
  default_prep_minutes: 15, warn_at_percent: 100, late_at_percent: 150, ready_keep_minutes: 10, stale_after_hours: 12, history_minutes: 60, station_capacity: 6,
  screen_offline_after_seconds: 90, hold_later_courses: false, fire_on: "ready", sound_new: true, sound_late: true, show_allergens: true, show_local_names: false,
  group_by_course: false, version: 2, updated_at: "2026-12-24T10:00:00Z",
};
const T = (over: Partial<KdsTicket>): KdsTicket => ({ key: "a", order_id: "o", order_no: 12, round_no: 1, order_type: "dine_in", covers: 2, captain: null, tables: ["T4"], sent_at: "2026-12-24T10:00:00Z", rush: false, items: [], state: "new", level: "ok", ...over });

describe("kitchen text", () => {
  it("names a ticket by table and number", () => {
    assert.equal(ticketTitle(T({})), "T4 · #12");
    assert.equal(ticketTitle(T({ tables: [], order_type: "takeaway", round_no: 3 })), "Takeaway · #12 · round 3");
    assert.equal(ticketTitle(T({ tables: ["T1", "T2"], order_no: null })), "T1, T2");
  });
  it("writes minutes in plain words", () => {
    assert.equal(minutesText(null), "-"); assert.equal(minutesText(0.4), "under 1 min"); assert.equal(minutesText(12), "12 min"); assert.equal(minutesText(75), "1 h 15 min");
  });
  it("explains every skipped reason without raw codes", () => {
    for (const r of ["not_found", "wrong_state", "cancelled", "not_sent", "held", "not_ready", "already_started", "too_old", "not_cancelled", "order_closed", "something_new"]) {
      const t = skippedText(r); assert.ok(t.length > 10 && !t.includes("_"), r);
    }
  });
  it("accepts the current rules and finds every bad number", () => {
    assert.deepEqual(kdsProblems(S), {});
    const bad = kdsProblems({ ...S, default_prep_minutes: 0, station_capacity: 2.5, screen_offline_after_seconds: 5 });
    assert.deepEqual(Object.keys(bad).sort(), ["default_prep_minutes", "screen_offline_after_seconds", "station_capacity"]);
    assert.ok(KDS_NUMBERS.every((n) => n.min < n.max));
  });
  it("needs red to come after yellow", () => {
    assert.ok(kdsProblems({ ...S, warn_at_percent: 120, late_at_percent: 120 }).late_at_percent);
    assert.equal(kdsProblems({ ...S, warn_at_percent: 120, late_at_percent: 121 }).late_at_percent, undefined);
  });
  it("treats an empty box (NaN) as a problem", () => { assert.ok(kdsProblems({ ...S, history_minutes: NaN }).history_minutes); });
  it("sends only what changed", () => {
    assert.deepEqual(kdsDiff(S, S), {});
    assert.deepEqual(kdsDiff(S, { ...S, sound_new: false, fire_on: "served", version: 9 }), { sound_new: false, fire_on: "served" });
  });
  it("puts rush first, then oldest", () => {
    const out = sortTickets([T({ key: "new", sent_at: "2026-12-24T10:09:00Z" }), T({ key: "old", sent_at: "2026-12-24T10:01:00Z" }), T({ key: "rush", rush: true, sent_at: "2026-12-24T10:20:00Z" })]);
    assert.deepEqual(out.map((t) => t.key), ["rush", "old", "new"]);
  });
  it("finds new tickets only after the first look", () => {
    assert.deepEqual(newTicketKeys(null, [T({ key: "x" })]), []);
    assert.deepEqual(newTicketKeys(new Set(["x"]), [T({ key: "x" }), T({ key: "y" }), T({ key: "z", state: "cooking" })]), ["y"]);
  });
});
