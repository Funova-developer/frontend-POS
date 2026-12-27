import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filterBranches, groupByProperty, pickActive, reachableBranches, wholeBusiness } from "./branchChoice.ts";

const all = [
  { id: "o3", name: "Rooftop", property_name: "Hotel Ganga" }, { id: "o1", name: "Cafe", property_name: "Hotel Ganga" },
  { id: "o2", name: "Camp Kitchen", property_name: "River Camp" },
];

describe("branch choice", () => {
  it("the owner (whole business) sees every branch, in property then name order", () => {
    assert.ok(wholeBusiness({ perms: ["order.view"] }));
    assert.deepEqual(reachableBranches(all, { perms: ["order.view"], outlets: {} }).map((b) => b.id), ["o1", "o3", "o2"]);
  });
  it("a general manager sees the branches of the property, a cashier only one", () => {
    assert.deepEqual(reachableBranches(all, { perms: [], outlets: { o1: ["x"], o3: ["x"] } }).map((b) => b.id), ["o1", "o3"]);
    assert.deepEqual(reachableBranches(all, { perms: [], outlets: { o2: ["x"] } }).map((b) => b.id), ["o2"]);
    assert.deepEqual(reachableBranches(all, undefined), []);
  });
  it("opens the remembered branch only if still allowed", () => {
    assert.equal(pickActive(all, "o2"), "o2");
    assert.equal(pickActive(all, "gone"), "o3");
    assert.equal(pickActive([], "o2"), "");
    assert.equal(pickActive(all, null), "o3");
  });
  it("groups by property only when there is more than one", () => {
    assert.deepEqual(groupByProperty(all).map((g) => [g.title, g.items.length]), [["Hotel Ganga", 2], ["River Camp", 1]]);
    assert.deepEqual(groupByProperty([all[0], all[1]]).map((g) => g.title), [null]);
    assert.deepEqual(groupByProperty([]), []);
  });
  it("finds a branch by its own or its property's name", () => {
    assert.deepEqual(filterBranches(all, "camp").map((b) => b.id), ["o2"]);
    assert.deepEqual(filterBranches(all, " GANGA ").map((b) => b.id), ["o3", "o1"]);
    assert.equal(filterBranches(all, "").length, 3);
  });
});
