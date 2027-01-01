import assert from "node:assert/strict";
import { test } from "node:test";
import { attendanceRate, barHeight, kindOf, protectionScore, weeksOf } from "./staffAttendance.ts";

test("a month is laid out Monday first with blanks around it", () => {
  // January 2027 starts on a Friday and has 31 days
  const days = Array.from({ length: 31 }, (_, i) => `2027-01-${String(i + 1).padStart(2, "0")}`);
  const weeks = weeksOf(days);
  assert.equal(weeks.length, 5);
  assert.deepEqual(weeks[0].slice(0, 5), [null, null, null, null, "2027-01-01"]);
  assert.equal(weeks[4][6], "2027-01-31");
  assert.ok(weeks.every((w) => w.length === 7));
  assert.deepEqual(weeksOf([]), []);
});

test("every status falls into one colour family", () => {
  assert.equal(kindOf("present"), "present");
  assert.equal(kindOf("on_duty"), "present");
  assert.equal(kindOf("leave_sick"), "leave");
  assert.equal(kindOf("incomplete"), "problem");
  assert.equal(kindOf(null), "none");
});

test("the attendance rate counts half days as half", () => {
  assert.equal(attendanceRate({ present: 18, half_day: 2, on_duty: 0, absent: 1, unmarked_absent: 0, leave_unpaid: 0 }), 90);
  assert.equal(attendanceRate({ present: 0, half_day: 0, on_duty: 0, absent: 0, unmarked_absent: 0, leave_unpaid: 0 }), null);
});

test("bars are relative to the longest day", () => {
  assert.equal(barHeight(0, 600), 0);
  assert.equal(barHeight(600, 600), 100);
  assert.equal(barHeight(3, 600), 6);
});

test("protection counts only what applies", () => {
  const full = protectionScore({ status: "active", email: "a@b.c", has_pin: false, mfa_enabled: true, must_change_password: false });
  assert.equal(full.score, 100);
  const weak = protectionScore({ status: "active", email: "a@b.c", mfa_enabled: false });
  assert.ok(weak.score < 100 && weak.todo.includes("Two-step sign-in"));
  const till = protectionScore({ status: "active", email: null, has_pin: true });
  assert.equal(till.score, 100);
});
