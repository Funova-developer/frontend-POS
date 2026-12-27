import assert from "node:assert/strict";
import { describe, it } from "node:test";
import jsQR from "jsqr";
import {
  billErrorText, cleanEntry, emptyEntry, entryLabel, entryProblem, entrySummary, fitInside, logoPickProblem, logoSizeProblem, moveEntry,
  onlySwitchesChanged, qrPayload, sameConfig, switchesToSend, wifiPayload, type QrEntry,
} from "./billText.ts";
import { encodeQrMatrix } from "./qrMatrix.ts";

const e = (over: Partial<QrEntry>): QrEntry => ({ type: "website", value: "https://shop.example", enabled: true, ...over });

/** Draws the matrix the way the screen does (white quiet zone, 6 dots per square) and reads it back like a phone camera would. */
function scan(text: string): string | null {
  const m = encodeQrMatrix(text), quiet = 4, k = 6, n = m.length + quiet * 2, w = n * k;
  const data = new Uint8ClampedArray(w * w * 4).fill(255);
  m.forEach((row, r) => row.forEach((dark, c) => { if (!dark) return; for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) { const i = (((r + quiet) * k + y) * w + (c + quiet) * k + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0; } }));
  return jsQR(data, w, w)?.data ?? null;
}

describe("QR payloads (same rules as the server)", () => {
  it("makes a Wi-Fi code and escapes special characters", () => {
    assert.deepEqual(wifiPayload({ value: "Chai Guest", password: "chai12345" }), { ok: true, payload: "WIFI:T:WPA;S:Chai Guest;P:chai12345;;" });
    assert.deepEqual(wifiPayload({ value: "My;Net:1", password: 'pa;ss,wo:rd"1\\' }), { ok: true, payload: 'WIFI:T:WPA;S:My\\;Net\\:1;P:pa\\;ss\\,wo\\:rd\\"1\\\\;;' });
    assert.deepEqual(wifiPayload({ value: "Open", security: "nopass" }), { ok: true, payload: "WIFI:T:nopass;S:Open;;" });
    assert.deepEqual(wifiPayload({ value: "Hid", password: "secret123", hidden: true }), { ok: true, payload: "WIFI:T:WPA;S:Hid;P:secret123;H:true;;" });
  });
  it("refuses a Wi-Fi password no router takes", () => {
    for (const bad of [{ value: "Net", password: "short" }, { value: "Net" }, { value: " ", password: "longenough1" }, { value: "x".repeat(33), password: "longenough1" }, { value: "Net", security: "WEP" as const, password: "1234" }]) {
      assert.equal(wifiPayload(bad).ok, false);
    }
  });
  it("turns handles into profile links and keeps full links", () => {
    assert.deepEqual(qrPayload({ type: "instagram", value: "@chaico" }), { ok: true, payload: "https://instagram.com/chaico" });
    assert.deepEqual(qrPayload({ type: "facebook", value: "chaico" }), { ok: true, payload: "https://facebook.com/chaico" });
    assert.deepEqual(qrPayload({ type: "instagram", value: "https://instagram.com/chaico?igsh=1" }), { ok: true, payload: "https://instagram.com/chaico?igsh=1" });
    assert.deepEqual(qrPayload({ type: "google_review", value: "https://g.page/r/abc123/review" }), { ok: true, payload: "https://g.page/r/abc123/review" });
    assert.deepEqual(qrPayload({ type: "custom", value: " https://wa.me/919876543210 " }), { ok: true, payload: "https://wa.me/919876543210" });
  });
  it("refuses insecure, spaced or empty links with a helpful sentence", () => {
    for (const v of ["http://insecure.example", "javascript:alert(1)", "shop.example", "https://has space.example", "", "   "]) {
      const r = qrPayload({ type: "custom", value: v });
      assert.equal(r.ok, false, v);
    }
    assert.match((qrPayload({ type: "website", value: "http://x.example" }) as { error: string }).error, /https/);
    assert.equal(qrPayload({ type: "instagram", value: "not a handle!" }).ok, false);
    assert.equal(qrPayload({ type: "google_review", value: "x".repeat(501) }).ok, false);
  });
  it("every kind makes a code a phone camera can read", () => {
    const cases: QrEntry[] = [
      e({ type: "google_review", value: "https://g.page/r/abc123/review" }), e({ type: "instagram", value: "@chaico" }), e({ type: "facebook", value: "chaico" }),
      e({ type: "feedback", value: "https://forms.gle/xyz" }), e({ type: "website", value: "https://www.chaico.in" }), e({ type: "custom", value: "https://wa.me/919876543210" }),
      e({ type: "wifi", value: "Chai Guest", password: "chai;12345", security: "WPA" }), e({ type: "wifi", value: "Open Cafe", security: "nopass" }),
    ];
    for (const c of cases) {
      const r = qrPayload(c);
      assert.ok(r.ok, c.type);
      assert.equal(scan(r.payload), r.payload, `${c.type} scans back to what it holds`);
    }
  });
});

describe("entries", () => {
  it("shows the problem next to the right field", () => {
    assert.equal(entryProblem(e({ type: "wifi", value: "Net", password: "short" }))?.field, "password");
    assert.equal(entryProblem(e({ type: "wifi", value: "", password: "longenough1" }))?.field, "value");
    assert.equal(entryProblem(e({ value: "http://x.example" }))?.field, "value");
    assert.equal(entryProblem(e({ label: "x".repeat(61) }))?.field, "label");
    assert.equal(entryProblem(e({ description: "x".repeat(91) }))?.field, "description");
    assert.equal(entryProblem(e({})), null);
  });
  it("cleans an entry: only what belongs to its kind, no empty texts", () => {
    assert.deepEqual(cleanEntry(e({ label: "  ", description: "", password: "leftover", hidden: true })), { type: "website", value: "https://shop.example", enabled: true });
    assert.deepEqual(cleanEntry(e({ type: "wifi", value: " Net ", password: "chai12345", label: "Join", description: "Free", hidden: true })),
      { type: "wifi", value: "Net", enabled: true, label: "Join", description: "Free", security: "WPA", password: "chai12345", hidden: true });
    assert.equal(cleanEntry(e({ type: "wifi", value: "Open", security: "nopass", password: "x" })).password, undefined);
  });
  it("describes an entry for the list", () => {
    assert.equal(entrySummary(e({ type: "instagram", value: "@chaico" })), "instagram.com/chaico");
    assert.equal(entrySummary(e({ type: "wifi", value: "Chai Guest", password: "chai12345" })), 'Network "Chai Guest"');
    assert.equal(entryLabel({ type: "google_review" }), "Rate us on Google");
    assert.equal(entryLabel({ type: "google_review", label: "Review us" }), "Review us");
  });
  it("starts a new entry with friendly defaults", () => {
    const w = emptyEntry("wifi");
    assert.deepEqual([w.type, w.security, w.enabled, w.label], ["wifi", "WPA", true, "Scan to join our Wi-Fi"]);
  });
  it("moves entries up and down and ignores moves off the ends", () => {
    assert.deepEqual(moveEntry([1, 2, 3], 1, -1), [2, 1, 3]);
    assert.deepEqual(moveEntry([1, 2, 3], 1, 1), [1, 3, 2]);
    const l = [1, 2, 3];
    assert.equal(moveEntry(l, 0, -1), l); assert.equal(moveEntry(l, 2, 1), l); assert.equal(moveEntry(l, 5, 1), l);
  });
  it("tells when the person changed something, and when only switches changed", () => {
    const a = [e({}), e({ type: "instagram", value: "@x" })];
    assert.ok(sameConfig({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 }));
    assert.ok(sameConfig({ a: 1, b: undefined }, { a: 1 }));
    assert.ok(!sameConfig(a, [a[0]]));
    const off = [{ ...a[0], enabled: false }, a[1]];
    assert.ok(onlySwitchesChanged(a, off));
    assert.deepEqual(switchesToSend(a, off), [{ index: 0, enabled: false }]);
    assert.ok(!onlySwitchesChanged(a, [{ ...a[0], value: "https://other.example" }, a[1]]));
    assert.ok(!onlySwitchesChanged(a, [a[0]]));
  });
});

describe("logo picture rules", () => {
  it("accepts PNG, JPEG, WebP and refuses the rest", () => {
    assert.equal(logoPickProblem({ type: "image/png", size: 1000 }), null);
    assert.equal(logoPickProblem({ type: "image/webp", size: 1000 }), null);
    assert.match(logoPickProblem({ type: "image/svg+xml", size: 10 }) ?? "", /PNG, JPEG or WebP/);
    assert.match(logoPickProblem({ type: "image/gif", size: 10 }) ?? "", /PNG/);
    assert.match(logoPickProblem({ type: "image/png", size: 30 * 1024 * 1024 }) ?? "", /very large/);
  });
  it("rejects a tiny picture and fits big ones inside a limit without enlarging", () => {
    assert.match(logoSizeProblem(20, 400) ?? "", /too small/);
    assert.equal(logoSizeProblem(400, 120), null);
    assert.deepEqual(fitInside(2400, 1200, 1200), { w: 1200, h: 600 });
    assert.deepEqual(fitInside(300, 100, 1200), { w: 300, h: 100 });
    assert.deepEqual(fitInside(0, 5, 100), { w: 1, h: 1 });
  });
  it("speaks plainly about server errors", () => {
    assert.match(billErrorText("VERSION_CONFLICT", "x"), /Somebody else saved/);
    assert.match(billErrorText("LOGO_NOT_ALLOWED", "x"), /owner/);
    assert.equal(billErrorText("OTHER", "fallback"), "fallback");
  });
});

import { widthProblem, standardWidth } from "./billText.ts";
describe("printer width", () => { it("empty means standard, numbers are checked", () => {
  assert.deepEqual(widthProblem(""), { value: null, error: null });
  assert.deepEqual(widthProblem(" 72 "), { value: 72, error: null });
  assert.equal(widthProblem("72.46").value, 72.5);
  assert.ok(widthProblem("abc").error);
  assert.ok(widthProblem("20").error);
  assert.ok(widthProblem("500").error);
  assert.equal(standardWidth([{ id: "80mm", printable_mm: 70 }], "80mm"), 70);
  assert.equal(standardWidth([], "80mm"), null);
});
});
