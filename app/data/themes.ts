export type ThemeMode = "light" | "dark";

export type ColorPaletteId =
  | "purple"
  | "blue"
  | "green"
  | "orange"
  | "pink"
  | "neutral"
  | "aurora";

export interface ThemePaletteOption {
  id: ColorPaletteId;
  label: string;
  lightName: string;
  darkName: string;
  description: string;
  fontLabel: string;
  lightSwatches: {
    bg: string;
    surface: string;
    accent: string;
    text: string;
  };
  darkSwatches: {
    bg: string;
    surface: string;
    accent: string;
    text: string;
  };
}

export const THEME_PALETTES: ThemePaletteOption[] = [
  {
    id: "purple",
    label: "Purple",
    lightName: "Indigo Console",
    darkName: "Indigo Night",
    description: "Modern SaaS · Crisp hierarchy & tabular clarity",
    fontLabel: "Inter",
    lightSwatches: {
      bg: "#F7F8FA",
      surface: "#FFFFFF",
      accent: "#5B5BD6",
      text: "#0F1222",
    },
    darkSwatches: {
      bg: "#0F111A",
      surface: "#181B29",
      accent: "#7C7CE8",
      text: "#F0F2FA",
    },
  },
  {
    id: "blue",
    label: "Blue",
    lightName: "Cobalt Pop",
    darkName: "Cobalt Deep",
    description: "Bold & Vibrant · High-energy counter contrast",
    fontLabel: "Sora",
    lightSwatches: {
      bg: "#F4F6FF",
      surface: "#FFFFFF",
      accent: "#2E4BFF",
      text: "#0B0F2B",
    },
    darkSwatches: {
      bg: "#0B1024",
      surface: "#141B38",
      accent: "#5A75FF",
      text: "#EEF1FF",
    },
  },
  {
    id: "green",
    label: "Green",
    lightName: "Porcelain",
    darkName: "Emerald Slate",
    description: "Minimal & Clean · Calm emerald focus",
    fontLabel: "DM Sans",
    lightSwatches: {
      bg: "#FBFBFA",
      surface: "#FFFFFF",
      accent: "#1F6F5C",
      text: "#161616",
    },
    darkSwatches: {
      bg: "#0E1412",
      surface: "#16201D",
      accent: "#34A88B",
      text: "#EDF5F2",
    },
  },
  {
    id: "orange",
    label: "Orange",
    lightName: "Linen & Bronze",
    darkName: "Graphite & Champagne",
    description: "Premium Hospitality · Warm bronze & champagne",
    fontLabel: "Plus Jakarta Sans / Manrope",
    lightSwatches: {
      bg: "#ECE9E3",
      surface: "#F8F6F2",
      accent: "#8A6D4B",
      text: "#2A2723",
    },
    darkSwatches: {
      bg: "#121315",
      surface: "#1B1C1F",
      accent: "#C8A96A",
      text: "#ECEAE4",
    },
  },
  {
    id: "pink",
    label: "Pink",
    lightName: "Rose Studio",
    darkName: "Midnight Magenta",
    description: "Dark Contemporary · Expressive magenta pop",
    fontLabel: "Outfit",
    lightSwatches: {
      bg: "#FDF7FA",
      surface: "#FFFFFF",
      accent: "#E11D74",
      text: "#26101B",
    },
    darkSwatches: {
      bg: "#0F0B24",
      surface: "#191338",
      accent: "#FF3E9A",
      text: "#F4F1FF",
    },
  },
  {
    id: "neutral",
    label: "Neutral / Gray",
    lightName: "Stone Minimal",
    darkName: "Monochrome",
    description: "Dark Minimal · Pure monochrome precision",
    fontLabel: "Inter",
    lightSwatches: {
      bg: "#F4F4F5",
      surface: "#FFFFFF",
      accent: "#18181B",
      text: "#111113",
    },
    darkSwatches: {
      bg: "#0A0A0A",
      surface: "#111111",
      accent: "#FFFFFF",
      text: "#EDEDED",
    },
  },
  {
    id: "aurora",
    label: "Aurora Glass",
    lightName: "Frosted Sky",
    darkName: "Aurora Glass",
    description: "Translucent Glass · Cyan-to-violet glow",
    fontLabel: "Manrope",
    lightSwatches: {
      bg: "#EDF4FF",
      surface: "#FFFFFF",
      accent: "#0284C7",
      text: "#0B1528",
    },
    darkSwatches: {
      bg: "#0B1020",
      surface: "#151E33",
      accent: "#7DD3FC",
      text: "#F1F5FF",
    },
  },
];

export interface QuickPreset {
  id: string;
  name: string;
  tag: string;
  mode: ThemeMode;
  palette: ColorPaletteId;
}

export const QUICK_PRESETS: QuickPreset[] = [
  {
    id: "indigo-console",
    name: "Indigo Console",
    tag: "Best Default Light",
    mode: "light",
    palette: "purple",
  },
  {
    id: "graphite-champagne",
    name: "Graphite & Champagne",
    tag: "Best Dark",
    mode: "dark",
    palette: "orange",
  },
  {
    id: "linen-bronze",
    name: "Linen & Bronze",
    tag: "Best Premium",
    mode: "light",
    palette: "orange",
  },
  {
    id: "porcelain",
    name: "Porcelain",
    tag: "Minimal Light",
    mode: "light",
    palette: "green",
  },
  {
    id: "cobalt-pop",
    name: "Cobalt Pop",
    tag: "Vibrant Light",
    mode: "light",
    palette: "blue",
  },
  {
    id: "monochrome",
    name: "Monochrome",
    tag: "Minimal Dark",
    mode: "dark",
    palette: "neutral",
  },
  {
    id: "aurora-glass",
    name: "Aurora Glass",
    tag: "Glass Dark",
    mode: "dark",
    palette: "aurora",
  },
  {
    id: "midnight-magenta",
    name: "Midnight Magenta",
    tag: "Contemporary Dark",
    mode: "dark",
    palette: "pink",
  },
];
