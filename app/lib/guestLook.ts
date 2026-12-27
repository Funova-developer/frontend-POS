import type { CSSProperties } from "react";

/** How the guest page looks. The outlet owner chooses it (Look studio); the guest page and the preview both read it through here. */
export type LookStyle = "glass" | "glossy" | "matte" | "classic";
export type LookMode = "light" | "dark" | "auto";
export type LookPalette = "forest" | "royal" | "sunset" | "ocean" | "berry" | "charcoal" | "custom";
export type LookLayout = "list" | "grid" | "cards";
export type LookCorners = "sharp" | "soft" | "round";

export type WelcomeStyle = "off" | "curtain" | "fade" | "zoom";
export type BannerTone = "accent" | "dark" | "light";
/** A banner or post at the top of the menu. `image_rev` is the version of its picture (null = no picture); it only comes from the server. */
export interface Banner { id: string; title: string | null; text: string | null; button_label: string | null; button_url: string | null; tone: BannerTone; image_rev?: string | null }

export interface GuestLook {
  style: LookStyle; mode: LookMode; palette: LookPalette; accent_color: string | null;
  background: "gradient" | "solid"; layout: LookLayout; corners: LookCorners;
  welcome_title: string | null; welcome_message: string | null; tagline: string | null; logo_url: string | null;
  show_logo: boolean; show_item_photos: boolean; show_diet_marks: boolean; show_popular: boolean; show_search: boolean; show_wait_time: boolean;
  default_language: "en" | "hi"; allow_language_switch: boolean;
  review_url: string | null; instagram_url: string | null; website_url: string | null;
  welcome_style: WelcomeStyle; welcome_seconds: number; banners: Banner[]; show_offers: boolean; offer_codes: string[];
  accent: string;
}

export const PALETTES: Array<{ id: Exclude<LookPalette, "custom">; name: string; accent: string; ink: string }> = [
  { id: "forest", name: "Forest", accent: "#1F7A4D", ink: "#0F2E21" },
  { id: "royal", name: "Royal", accent: "#3B4CCA", ink: "#141B4D" },
  { id: "sunset", name: "Sunset", accent: "#E4572E", ink: "#4A1D0E" },
  { id: "ocean", name: "Ocean", accent: "#0E7C86", ink: "#0A2F33" },
  { id: "berry", name: "Berry", accent: "#9B2C5F", ink: "#3A0F24" },
  { id: "charcoal", name: "Charcoal", accent: "#4B5563", ink: "#111827" },
];

export const DEFAULT_LOOK: GuestLook = {
  style: "glass", mode: "auto", palette: "forest", accent_color: null, background: "gradient", layout: "cards", corners: "round",
  welcome_title: null, welcome_message: null, tagline: null, logo_url: null,
  show_logo: true, show_item_photos: true, show_diet_marks: true, show_popular: true, show_search: true, show_wait_time: true,
  default_language: "en", allow_language_switch: true, review_url: null, instagram_url: null, website_url: null,
  welcome_style: "curtain", welcome_seconds: 3, banners: [], show_offers: true, offer_codes: [], accent: "#1F7A4D",
};

/** Ready-made looks the owner can start from. Each one only fills the look fields; the owner can still change anything after. */
export const LOOK_PRESETS: Array<{ id: string; name: string; hint: string; look: Partial<GuestLook> }> = [
  { id: "classic-cafe", name: "Warm cafe", hint: "Soft glass, sunset colours, big dish cards", look: { style: "glass", mode: "light", palette: "sunset", layout: "cards", corners: "round", background: "gradient" } },
  { id: "fine-dining", name: "Fine dining", hint: "Dark glossy, royal blue, clean list", look: { style: "glossy", mode: "dark", palette: "royal", layout: "list", corners: "soft", background: "gradient" } },
  { id: "fresh-veg", name: "Fresh and green", hint: "Light matte, forest green, two columns", look: { style: "matte", mode: "light", palette: "forest", layout: "grid", corners: "round", background: "solid" } },
  { id: "night-lounge", name: "Night lounge", hint: "Dark glass, berry, cards", look: { style: "glass", mode: "dark", palette: "berry", layout: "cards", corners: "round", background: "gradient" } },
  { id: "dhaba", name: "Dhaba and quick bites", hint: "Plain classic, big text, fast list", look: { style: "classic", mode: "light", palette: "sunset", layout: "list", corners: "sharp", background: "solid", show_item_photos: false } },
  { id: "beach", name: "Beach and camp", hint: "Glossy ocean, light, grid", look: { style: "glossy", mode: "light", palette: "ocean", layout: "grid", corners: "round", background: "gradient" } },
];

const RADIUS: Record<LookCorners, { card: string; chip: string; btn: string }> = {
  sharp: { card: "6px", chip: "6px", btn: "6px" },
  soft: { card: "14px", chip: "10px", btn: "12px" },
  round: { card: "22px", chip: "999px", btn: "16px" },
};

export const accentOf = (look: Pick<GuestLook, "palette" | "accent_color">): string =>
  look.palette === "custom" ? look.accent_color || DEFAULT_LOOK.accent : PALETTES.find((p) => p.id === look.palette)?.accent ?? DEFAULT_LOOK.accent;

const hexToRgb = (hex: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const n = m ? parseInt(m[1], 16) : 0x1f7a4d;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** Black or white text on top of the accent colour, whichever reads better. */
export const onAccent = (hex: string): string => {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? "#10151c" : "#ffffff";
};

/** The CSS variables the guest stylesheet reads. `dark` is the resolved mode (the page decides what "auto" means). */
export function lookVars(look: GuestLook, dark: boolean): CSSProperties {
  const accent = accentOf(look);
  const [r, g, b] = hexToRgb(accent);
  const rad = RADIUS[look.corners];
  return {
    "--g-accent": accent, "--g-accent-rgb": `${r}, ${g}, ${b}`, "--g-on-accent": onAccent(accent),
    "--g-r-card": rad.card, "--g-r-chip": rad.chip, "--g-r-btn": rad.btn,
    "--g-ink": dark ? "#f4f6f8" : "#14202b", "--g-ink-soft": dark ? "rgba(244,246,248,.68)" : "rgba(20,32,43,.64)",
  } as CSSProperties;
}

export const guestClass = (look: GuestLook, dark: boolean) =>
  `g-root g-style-${look.style} ${dark ? "g-dark" : "g-light"} g-bg-${look.background} g-layout-${look.layout}`;

/** A new banner id: the server wants 8 to 40 letters, digits or dashes. */
export const newBannerId = (): string => `b-${Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, "0")).join("")}`;
