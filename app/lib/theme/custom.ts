import { contrast, darkenUntil, isHex, lightenUntil, mix } from "./color.ts";
import type { Finish, ThemeDef } from "./catalog.ts";

/**
 * A theme the platform made is only a few colours. This turns them into a full theme definition and moves each colour,
 * if it must, until its text can be read. So a festival theme can use any bright colour and stay safe.
 */
export interface CustomThemeWire {
  sidebar: string;
  accent: string;
  highlight: string;
  radius: number;
  warm: boolean;
  light_sidebar: boolean;
  finish: Finish;
}

const WHITE = "#FFFFFF";
const FALLBACK: CustomThemeWire = { sidebar: "#0F1B2D", accent: "#1D5BD8", highlight: "#5B8DEF", radius: 10, warm: false, light_sidebar: false, finish: "matte" };

export const isCustomWire = (x: unknown): x is CustomThemeWire => {
  const c = x as CustomThemeWire | null;
  return !!c && typeof c === "object" && isHex(c.sidebar) && isHex(c.accent) && isHex(c.highlight);
};

export function buildCustomDef(id: string, wire: CustomThemeWire | null | undefined, name = "", blurb = "", goodFor = ""): ThemeDef {
  const c = isCustomWire(wire) ? wire : FALLBACK;
  const accent = c.accent.toUpperCase();
  const radius = Math.max(0, Math.min(24, Math.round(Number.isFinite(c.radius) ? c.radius : 10)));
  // The accent in a theme is the colour of buttons: it must carry white text.
  const accentSafe = darkenUntil(accent, [WHITE], 4.5).hex;
  const hero0 = accentSafe;
  const hero1 = mix(hero0, "#000000", 0.55);

  if (c.light_sidebar) {
    // A white menu. The colour the owner picked only tints it, so text stays dark and readable.
    const top = mix(c.sidebar, WHITE, 0.06);
    const bottom = mix(c.sidebar, WHITE, 0.03);
    return {
      id, name, blurb, goodFor, sidebar: [top, bottom], sidebarText: "#44403C", sidebarActive: "#1C1917",
      highlight: darkenUntil(c.highlight.toUpperCase(), [top], 3).hex, accent: accentSafe, hero: [hero0, hero1], radius,
      warm: c.warm, lightSidebar: true, finish: c.finish,
    };
  }
  // A dark menu: make it deep enough that white text has plenty of room, then work out the quieter text from it.
  let s0 = c.sidebar.toUpperCase();
  let guard = 0;
  while (contrast(WHITE, s0) < 9 && guard++ < 40) s0 = mix(s0, "#000000", 0.92);
  const s1 = mix(s0, "#000000", 0.62);
  const text = lightenUntil(mix(WHITE, s0, 0.72), s0, 4.5);
  return {
    id, name, blurb, goodFor, sidebar: [s0, s1], sidebarText: text, sidebarActive: WHITE,
    highlight: lightenUntil(c.highlight.toUpperCase(), s0, 3.2), accent: accentSafe, hero: [hero0, hero1], radius,
    warm: c.warm, lightSidebar: false, finish: c.finish,
  };
}
