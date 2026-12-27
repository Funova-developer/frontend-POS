import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contrast, darkenUntil, fromOklch, isHex, toOklch } from "./color.ts";
import { FONT_DEFS, THEME_DEFS, themeDef } from "./catalog.ts";
import { deriveTheme, readablePairs } from "./derive.ts";
import { buildCustomDef, isCustomWire } from "./custom.ts";

const FINISHES = ["matte", "glossy"] as const;
const MODES = ["light", "dark"] as const;

describe("colour maths", () => {
  it("contrast of black on white is 21", () => {
    assert.ok(Math.abs(contrast("#000000", "#FFFFFF") - 21) < 0.01);
  });
  it("oklch round trip keeps the colour", () => {
    for (const hex of ["#1D5BD8", "#8E1B3A", "#F0A030", "#0E7490", "#5B45C9"]) {
      const o = toOklch(hex);
      const back = fromOklch(o.L, o.C, o.H);
      assert.ok(contrast(hex, back) < 1.05, `${hex} came back as ${back}`);
    }
  });
  it("recognises only #RRGGBB", () => {
    assert.equal(isHex("#1d5bd8"), true);
    assert.equal(isHex("1d5bd8"), false);
    assert.equal(isHex("#fff"), false);
    assert.equal(isHex(null), false);
  });
  it("makes a light colour dark enough for white text and leaves a dark one alone", () => {
    const light = darkenUntil("#FFD54A", ["#FFFFFF"], 4.5);
    assert.equal(light.changed, true);
    assert.ok(contrast(light.hex, "#FFFFFF") >= 4.5);
    assert.deepEqual(darkenUntil("#1D5BD8", ["#FFFFFF"], 4.5), { hex: "#1D5BD8", changed: false });
  });
});

describe("every theme is readable", () => {
  for (const def of THEME_DEFS) {
    for (const mode of MODES) {
      for (const finish of FINISHES) {
        it(`${def.id} / ${mode} / ${finish}`, () => {
          const { vars, adjusted } = deriveTheme({ id: def.id, finish, mode });
          assert.equal(adjusted, false, "a ready-made theme must never need adjusting");
          for (const p of readablePairs(vars)) {
            const c = contrast(p.fg, p.bg);
            assert.ok(c >= p.min, `${p.name}: ${p.fg} on ${p.bg} is ${c.toFixed(2)}, needs ${p.min}`);
          }
        });
      }
    }
  }
});

describe("an outlet's own colour", () => {
  const samples = ["#FFD54A", "#FFFFFF", "#000000", "#00FF00", "#FF00FF", "#7DF9FF", "#808080", "#E23744", "#1D5BD8", "#FFEB3B", "#F5F5DC", "#0A0A0A"];
  for (const hex of samples) {
    for (const mode of MODES) {
      it(`${hex} / ${mode} stays readable`, () => {
        for (const id of ["marine", "gulmohar", "noir"]) {
          for (const finish of FINISHES) {
            const { vars } = deriveTheme({ id, accentHex: hex, finish, mode });
            for (const p of readablePairs(vars)) {
              const c = contrast(p.fg, p.bg);
              assert.ok(c >= p.min, `${id} ${finish} ${p.name}: ${p.fg} on ${p.bg} is ${c.toFixed(2)}`);
            }
          }
        }
      });
    }
  }
  it("says so when it had to darken the colour, and not otherwise", () => {
    assert.equal(deriveTheme({ id: "marine", accentHex: "#FFD54A", finish: "matte", mode: "light" }).adjusted, true);
    assert.equal(deriveTheme({ id: "marine", accentHex: "#1D5BD8", finish: "matte", mode: "light" }).adjusted, false);
  });
  it("ignores something that is not a colour", () => {
    const a = deriveTheme({ id: "marine", accentHex: "banana", finish: "matte", mode: "light" });
    const b = deriveTheme({ id: "marine", finish: "matte", mode: "light" });
    assert.deepEqual(a.vars, b.vars);
  });
  it("is the same colour for the same input", () => {
    const a = deriveTheme({ id: "chai", accentHex: "#336699", finish: "glossy", mode: "dark" });
    const b = deriveTheme({ id: "chai", accentHex: "#336699", finish: "glossy", mode: "dark" });
    assert.deepEqual(a, b);
  });
});

describe("what the page receives", () => {
  it("an unknown theme falls back to the first one", () => {
    assert.equal(themeDef("nope").id, "marine");
    assert.ok(deriveTheme({ id: "nope", finish: "matte", mode: "light" }).vars["--accent"]);
  });
  it("glossy and matte differ only in finish, not in readable colours", () => {
    const m = deriveTheme({ id: "haveli", finish: "matte", mode: "light" }).vars;
    const g = deriveTheme({ id: "haveli", finish: "glossy", mode: "light" }).vars;
    assert.equal(m["--accent"], g["--accent"]);
    assert.equal(m["--btn-primary-bg"], g["--btn-primary-bg"]);
    assert.notEqual(m["--sidebar-fill"], g["--sidebar-fill"]);
    assert.ok(g["--btn-primary-fill"].startsWith("linear-gradient"));
    assert.equal(m["--btn-primary-fill"], m["--btn-primary-bg"]);
  });
  it("every font is applied and keeps Hindi and plain digits", () => {
    for (const f of FONT_DEFS) {
      const v = deriveTheme({ id: "marine", finish: "matte", mode: "light", fontId: f.id }).vars;
      assert.ok(v["--font-active"].includes(`--font-${f.id}`));
      assert.ok(v["--font-active"].includes("--font-deva"));
    }
  });
  it("success, warning and error colours are never in what a theme sets", () => {
    const keys = Object.keys(deriveTheme({ id: "marine", finish: "glossy", mode: "dark" }).vars);
    assert.deepEqual(keys.filter((k) => k.startsWith("--fv-") || /success|danger|warning|error|veg/.test(k)), []);
  });
  it("the ids match the server's list", () => {
    assert.deepEqual(THEME_DEFS.map((t) => t.id), ["marine", "haveli", "chai", "backwater", "noir", "gulmohar", "lavender", "himalaya"]);
    assert.deepEqual(FONT_DEFS.map((f) => f.id), ["inter", "jakarta", "manrope", "poppins", "nunito", "dmsans"]);
  });
});

describe("themes the platform makes", () => {
  const colours = ["#FFFFFF", "#000000", "#FFEB3B", "#00FF00", "#FF00FF", "#7DF9FF", "#D6247A", "#4A1D6B", "#808080", "#F7B500", "#0A0A0A", "#F5F5DC"];
  for (const mode of MODES) {
    for (const finish of FINISHES) {
      for (const light_sidebar of [false, true]) {
        it(`any three colours stay readable (${mode}, ${finish}, ${light_sidebar ? "white" : "dark"} menu)`, () => {
          for (const sidebar of colours) {
            for (const accent of colours) {
              const highlight = colours[(colours.indexOf(sidebar) + colours.indexOf(accent) + 3) % colours.length];
              const custom = { sidebar, accent, highlight, radius: 12, warm: false, light_sidebar, finish };
              const { vars } = deriveTheme({ id: "cabc12345", finish, mode, custom });
              for (const p of readablePairs(vars)) {
                const c = contrast(p.fg, p.bg);
                assert.ok(c >= p.min, `${sidebar}/${accent}/${highlight} ${p.name}: ${p.fg} on ${p.bg} is ${c.toFixed(2)}, needs ${p.min}`);
              }
            }
          }
        });
      }
    }
  }
  it("a bad or missing definition falls back instead of breaking", () => {
    assert.equal(isCustomWire({ sidebar: "red" }), false);
    const def = buildCustomDef("cx", null);
    assert.ok(def.accent.startsWith("#"));
    assert.ok(deriveTheme({ id: "cx", finish: "matte", mode: "light", custom: { sidebar: "nope" } as never }).vars["--accent"]);
  });
  it("a custom theme can still take a person's own colour", () => {
    const custom = { sidebar: "#4A1D6B", accent: "#D6247A", highlight: "#F7B500", radius: 12, warm: false, light_sidebar: false, finish: "matte" as const };
    const r = deriveTheme({ id: "cx", accentHex: "#FFEB3B", finish: "matte", mode: "light", custom });
    assert.equal(r.adjusted, true);
    for (const p of readablePairs(r.vars)) assert.ok(contrast(p.fg, p.bg) >= p.min, p.name);
  });
  it("the same colours always give the same result", () => {
    const custom = { sidebar: "#4A1D6B", accent: "#D6247A", highlight: "#F7B500", radius: 12, warm: true, light_sidebar: false, finish: "glossy" as const };
    assert.deepEqual(deriveTheme({ id: "cx", finish: "glossy", mode: "dark", custom }).vars, deriveTheme({ id: "cx", finish: "glossy", mode: "dark", custom }).vars);
  });
});
