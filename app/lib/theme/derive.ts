import { contrast, darkenUntil, fromOklch, isHex, lightenUntil, mix, rgba, toOklch } from "./color.ts";
import { DEFAULT_FONT_ID, fontDef, themeDef, type Finish, type Mode, type ThemeDef } from "./catalog.ts";
import { buildCustomDef, isCustomWire, type CustomThemeWire } from "./custom.ts";

/**
 * Turns "this theme, this finish, light or dark, maybe an outlet's own colour" into the CSS variables the whole app already reads.
 * Pure and fast: it runs once when the theme changes, never per component. Every text/background pair it makes is checked by
 * theme.test.ts, so a theme (or a colour an owner types in) can never produce unreadable text.
 */
export interface ThemeInput {
  id: string;
  accentHex?: string | null;
  finish: Finish;
  mode: Mode;
  fontId?: string;
  /** The few colours of a theme the platform made (when `id` is one of them). */
  custom?: CustomThemeWire | null;
}
export interface DerivedTheme {
  vars: Record<string, string>;
  /** The colour actually used for buttons (the owner's colour, made darker if white text could not be read on it). */
  accentUsed: string;
  /** True when the owner's colour had to be made darker to stay readable. */
  adjusted: boolean;
}

const WHITE = "#FFFFFF";
const DARK_INK = "#07120E";
/** The less-bright of the page backgrounds that a link colour must read on. */
const LIGHT_PAGE_WORST = "#F1F2F4";

const inkOn = (bg: string) => (contrast(WHITE, bg) >= contrast(DARK_INK, bg) ? WHITE : DARK_INK);

function accentFor(def: ThemeDef, custom: string | null | undefined, mode: Mode): { accent: string; adjusted: boolean } {
  const wanted = isHex(custom) ? custom.toUpperCase() : def.accent;
  if (mode === "light") {
    const r = darkenUntil(wanted, [WHITE, LIGHT_PAGE_WORST], 4.5);
    return { accent: r.hex, adjusted: !!custom && r.changed };
  }
  return { accent: wanted, adjusted: false };
}

export function deriveTheme(input: ThemeInput): DerivedTheme {
  const def = isCustomWire(input.custom) ? buildCustomDef(input.id, input.custom) : themeDef(input.id);
  const dark = input.mode === "dark";
  const glossy = input.finish === "glossy";
  const custom = isHex(input.accentHex) ? input.accentHex.toUpperCase() : null;
  const { accent: accentLight, adjusted } = accentFor(def, custom, "light");
  const seed = accentLight;
  const hue = toOklch(seed).H;
  const font = fontDef(input.fontId ?? DEFAULT_FONT_ID);

  // ---- neutrals
  const warm = !!def.warm;
  // Dark mode is one neutral charcoal for every theme (the theme colour lives in the accent, buttons and menu bar, not in the page).
  const bgApp = dark ? "#121315" : mix(seed, warm ? "#F8F6F2" : "#F7F8FA", 0.022);
  const surface = dark ? "#1A1C1F" : WHITE;
  const surfaceMuted = dark ? "#232529" : mix(seed, warm ? "#F4F1EB" : "#F2F4F7", 0.05);
  const border = dark ? "#2E3136" : warm ? "#E6E0D6" : "#E2E6EC";
  const text = dark ? "#EEF1F5" : warm ? "#1C1917" : "#14181F";
  const textMuted = dark ? "#A3ADBA" : warm ? "#5F5850" : "#556070";

  // ---- the accent the page uses for buttons, links and focus
  let btn: string;
  let btnInk: string;
  let link: string;
  if (dark) {
    link = lightenUntil(accentLight, surface, 4.5);
    const o = toOklch(accentLight);
    btn = fromOklch(Math.max(o.L, 0.62), o.C, o.H);
    btnInk = inkOn(btn);
    if (contrast(btnInk, btn) < 4.5) {
      btn = fromOklch(0.7, o.C, o.H);
      btnInk = inkOn(btn);
    }
  } else {
    link = accentLight;
    btn = accentLight;
    btnInk = WHITE;
  }
  const btnHover = dark ? mix(btn, WHITE, 0.82) : mix(btn, "#000000", 0.84);
  const bo = toOklch(btn);
  const btnTop = fromOklch(Math.min(bo.L + 0.06, 0.95), bo.C, bo.H);

  // ---- the sidebar
  let sb: [string, string];
  let sbText: string;
  let sbActive: string;
  let bar: string;
  let lightSidebar = !!def.lightSidebar;
  if (custom && !def.lightSidebar) {
    sb = [fromOklch(0.24, Math.min(toOklch(accentLight).C, 0.07), hue), fromOklch(0.17, Math.min(toOklch(accentLight).C, 0.06), hue)];
    sbText = "#C9D1DD";
    sbActive = WHITE;
    bar = lightenUntil(accentLight, sb[0], 3.2);
  } else if (dark && def.lightSidebar) {
    lightSidebar = false;
    sb = ["#1B1C20", "#131417"];
    sbText = "#C9CDD4";
    sbActive = WHITE;
    bar = lightenUntil(custom ? accentLight : def.highlight, sb[0], 3.2);
  } else {
    sb = def.sidebar;
    sbText = def.sidebarText;
    sbActive = def.sidebarActive;
    bar = custom ? (lightSidebar ? accentLight : lightenUntil(accentLight, sb[0], 3.2)) : def.highlight;
    if (dark && !def.lightSidebar) sb = [mix(sb[0], "#000000", 0.78), mix(sb[1], "#000000", 0.78)];
  }
  if (dark) {
    // Same charcoal menu bar for every theme; keep the highlight bar readable on it.
    sb = ["#16171A", "#0E0F11"];
    bar = lightenUntil(bar, sb[0], 3.2);
  }
  const sbBorder = lightSidebar ? border : rgba("#FFFFFF", 0.08);
  const navHover = lightSidebar ? rgba(seed, 0.06) : rgba("#FFFFFF", 0.08);
  const navActive = lightSidebar ? rgba(seed, 0.1) : rgba("#FFFFFF", 0.14);
  const sidebarFill = glossy
    ? `linear-gradient(180deg, ${mix(sb[0], WHITE, lightSidebar ? 1 : 0.94)} 0%, ${sb[0]} 38%, ${sb[1]} 100%)`
    : sb[0];

  // ---- the "Today" hero card
  let hero: [string, string];
  if (custom) {
    const o = toOklch(accentLight);
    hero = [accentLight, fromOklch(Math.max(o.L - 0.2, 0.2), o.C * 0.85, o.H)];
  } else if (dark) {
    // On a dark page the card must still stand out: use the theme's highlight colour, deepened, when its own colours are too close to the page.
    const h0 = mix(def.hero[0], "#000000", 0.82);
    const start = contrast(h0, surface) >= 1.6 ? h0 : mix(def.highlight, "#000000", 0.4);
    hero = [start, mix(start, "#000000", 0.5)];
  } else {
    hero = def.hero;
  }
  const heroFill = glossy
    ? `radial-gradient(120% 90% at 0% 0%, rgba(255,255,255,0.22), rgba(255,255,255,0) 55%), linear-gradient(135deg, ${hero[0]}, ${hero[1]})`
    : `linear-gradient(135deg, ${hero[0]}, ${hero[1]})`;

  // Soft brand panels (icon tiles, chips, the chosen day) and the solid brand dots of the stepper.
  const brandSoft = dark ? mix(link, surface, 0.2) : mix(seed, WHITE, 0.12);
  const brandInk = dark ? lightenUntil(link, brandSoft, 4.5) : darkenUntil(seed, [brandSoft], 4.5).hex;

  const shadowBase = dark ? "rgba(0,0,0," : "rgba(16,24,40,";
  const sheen = glossy ? `, inset 0 1px 0 ${dark ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.9)"}` : "";

  const vars: Record<string, string> = {
    "--bg-app": bgApp,
    "--bg-surface": surface,
    "--bg-surface-muted": surfaceMuted,
    "--bg-table-head": surfaceMuted,
    "--bg-header": surface,
    "--header-text": text,
    "--header-muted": textMuted,
    "--header-input-bg": surfaceMuted,
    "--input-bg": dark ? "#0E0F11" : WHITE,
    "--text-primary": text,
    "--text-secondary": textMuted,
    "--border-color": border,

    "--bg-sidebar": sb[0],
    "--sidebar-fill": sidebarFill,
    "--text-sidebar": sbActive,
    "--text-sidebar-muted": sbText,
    "--sidebar-border": sbBorder,
    "--nav-hover-bg": navHover,
    "--nav-active-bg": navActive,
    "--nav-active-text": sbActive,
    "--nav-bar": bar,

    "--accent": link,
    "--accent-hover": dark ? mix(link, WHITE, 0.85) : mix(link, "#000000", 0.84),
    "--accent-soft": rgba(dark ? link : seed, dark ? 0.16 : 0.1),
    "--accent-contrast": dark ? btnInk : WHITE,
    "--accent-amber": link,
    "--accent-amber-hover": dark ? mix(link, WHITE, 0.85) : mix(link, "#000000", 0.84),
    "--btn-primary-bg": btn,
    "--btn-primary-hover": btnHover,
    "--btn-primary-text": btnInk,
    "--btn-primary-fill": glossy ? `linear-gradient(180deg, ${btnTop}, ${btn})` : btn,
    "--focus-ring": `0 0 0 3px ${rgba(dark ? link : seed, dark ? 0.45 : 0.35)}`,

    "--brand-soft": brandSoft,
    "--brand-ink": brandInk,
    "--brand-solid": btn,
    "--brand-on-solid": btnInk,

    "--hero-fill": heroFill,
    "--hero-from": hero[0],
    "--hero-to": hero[1],
    "--hero-text": WHITE,

    "--radius-btn": `${def.radius}px`,
    "--radius-card": `${def.radius + 4}px`,
    "--shadow-sm": `0 1px 2px ${shadowBase}0.06), 0 1px 3px ${shadowBase}0.07)${sheen}`,
    "--shadow-md": `0 12px 28px ${shadowBase}${dark ? "0.5" : "0.12"})`,
    "--font-active": font.css,
    "--font-numbers": font.numbers,
  };
  return { vars, accentUsed: accentLight, adjusted };
}

/** Every pair that carries text, with the lowest contrast we accept (4.5 normal text, 3 for large text and icons). Used by the tests and by the preview. */
export function readablePairs(v: Record<string, string>): { name: string; fg: string; bg: string; min: number }[] {
  const solid = (k: string) => v[k];
  return [
    { name: "body text on page", fg: solid("--text-primary"), bg: solid("--bg-app"), min: 4.5 },
    { name: "body text on card", fg: solid("--text-primary"), bg: solid("--bg-surface"), min: 4.5 },
    { name: "muted text on page", fg: solid("--text-secondary"), bg: solid("--bg-app"), min: 4.5 },
    { name: "muted text on card", fg: solid("--text-secondary"), bg: solid("--bg-surface"), min: 4.5 },
    { name: "muted text on soft panel", fg: solid("--text-secondary"), bg: solid("--bg-surface-muted"), min: 4.5 },
    { name: "link on page", fg: solid("--accent"), bg: solid("--bg-app"), min: 4.5 },
    { name: "link on card", fg: solid("--accent"), bg: solid("--bg-surface"), min: 4.5 },
    { name: "button text", fg: solid("--btn-primary-text"), bg: solid("--btn-primary-bg"), min: 4.5 },
    { name: "button text (hover)", fg: solid("--btn-primary-text"), bg: solid("--btn-primary-hover"), min: 4.5 },
    { name: "menu text", fg: solid("--text-sidebar-muted"), bg: solid("--bg-sidebar"), min: 4.5 },
    { name: "chosen menu text", fg: solid("--nav-active-text"), bg: solid("--bg-sidebar"), min: 4.5 },
    { name: "menu marker", fg: solid("--nav-bar"), bg: solid("--bg-sidebar"), min: 3 },
    { name: "text on soft brand panel", fg: solid("--brand-ink"), bg: solid("--brand-soft"), min: 4.5 },
    { name: "text on solid brand dot", fg: solid("--brand-on-solid"), bg: solid("--brand-solid"), min: 4.5 },
    { name: "text on hero card", fg: solid("--hero-text"), bg: solid("--hero-from"), min: 4.5 },
    { name: "text on hero card (dark end)", fg: solid("--hero-text"), bg: solid("--hero-to"), min: 4.5 },
  ];
}
