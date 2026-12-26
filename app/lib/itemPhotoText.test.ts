import "./menuBoard.test.ts"; // the menu page rules are tested with the picture rules (one entry in the test:web script)
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { bigEnough, photoProblem } from "./itemPhotoText.ts";

describe("item photos", () => {
  it("accepts the three picture types and refuses everything else", () => {
    for (const type of ["image/png", "image/jpeg", "image/webp"]) assert.equal(photoProblem({ type, size: 1000 }), null);
    assert.match(photoProblem({ type: "application/pdf", size: 1000 }) ?? "", /JPEG, PNG or WebP/);
    assert.match(photoProblem({ type: "image/gif", size: 1000 }) ?? "", /JPEG, PNG or WebP/);
  });
  it("refuses an empty or huge file", () => {
    assert.match(photoProblem({ type: "image/png", size: 0 }) ?? "", /empty/);
    assert.match(photoProblem({ type: "image/png", size: 30 * 1024 * 1024 }) ?? "", /too big/);
  });
  it("needs 120 pixels on the shorter side", () => {
    assert.equal(bigEnough(120, 4000), true);
    assert.equal(bigEnough(119, 500), false);
    assert.equal(bigEnough(800, 80), false);
  });
});
