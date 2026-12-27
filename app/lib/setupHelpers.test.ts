import test from "node:test";
import assert from "node:assert/strict";
import { diffSettings, nextBulkStart, suggestSku, toForm } from "./setupHelpers.ts";

const SETTINGS = {
  legal_name: "Funova Foods", trade_name: null, address_line1: null, address_line2: null, city: "Rishikesh", state_code: "05", pincode: null, phone: null, email: null,
  tax_mode: "regular", gstin: "05ABCDE1234F1Z5", composition_rate_bp: 500, fssai_number: null, show_fssai_on_bill: false, prices_include_tax: false,
  tax_display: "per_item", service_charge_enabled: false, service_charge_bp: 0, rounding_mode: "none", timezone: "Asia/Kolkata", business_day_cutoff: "04:00",
  offline_window_hours: 72, bill_header: null, bill_footer: null, show_logo: false, logo_media_id: null, paper_width_mm: 80, bill_language: "en",
} as const;

test("item code suggestion", () => {
  assert.equal(suggestSku("Paneer Tikka"), "PT");
  assert.equal(suggestSku("Coffee"), "COFF");
  assert.equal(suggestSku("  "), "");
  assert.equal(suggestSku("Dal (Tadka) 250ml"), "D2");
});
test("bulk tables start after the highest existing number", () => {
  assert.equal(nextBulkStart([], "T"), 1);
  assert.equal(nextBulkStart(["T1", "T2", "T10", "Bar 1"], "T"), 11);
  assert.equal(nextBulkStart(["A1"], "T"), 1);
  assert.equal(nextBulkStart(["R.5"], "R."), 6);
});
test("saving settings sends only what changed, in the server's types", () => {
  const base = toForm(SETTINGS as never);
  assert.deepEqual(diffSettings(base, { ...base }), {});
  const now = { ...base, city: "Dehradun", pincode: "248001", service_charge_enabled: true, service_charge_bp: "7.5", offline_window_hours: "48", paper_width_mm: "58" };
  assert.deepEqual(diffSettings(base, now as never), { city: "Dehradun", pincode: "248001", service_charge_enabled: true, service_charge_bp: 750, offline_window_hours: 48, paper_width_mm: 58 });
});
test("an emptied text box becomes null, but time zone and day end are never emptied", () => {
  const base = toForm(SETTINGS as never);
  const now = { ...base, legal_name: "  ", timezone: "", business_day_cutoff: "" };
  assert.deepEqual(diffSettings(base, now as never), { legal_name: null });
});
