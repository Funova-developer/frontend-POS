export type PresetThemeId = "green" | "blue" | "purple" | "orange" | "dark" | "indigo";
export type ThemeId = PresetThemeId | "custom";

export interface ThemeOption {
  id: PresetThemeId;
  name: string;
  subtitle: string;
  swatch: string;
  sidebarBg: string;
  accent: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: "green",
    name: "Green",
    subtitle: "Professional",
    swatch: "#16a34a",
    sidebarBg: "#0f4d3a",
    accent: "#104e3b",
  },
  {
    id: "blue",
    name: "Blue",
    subtitle: "Modern",
    swatch: "#38bdf8",
    sidebarBg: "#0f2d5c",
    accent: "#1d4ed8",
  },
  {
    id: "purple",
    name: "Purple",
    subtitle: "Elegant",
    swatch: "#9333ea",
    sidebarBg: "#3b1764",
    accent: "#7c3aed",
  },
  {
    id: "orange",
    name: "Orange",
    subtitle: "Vibrant",
    swatch: "#f97316",
    sidebarBg: "#5a220b",
    accent: "#ea580c",
  },
  {
    id: "dark",
    name: "Dark",
    subtitle: "Premium",
    swatch: "#1e293b",
    sidebarBg: "#0f172a",
    accent: "#334155",
  },
  {
    id: "indigo",
    name: "Indigo",
    subtitle: "Sleek",
    swatch: "#4f46e5",
    sidebarBg: "#1e1b4b",
    accent: "#4f46e5",
  },
];

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function darkenHex(hex: string, factor = 0.25): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const d = (n: number) => Math.max(0, Math.round(n * (1 - factor)));
  const toHex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${toHex(d(rgb.r))}${toHex(d(rgb.g))}${toHex(d(rgb.b))}`;
}

const CUSTOM_PROP_KEYS = [
  "--accent",
  "--accent-hover",
  "--accent-soft",
  "--btn-primary-bg",
  "--btn-primary-hover",
  "--bg-sidebar",
  "--sidebar-border",
  "--sidebar-active-bar",
  "--hero-gradient",
  "--hero-soft-bg",
  "--hero-soft-border",
  "--focus-ring",
  "--bs-primary",
];

export function applyThemeAttributes(
  themeId: ThemeId,
  mode: "light" | "dark",
  customPrimary?: string,
  customAccent?: string
) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("data-theme", themeId);
  root.setAttribute("data-mode", mode);
  root.setAttribute("data-bs-theme", mode);

  if (themeId === "custom" && customPrimary && customAccent) {
    const rgb = hexToRgb(customAccent) ?? { r: 16, g: 78, b: 59 };
    const sidebarBg = mode === "dark" ? darkenHex(customPrimary, 0.45) : darkenHex(customPrimary, 0.15);
    const hover = darkenHex(customAccent, 0.16);
    root.style.setProperty("--accent", customAccent);
    root.style.setProperty("--accent-hover", hover);
    root.style.setProperty("--accent-soft", `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14)`);
    root.style.setProperty("--btn-primary-bg", customPrimary);
    root.style.setProperty("--btn-primary-hover", darkenHex(customPrimary, 0.16));
    root.style.setProperty("--bg-sidebar", sidebarBg);
    root.style.setProperty("--sidebar-border", darkenHex(sidebarBg, 0.2));
    root.style.setProperty("--sidebar-active-bar", customAccent);
    root.style.setProperty("--hero-gradient", `linear-gradient(125deg, ${sidebarBg} 0%, ${customAccent} 55%, ${customPrimary} 100%)`);
    root.style.setProperty("--hero-soft-bg", `linear-gradient(125deg, rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14) 0%, var(--bg-surface) 55%, rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.08) 100%)`);
    root.style.setProperty("--hero-soft-border", `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.28)`);
    root.style.setProperty("--focus-ring", `0 0 0 3px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.35)`);
    root.style.setProperty("--bs-primary", customAccent);
  } else {
    for (const key of CUSTOM_PROP_KEYS) {
      root.style.removeProperty(key);
    }
  }
}
