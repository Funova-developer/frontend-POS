import test from "node:test";
import assert from "node:assert/strict";
import { partOfLine, quantityLeft, splitEvenly } from "./splitMath.ts";

test("equal shares add up to the total to the paisa", () => {
  assert.deepEqual(splitEvenly(10000, 4), [2500, 2500, 2500, 2500]);
  assert.deepEqual(splitEvenly(10001, 3), [3334, 3334, 3333]);
  for (const [t, n] of [[64050, 3], [1, 5], [0, 2], [99999, 7]] as const) {
    assert.equal(splitEvenly(t, n).reduce((s, x) => s + x, 0), t);
  }
});
test("a nonsense number of people is treated as one", () => {
  assert.deepEqual(splitEvenly(500, 0), [500]);
  assert.deepEqual(splitEvenly(-5, 2), [0, 0]);
});
test("a part of a line costs its share of the line total", () => {
  assert.equal(partOfLine(88200, 3, 1), 29400);
  assert.equal(partOfLine(100, 3, 1), 33);
  assert.equal(partOfLine(500, 0, 1), 0);
});
test("what stays on the first bill", () => {
  assert.equal(quantityLeft(3, [1]), 2);
  assert.equal(quantityLeft(3, [2, 2]), 0);
});
