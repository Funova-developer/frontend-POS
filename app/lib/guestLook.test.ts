import assert from "node:assert/strict";
import { test } from "node:test";
import { accentOf, DEFAULT_LOOK, guestClass, LOOK_PRESETS, lookVars, onAccent } from "./guestLook.ts";
import { fromPrice, itemName, TEXT } from "./guestText.ts";
import type { MenuItem } from "./api/guestApi.ts";

test("the accent comes from the palette, or from the custom colour", () => {
  assert.equal(accentOf({ palette: "forest", accent_color: null }), "#1F7A4D");
  assert.equal(accentOf({ palette: "custom", accent_color: "#AA3377" }), "#AA3377");
  assert.equal(accentOf({ palette: "custom", accent_color: null }), DEFAULT_LOOK.accent);
});

test("text on the accent is dark on light colours and white on dark colours", () => {
  assert.equal(onAccent("#FFE066"), "#10151c");
  assert.equal(onAccent("#1F7A4D"), "#ffffff");
});

test("every ready-made look gives a valid page class and colour variables", () => {
  for (const p of LOOK_PRESETS) {
    const look = { ...DEFAULT_LOOK, ...p.look } as typeof DEFAULT_LOOK;
    const dark = look.mode === "dark";
    assert.match(guestClass(look, dark), /^g-root g-style-\w+ g-(dark|light) g-bg-\w+ g-layout-\w+$/);
    const v = lookVars({ ...look, accent: accentOf(look) }, dark) as Record<string, string>;
    assert.match(v["--g-accent-rgb"], /^\d+, \d+, \d+$/);
  }
});

test("Hindi and English have the same words", () => {
  assert.deepEqual(Object.keys(TEXT.hi).sort(), Object.keys(TEXT.en).sort());
  for (const [k, v] of Object.entries(TEXT.hi)) assert.ok(v.trim().length > 0, k);
});

test("a dish with sizes shows its cheapest price; the Hindi name is used only when it exists", () => {
  const item = { price_paise: 26000, variants: [{ id: "a", name: "Half", name_local: null, price_paise: 18000, is_default: true }, { id: "b", name: "Full", name_local: null, price_paise: null, is_default: false }] } as unknown as MenuItem;
  assert.equal(fromPrice(item), 18000);
  assert.equal(itemName({ name: "Dal", name_local: "दाल" }, "hi"), "दाल");
  assert.equal(itemName({ name: "Dal", name_local: null }, "hi"), "Dal");
});
