/**
 * The ready-made themes and fonts. The ids match the ones the server stores (core-api, packages/contracts/theme.ts): never rename one.
 * Colours here are the designed values; `deriveTheme` turns them into the page's colour variables and keeps every pair readable.
 */
export type ThemeId = "marine" | "haveli" | "chai" | "backwater" | "noir" | "gulmohar" | "lavender" | "himalaya";
export type FontId = "inter" | "jakarta" | "manrope" | "poppins" | "nunito" | "dmsans";
export type Finish = "matte" | "glossy";
export type Mode = "light" | "dark";

export interface ThemeDef {
  /** A ready-made id, or `c…` for a theme the platform made. */
  id: string;
  name: string;
  blurb: string;
  goodFor: string;
  /** Sidebar from top to bottom. */
  sidebar: [string, string];
  /** Menu text on the sidebar, and the text of the chosen item. */
  sidebarText: string;
  sidebarActive: string;
  /** The little bar and badges on the sidebar. */
  highlight: string;
  /** Buttons, links and the accent of the page (white text must read on it). */
  accent: string;
  /** The Today card on the dashboard, top-left to bottom-right. */
  hero: [string, string];
  /** Roundness of buttons, in px (cards are 4px rounder). */
  radius: number;
  /** Warm greys for text and borders instead of cool ones. */
  warm?: boolean;
  /** A white sidebar (the menu is then dark text on white). */
  lightSidebar?: boolean;
  /** A finish that suits the theme best (the owner can still change it). */
  finish: Finish;
}

export const THEME_DEFS: ThemeDef[] = [
  { id: "marine", name: "Marine", blurb: "Deep navy with one confident blue. Clear and trusted, the safe default.", goodFor: "Everyone, multi-outlet chains",
    sidebar: ["#0F1B2D", "#0A1424"], sidebarText: "#A9B4C6", sidebarActive: "#FFFFFF", highlight: "#5B8DEF", accent: "#1D5BD8", hero: ["#2A66E0", "#0F1B2D"], radius: 10, finish: "matte" },
  { id: "haveli", name: "Haveli", blurb: "Maroon and brass. Formal and festive.", goodFor: "Fine dining, heritage hotels, banquets",
    sidebar: ["#3B0A1E", "#240612"], sidebarText: "#E8D9DE", sidebarActive: "#F6E3B4", highlight: "#D4AF5F", accent: "#8E1B3A", hero: ["#9E2145", "#2A0814"], radius: 8, finish: "glossy" },
  { id: "chai", name: "Chai", blurb: "Espresso brown with a warm saffron edge. Friendly and appetising.", goodFor: "Cafes, bakeries, tea rooms",
    sidebar: ["#2A1A12", "#1E120C"], sidebarText: "#D8C9BE", sidebarActive: "#FFFFFF", highlight: "#F0A030", accent: "#C2410C", hero: ["#C6500F", "#4A2410"], radius: 12, warm: true, finish: "matte" },
  { id: "backwater", name: "Backwater", blurb: "Teal and sea-green with a glassy sheen. Calm and fresh.", goodFor: "Hotels, resorts, lounges",
    sidebar: ["#0B4A54", "#062B33"], sidebarText: "#BFDCE0", sidebarActive: "#FFFFFF", highlight: "#5EE0C5", accent: "#0E7490", hero: ["#167F90", "#062B33"], radius: 14, finish: "glossy" },
  { id: "noir", name: "Noir Brass", blurb: "Near-black with brass highlights. Quiet and expensive.", goodFor: "Bars, lounges, premium dining",
    sidebar: ["#15161A", "#0C0D10"], sidebarText: "#B7BAC2", sidebarActive: "#F4E7C5", highlight: "#D8B65C", accent: "#8A5A0B", hero: ["#2B2A28", "#0C0D10"], radius: 8, finish: "glossy" },
  { id: "gulmohar", name: "Gulmohar", blurb: "White sidebar with a bold red. Bright and fast.", goodFor: "Fast food, food courts, delivery-first outlets",
    sidebar: ["#FFFFFF", "#FFFFFF"], sidebarText: "#44403C", sidebarActive: "#1C1917", highlight: "#D92D3B", accent: "#D92D3B", hero: ["#DB2F3E", "#9E1B28"], radius: 12, warm: true, lightSidebar: true, finish: "matte" },
  { id: "lavender", name: "Lavender Stay", blurb: "Soft indigo-violet with a glossy finish. Modern boutique feel.", goodFor: "Boutique hotels, spas, design-led cafes",
    sidebar: ["#2E2A5E", "#1D1A40"], sidebarText: "#CFCBEE", sidebarActive: "#FFFFFF", highlight: "#B9A8FF", accent: "#5B45C9", hero: ["#6D56DB", "#1D1A40"], radius: 14, finish: "glossy" },
  { id: "himalaya", name: "Himalaya", blurb: "Pine and glacier grey. Relaxed and natural.", goodFor: "Hostels, camps, eco cafes",
    sidebar: ["#16282B", "#0F1D1F"], sidebarText: "#BCCFD1", sidebarActive: "#FFFFFF", highlight: "#9FD3B4", accent: "#2F6B4F", hero: ["#3C8160", "#12241F"], radius: 12, warm: true, finish: "matte" },
];

export const DEFAULT_THEME_ID: ThemeId = "marine";
export const THEME_IDS = THEME_DEFS.map((t) => t.id);
export const isThemeId = (s: unknown): s is ThemeId => typeof s === "string" && THEME_IDS.includes(s as ThemeId);
export const themeDef = (id: string): ThemeDef => THEME_DEFS.find((t) => t.id === id) ?? THEME_DEFS[0];

export interface FontDef { id: FontId; name: string; blurb: string; css: string; numbers: string }
/** `--font-*` variables are made by next/font in app/layout.tsx. Hindi falls back to Noto Sans Devanagari; money always uses Inter's even digits. */
export const FONT_DEFS: FontDef[] = [
  { id: "inter", name: "Inter", blurb: "Neutral and very readable on small counter screens.", css: 'var(--font-inter), var(--font-deva), system-ui, sans-serif', numbers: 'var(--font-inter), system-ui, sans-serif' },
  { id: "jakarta", name: "Plus Jakarta Sans", blurb: "Rounded and modern, a little warmer.", css: 'var(--font-jakarta), var(--font-deva), system-ui, sans-serif', numbers: 'var(--font-inter), system-ui, sans-serif' },
  { id: "manrope", name: "Manrope", blurb: "Clean and slightly geometric.", css: 'var(--font-manrope), var(--font-deva), system-ui, sans-serif', numbers: 'var(--font-inter), system-ui, sans-serif' },
  { id: "poppins", name: "Poppins", blurb: "Round and friendly, with a strong, sporty look.", css: 'var(--font-poppins), var(--font-deva), system-ui, sans-serif', numbers: 'var(--font-inter), system-ui, sans-serif' },
  { id: "nunito", name: "Nunito Sans", blurb: "Soft and calm, easy on the eyes in long shifts.", css: 'var(--font-nunito), var(--font-deva), system-ui, sans-serif', numbers: 'var(--font-inter), system-ui, sans-serif' },
  { id: "dmsans", name: "DM Sans", blurb: "Low-contrast and tidy, the console's earlier font.", css: 'var(--font-dmsans), var(--font-deva), system-ui, sans-serif', numbers: 'var(--font-inter), system-ui, sans-serif' },
];
export const DEFAULT_FONT_ID: FontId = "inter";
export const fontDef = (id: string): FontDef => FONT_DEFS.find((f) => f.id === id) ?? FONT_DEFS[0];

/** Ids a theme can have: a ready-made id or a custom one. The server decides what exists. */
export type ThemeKey = string;
