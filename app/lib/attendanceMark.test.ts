import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { markableIds } from "./attendanceMark.ts";

const P = (employee_id: string, user_id: string | null) => ({ employee_id, user_id });

describe("who a manager may mark", () => {
  it("people without a login are always markable", () => {
    assert.deepEqual([...markableIds([P("e1", null), P("e2", null)], new Set(), "me")].sort(), ["e1", "e2"]);
  });
  it("a login holder is markable only when the manager can see him", () => {
    const ok = markableIds([P("e1", "u1"), P("e2", "u2")], new Set(["u1"]), "me");
    assert.deepEqual([...ok], ["e1"]);
  });
  it("himself too: a person may mark his own day", () => {
    assert.deepEqual([...markableIds([P("e1", "me")], new Set(), "me")], ["e1"]);
  });
  it("nothing visible means only people without a login", () => {
    assert.deepEqual([...markableIds([P("e1", "u1"), P("e2", null)], new Set(), "me")], ["e2"]);
  });
});
