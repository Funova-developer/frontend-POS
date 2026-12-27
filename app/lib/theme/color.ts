/**
 * Colour maths for themes: OKLCH (so "a little darker" looks the same for every hue) and the WCAG contrast ratio.
 * Pure functions, no browser needed, so they are tested with plain `node --test`.
 */
export type Oklch = { L: number; C: number; H: number };

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
};
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const rgbToHex = (rgb: number[]) =>
  "#" + rgb.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();

export const isHex = (s: unknown): s is string => typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s);

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. Body text needs 4.5, large text and icons 3. */
export function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function toOklch(hex: string): Oklch {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(a, B), H: Math.atan2(B, a) };
}

/** Colour from lightness, chroma and hue. If the colour is outside what a screen can show, chroma is reduced until it fits. */
export function fromOklch(L: number, C: number, H: number): string {
  let chroma = C;
  for (let i = 0; i < 40; i++) {
    const a = chroma * Math.cos(H);
    const b = chroma * Math.sin(H);
    const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
    const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
    const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
    const rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    if (rgb.every((v) => v >= -0.0005 && v <= 1.0005)) return rgbToHex(rgb.map(toGamma));
    chroma *= 0.93;
  }
  return rgbToHex([L, L, L].map(toGamma));
}

/** `p` of colour a over colour b, in sRGB (0 to 1). */
export function mix(a: string, b: string, p: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex(x.map((v, i) => v * p + y[i] * (1 - p)));
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex).map((v) => Math.round(v * 255));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** The colour darkened (lightness steps of 0.01) until `ink` on it reaches `min`. Returns the colour and whether it had to change. */
export function darkenUntil(hex: string, against: string[], min: number): { hex: string; changed: boolean } {
  const o = toOklch(hex);
  let L = o.L;
  let out = hex;
  let changed = false;
  while (against.some((bg) => contrast(out, bg) < min) && L > 0.18) {
    L -= 0.01;
    out = fromOklch(L, o.C, o.H);
    changed = true;
  }
  return { hex: out, changed };
}

/** The colour lightened until it reaches `min` against `bg` (for text on dark surfaces). */
export function lightenUntil(hex: string, bg: string, min: number): string {
  const o = toOklch(hex);
  let L = o.L;
  let out = hex;
  while (contrast(out, bg) < min && L < 0.97) {
    L += 0.01;
    out = fromOklch(L, o.C, o.H);
  }
  return out;
}
