"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";
import {
  ColorPaletteId,
  THEME_PALETTES,
  ThemeMode,
  ThemePaletteOption,
} from "../data/themes";

interface ThemeContextValue {
  mode: ThemeMode;
  palette: ColorPaletteId;
  activePaletteMeta: ThemePaletteOption;
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
  setPalette: (palette: ColorPaletteId) => void;
  applyPreset: (mode: ThemeMode, palette: ColorPaletteId) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const STORAGE_MODE_KEY = "foodpilot-theme-mode";
const STORAGE_PALETTE_KEY = "foodpilot-theme-palette";
const THEME_EVENT = "foodpilot-theme-change";

function subscribeTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(THEME_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(THEME_EVENT, callback);
  };
}

function getModeSnapshot(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_MODE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Ignore storage errors
  }
  return "light";
}

function getPaletteSnapshot(): ColorPaletteId {
  try {
    const saved = localStorage.getItem(
      STORAGE_PALETTE_KEY
    ) as ColorPaletteId | null;
    if (saved && THEME_PALETTES.some((p) => p.id === saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return "purple";
}

const getServerMode = (): ThemeMode => "light";
const getServerPalette = (): ColorPaletteId => "purple";

function notifyThemeChange() {
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const mode = useSyncExternalStore(
    subscribeTheme,
    getModeSnapshot,
    getServerMode
  );
  const palette = useSyncExternalStore(
    subscribeTheme,
    getPaletteSnapshot,
    getServerPalette
  );

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-mode", mode);
    root.setAttribute("data-theme", palette);
    root.setAttribute("data-bs-theme", mode);
  }, [mode, palette]);

  const setMode = (nextMode: ThemeMode) => {
    try {
      localStorage.setItem(STORAGE_MODE_KEY, nextMode);
    } catch {
      // Ignore storage errors
    }
    notifyThemeChange();
  };

  const toggleMode = () => {
    setMode(mode === "light" ? "dark" : "light");
  };

  const setPalette = (nextPalette: ColorPaletteId) => {
    try {
      localStorage.setItem(STORAGE_PALETTE_KEY, nextPalette);
    } catch {
      // Ignore storage errors
    }
    notifyThemeChange();
  };

  const applyPreset = (nextMode: ThemeMode, nextPalette: ColorPaletteId) => {
    try {
      localStorage.setItem(STORAGE_MODE_KEY, nextMode);
      localStorage.setItem(STORAGE_PALETTE_KEY, nextPalette);
    } catch {
      // Ignore storage errors
    }
    notifyThemeChange();
  };

  const activePaletteMeta =
    THEME_PALETTES.find((p) => p.id === palette) ?? THEME_PALETTES[0];

  return (
    <ThemeContext.Provider
      value={{
        mode,
        palette,
        activePaletteMeta,
        setMode,
        toggleMode,
        setPalette,
        applyPreset,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
