import test from "node:test";
import assert from "node:assert/strict";
import { fitSize, logoFileProblem } from "./logoImage.ts";

test("fitSize shrinks the long side to 600 and never enlarges", () => {
  assert.deepEqual(fitSize(1200, 600), { w: 600, h: 300 });
  assert.deepEqual(fitSize(300, 1500), { w: 120, h: 600 });
  assert.deepEqual(fitSize(200, 100), { w: 200, h: 100 });
  assert.deepEqual(fitSize(0, 10), { w: 1, h: 1 });
});
test("only PNG and JPEG are accepted", () => {
  assert.equal(logoFileProblem({ type: "image/png", size: 1000 }), null);
  assert.equal(logoFileProblem({ type: "image/jpeg", size: 1000 }), null);
  assert.match(logoFileProblem({ type: "image/svg+xml", size: 10 })!, /PNG or JPEG/);
  assert.match(logoFileProblem({ type: "image/webp", size: 10 })!, /PNG or JPEG/);
  assert.match(logoFileProblem({ type: "image/png", size: 20 * 1024 * 1024 })!, /very large/);
});
