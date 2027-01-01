import assert from "node:assert/strict";
import { test } from "node:test";
import { lastSeenLabel, placeLabel, riskOf, roleLabel, signInLabel, signInMethods } from "./staffText.ts";

const role = (role_name: string, scope_type: "tenant" | "property" | "outlet", scope_name: string | null = null) => ({ role_name, scope_type, scope_name });

test("a person with one role shows it; more roles show the first and a count", () => {
  assert.deepEqual(roleLabel({ roles: [role("Manager", "outlet", "Lobby Cafe")] }), { short: "Manager", full: "Manager" });
  assert.deepEqual(roleLabel({ roles: [role("Manager", "outlet", "A"), role("Cashier", "outlet", "B")] }), { short: "Manager +1", full: "Manager, Cashier" });
  assert.equal(roleLabel({ roles: [] }).short, "No role");
});

test("the same role at two outlets counts once", () => {
  assert.equal(roleLabel({ roles: [role("Cashier", "outlet", "A"), role("Cashier", "outlet", "B")] }).short, "Cashier");
});

test("the place is all outlets for a business-wide role, else the outlets and properties", () => {
  assert.equal(placeLabel({ roles: [role("Owner", "tenant")] }).short, "All outlets");
  assert.equal(placeLabel({ roles: [role("Cashier", "outlet", "Lobby Cafe"), role("Cashier", "outlet", "Rooftop")] }).short, "Lobby Cafe, Rooftop");
  assert.equal(placeLabel({ roles: [role("C", "outlet", "A"), role("C", "outlet", "B"), role("C", "property", "Ganga View")] }).short, "A, B +1");
  assert.equal(placeLabel({ roles: [] }).short, "No place yet");
  // one role for the whole business wins over a narrower one
  assert.equal(placeLabel({ roles: [role("Cashier", "outlet", "A"), role("Manager", "tenant")] }).short, "All outlets");
});

test("how somebody signs in is said in words", () => {
  assert.equal(signInLabel({ email: "a@b.in", has_pin: true }), "Email and PIN");
  assert.equal(signInLabel({ email: "a@b.in", has_pin: false }), "Email");
  assert.equal(signInLabel({ email: null, has_pin: true }), "Counter PIN");
  assert.equal(signInLabel({ email: null, has_pin: false }), "Not set up");
});

test("who needs a look matches the server rule", () => {
  assert.equal(riskOf({ status: "active", email: "a@b.in", has_pin: false, mfa_enabled: false })?.label, "No two-step");
  assert.equal(riskOf({ status: "active", email: "a@b.in", has_pin: false, mfa_enabled: true }), null);
  assert.equal(riskOf({ status: "active", email: null, has_pin: false, mfa_enabled: false })?.label, "No PIN set");
  assert.equal(riskOf({ status: "active", email: null, has_pin: true, mfa_enabled: false }), null);
  assert.equal(riskOf({ status: "locked", email: "a@b.in", has_pin: false, mfa_enabled: false })?.label, "No two-step");
  // nothing to do for people who cannot sign in anyway
  assert.equal(riskOf({ status: "disabled", email: "a@b.in", has_pin: false, mfa_enabled: false }), null);
  assert.equal(riskOf({ status: "archived", email: null, has_pin: false, mfa_enabled: false }), null);
});

test("last seen says now, how long ago, or never", () => {
  const ago = (v?: string | null) => `ago:${v}`;
  assert.equal(lastSeenLabel({ signed_in_now: true, last_login_at: null }, ago), "Signed in now");
  assert.equal(lastSeenLabel({ last_login_at: "2027-01-01" }, ago), "ago:2027-01-01");
  assert.equal(lastSeenLabel({ last_login_at: null }, ago), "Never signed in");
});

test("the sign-in pills follow what the person has", () => {
  assert.deepEqual(signInMethods({ email: "a@b.in", has_pin: true }), ["email", "pin"]);
  assert.deepEqual(signInMethods({ email: "a@b.in", has_pin: false }), ["email"]);
  assert.deepEqual(signInMethods({ email: null, has_pin: true }), ["pin"]);
  assert.deepEqual(signInMethods({ email: null, has_pin: false }), []);
});
