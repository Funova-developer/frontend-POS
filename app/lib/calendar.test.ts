import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, addMonths, clampYmd, longDate, monthGrid, parseYmd } from "./calendar.ts";

test("parseYmd refuses dates that do not exist", () => {
  assert.deepEqual(parseYmd("2026-12-29"), { y: 2026, m: 11, d: 29 });
  assert.equal(parseYmd("2026-02-30"), null);
  assert.equal(parseYmd("29-12-2026"), null);
});

test("addDays and addMonths cross month and year ends", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2026-12-15", 1), "2027-01-15");
  assert.equal(addMonths("2026-01-15", -1), "2025-12-15");
});

test("monthGrid starts on a Monday and always has six weeks", () => {
  const g = monthGrid(2026, 11);
  assert.equal(g.length, 42);
  assert.equal(g[0].ymd, "2026-11-30");
  assert.equal(g[0].inMonth, false);
  assert.equal(g.filter((c) => c.inMonth).length, 31);
});

test("longDate and clampYmd", () => {
  assert.equal(longDate("2026-12-29"), "Tue, 29 Dec 2026");
  assert.equal(clampYmd("2026-12-30", undefined, "2026-12-29"), "2026-12-29");
  assert.equal(clampYmd("2026-01-01", "2026-02-01"), "2026-02-01");
});

test("previousRange is as long as the period and ends the day before it", async () => {
  const { previousRange, daysBetween } = await import("./calendar.ts");
  assert.equal(daysBetween("2026-12-23", "2026-12-29"), 6);
  assert.deepEqual(previousRange({ from: "2026-12-23", to: "2026-12-29" }), { from: "2026-12-16", to: "2026-12-22" });
  assert.deepEqual(previousRange({ from: "2026-12-01", to: "2026-12-01" }), { from: "2026-11-30", to: "2026-11-30" });
  assert.equal(previousRange({ from: "", to: "2026-12-29" }), null);
});
