import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { DiningTable, TableSeating } from "./api/diningApi.ts";
import { filledChairs, seatFillOrder, seatLayout } from "./tableLayout.ts";
import { attentionText, drawnNote, floorFigures, planDrop, groupTaken, seatsProblem, seatText, takenLine, tableGroups, updatedText } from "./tableText.ts";

const NOW = Date.parse("2026-12-26T12:00:00Z");
const ago = (min: number) => new Date(NOW - min * 60000).toISOString();
const seat = (o: Partial<TableSeating> = {}): TableSeating => ({ order_id: "o1", order_no: 1, covers: 2, total_paise: 10000, item_count: 2, unsent_count: 0, minutes_open: 5, captain_name: "Asha", opened_at: ago(5), seated_at: ago(5), last_activity_at: ago(1), shared_with: [], ...o });
const T = (name: string, o: Partial<DiningTable> = {}): DiningTable => ({ id: name, floor_id: "f", floor_name: "Ground", name, seats: 4, shape: "square", sort_order: 0, is_active: true, is_blocked: false, blocked_reason: null, status: "free", seating: null, ...o });

describe("seat layout", () => {
  it("draws one chair per seat up to 12 and a badge above", () => {
    for (const shape of ["rectangle", "square", "round"]) for (let n = 1; n <= 12; n++) assert.equal(seatLayout(shape, n).chairs.length, n, `${shape} ${n}`);
    const big = seatLayout("round", 30);
    assert.equal(big.chairs.length, 12); assert.equal(big.extra, 18);
    assert.equal(seatLayout("rectangle", 12).extra, 0);
  });
  it("keeps every chair and the table inside the 170 x 112 box", () => {
    for (const shape of ["rectangle", "square", "round"]) for (const n of [1, 2, 4, 6, 8, 10, 12, 40]) for (const joined of [false, true]) {
      const l = seatLayout(shape, n, joined);
      for (const b of [l.body, ...l.chairs]) { assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 170 && b.y + b.h <= 112, `${shape} ${n} ${joined}`); }
    }
  });
  it("puts a seam on joined tables and none on a single one", () => {
    assert.equal(seatLayout("rectangle", 10, true).seamX !== null, true);
    assert.equal(seatLayout("rectangle", 10).seamX, null);
  });
  it("uses two chairs per side on a square of 8 and a round body that grows", () => {
    assert.equal(seatLayout("square", 8).chairs.filter((c) => c.y < 17).length, 2);
    assert.ok(seatLayout("round", 12).body.w > seatLayout("round", 4).body.w);
    assert.equal(seatLayout("round", 3).body.round, true);
  });
  it("copes with nonsense seat numbers", () => {
    assert.equal(seatLayout("square", 0).chairs.length, 1); assert.equal(seatLayout("square", NaN).chairs.length, 1);
  });
});

describe("table groups and drops", () => {
  const t4 = T("T4", { status: "occupied", seating: seat({ order_id: "A", shared_with: [{ table_id: "T5", name: "T5" }] }), seats: 6 });
  const t5 = T("T5", { status: "occupied", seating: seat({ order_id: "A", shared_with: [{ table_id: "T4", name: "T4" }] }) });
  const t8 = T("T8", { status: "occupied", seating: seat({ order_id: "B", total_paise: 124000, item_count: 6, covers: 4 }) });
  const t6 = T("T6"); const t11 = T("T11", { status: "blocked", is_blocked: true }); const t9 = T("T9", { status: "billed", seating: seat({ order_id: "C" }) });
  const all = [T("T1"), t4, t5, t8, t6, t9, t11];
  const g = tableGroups(all);
  const by = (n: string) => g.find((x) => x.name === n)!;
  it("joins the tables of one order into one card with summed seats", () => {
    assert.equal(g.length, 6); assert.equal(by("T4 + T5").joined, true); assert.equal(by("T4 + T5").seats, 10); assert.equal(by("T4 + T5").orderId, "A");
  });
  it("keeps a joined table alone when its mate is on another floor", () => {
    const solo = tableGroups([t4]); assert.equal(solo.length, 1); assert.equal(solo[0].joined, false);
  });
  it("merges running orders, moves to free tables and refuses the rest", () => {
    assert.equal(planDrop(by("T8"), by("T4 + T5")).kind, "merge");
    assert.equal(planDrop(by("T8"), by("T6")).kind, "move");
    assert.equal(planDrop(by("T8"), by("T11")).kind, "none");
    assert.equal(planDrop(by("T8"), by("T8")).kind, "none");
    assert.equal(planDrop(by("T4 + T5"), by("T6")).kind, "none");
    assert.match((planDrop(by("T8"), by("T9")) as { why: string }).why, /printed bill/);
    assert.equal(planDrop(by("T1"), by("T8")).kind, "none");
  });
  it("counts the floor once per order", () => {
    const f = floorFigures(all, NOW);
    assert.equal(f.tables, 7); assert.equal(f.free, 2); assert.equal(f.inUse, 4); assert.equal(f.offTables, 1); assert.equal(f.guests, 2 + 4 + 2); assert.equal(f.seats, 6 + 4 * 6);
  });
});

describe("attention and small words", () => {
  it("says why a table needs a person", () => {
    assert.equal(attentionText(T("A", { status: "occupied", seating: seat({ unsent_count: 2 }) }), NOW), "2 items not sent to the kitchen");
    assert.equal(attentionText(T("A", { status: "occupied", seating: seat({ unsent_count: 1 }) }), NOW), "1 item not sent to the kitchen");
    assert.equal(attentionText(T("B", { status: "billed", seating: seat({ last_activity_at: ago(20) }) }), NOW), "Waiting for payment, 20 min");
    assert.equal(attentionText(T("C", { status: "occupied", seating: seat({ last_activity_at: ago(60) }) }), NOW), "No activity for 60 min");
    assert.equal(attentionText(T("D", { status: "occupied", seating: seat() }), NOW), null);
    assert.equal(attentionText(T("E"), NOW), null);
  });
  it("checks seats from 1 to 99", () => {
    assert.equal(seatsProblem("10"), null); assert.equal(seatsProblem("99"), null);
    for (const bad of ["0", "100", "2.5", "", "abc"]) assert.match(seatsProblem(bad) ?? "", /1 to 99/);
    assert.match(drawnNote(16), /\+4/); assert.match(drawnNote(6), /follows/);
    assert.equal(seatText(1), "1 seat"); assert.equal(seatText(6), "6 seats");
  });
  it("writes how old the list is", () => {
    assert.equal(updatedText(null, NOW), "Not updated yet"); assert.equal(updatedText(NOW - 2000, NOW), "Updated just now");
    assert.equal(updatedText(NOW - 8000, NOW), "Updated 8 seconds ago"); assert.equal(updatedText(NOW - 120000, NOW), "Updated 2 minutes ago");
  });
});

describe("seats taken", () => {
  it("fills as many chairs as there are guests, and all when the count is unknown", () => {
    assert.equal(filledChairs(6, 5, 6), 5);
    assert.equal(filledChairs(6, 0, 6), 0);
    assert.equal(filledChairs(6, 9, 6), 6);
    assert.equal(filledChairs(6, null, 6), 6);
    assert.equal(filledChairs(20, 10, 12), 6);
    assert.equal(filledChairs(20, 1, 12), 1);
  });
  it("fills clockwise and every chair exactly once", () => {
    for (const shape of ["rectangle", "square", "round"]) {
      const order = seatFillOrder(seatLayout(shape, 6));
      assert.deepEqual([...order].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5]);
    }
  });
  it("reads the guest count only from a running table", () => {
    const mk = (status: string, covers: number): DiningTable => ({ id: "a", name: "T1", floor_id: "f", floor_name: "F", seats: 6, shape: "rectangle", sort_order: 1, is_active: true, is_blocked: false, blocked_reason: null, status, seating: { order_id: "o", order_no: "1", covers, total_paise: 0, item_count: 0, unsent_count: 0, minutes_open: 10, captain_name: null, opened_at: null, seated_at: null, last_activity_at: null, shared_with: [] } }) as unknown as DiningTable;
    const [g] = tableGroups([mk("occupied", 5)]);
    assert.equal(groupTaken(g), 5);
    assert.match(takenLine(g, 42), /5 of 6 seats taken, 42 min/);
    assert.equal(groupTaken(tableGroups([mk("occupied", 0)])[0]), null);
    assert.equal(groupTaken(tableGroups([mk("free", 5)])[0]), null);
  });
});

