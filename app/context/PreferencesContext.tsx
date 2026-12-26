"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";
import { NavPageId } from "../data/navData";

export type AppMode = "light" | "dark";
export type DensityMode = "comfortable" | "compact";
export type AccentStyle = "amber" | "emerald";
export type RadiusStyle = "crisp" | "rounded";
export type ToastPosition = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
export const TOAST_POSITIONS: ToastPosition[] = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"];

export interface AppPreferences {
  mode: AppMode;
  sidebarCollapsed: boolean;
  density: DensityMode;
  accentStyle: AccentStyle;
  radiusStyle: RadiusStyle;
  defaultPage: NavPageId;
  defaultDeviceName: string;
  /** Where small "Saved" and error messages appear on this device. */
  toastPosition: ToastPosition;
}

const DEFAULT_PREFS: AppPreferences = {
  mode: "light",
  sidebarCollapsed: false,
  density: "comfortable",
  accentStyle: "amber",
  radiusStyle: "crisp",
  defaultPage: "dashboard",
  defaultDeviceName: "Counter Terminal #1",
  toastPosition: "top-right",
};

const STORAGE_KEY = "dineflow_preferences_v1";
const PREFS_EVENT = "dineflow-prefs-change";

let cachedRaw: string | null = null;
let cachedPrefs: AppPreferences = DEFAULT_PREFS;

function subscribePrefs(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(PREFS_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(PREFS_EVENT, cb);
  };
}

function getPrefsSnapshot(): AppPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AppPreferences>;
        cachedPrefs = { ...DEFAULT_PREFS, ...parsed };
        if (!TOAST_POSITIONS.includes(cachedPrefs.toastPosition)) cachedPrefs = { ...cachedPrefs, toastPosition: DEFAULT_PREFS.toastPosition };
      } else {
        cachedPrefs = DEFAULT_PREFS;
      }
    }
  } catch {
    cachedPrefs = DEFAULT_PREFS;
  }
  return cachedPrefs;
}

const getServerPrefs = (): AppPreferences => DEFAULT_PREFS;

interface PreferencesContextValue {
  prefs: AppPreferences;
  updatePrefs: (patch: Partial<AppPreferences>) => void;
  toggleMode: () => void;
  toggleSidebar: () => void;
  resetPrefs: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | undefined>(
  undefined
);

export function PreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const prefs = useSyncExternalStore(
    subscribePrefs,
    getPrefsSnapshot,
    getServerPrefs
  );

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-mode", prefs.mode);
    root.setAttribute("data-bs-theme", prefs.mode);
    root.setAttribute("data-density", prefs.density);
    root.setAttribute("data-accent", prefs.accentStyle);
    root.setAttribute("data-radius", prefs.radiusStyle);
  }, [prefs.mode, prefs.density, prefs.accentStyle, prefs.radiusStyle]);

  const savePrefs = (next: AppPreferences) => {
    try {
      const serialized = JSON.stringify(next);
      localStorage.setItem(STORAGE_KEY, serialized);
      cachedRaw = serialized;
      cachedPrefs = next;
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new Event(PREFS_EVENT));
  };

  const updatePrefs = (patch: Partial<AppPreferences>) => {
    savePrefs({ ...getPrefsSnapshot(), ...patch });
  };

  const toggleMode = () => {
    const current = getPrefsSnapshot();
    savePrefs({ ...current, mode: current.mode === "light" ? "dark" : "light" });
  };

  const toggleSidebar = () => {
    const current = getPrefsSnapshot();
    savePrefs({ ...current, sidebarCollapsed: !current.sidebarCollapsed });
  };

  const resetPrefs = () => {
    savePrefs(DEFAULT_PREFS);
  };

  return (
    <PreferencesContext.Provider
      value={{ prefs, updatePrefs, toggleMode, toggleSidebar, resetPrefs }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error("usePreferences must be used within a PreferencesProvider");
  }
  return ctx;
}
