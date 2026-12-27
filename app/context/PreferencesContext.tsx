"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { NavPageId } from "../data/navData";
import { API_BASE_URL, tokenStorage } from "../lib/apiClient";
import { applyThemeAttributes, ThemeId } from "../lib/themes";

export type AppMode = "light" | "dark";
export type DensityMode = "comfortable" | "compact";
export type AccentStyle = "amber" | "emerald";
export type RadiusStyle = "crisp" | "rounded";
export type ToastPosition = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
export const TOAST_POSITIONS: ToastPosition[] = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"];

export interface AppPreferences {
  mode: AppMode;
  themeId: ThemeId;
  customPrimary: string;
  customAccent: string;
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
  themeId: "green",
  customPrimary: "#104e3b",
  customAccent: "#16a34a",
  sidebarCollapsed: false,
  density: "comfortable",
  accentStyle: "amber",
  radiusStyle: "crisp",
  defaultPage: "dashboard",
  defaultDeviceName: "Counter Terminal #1",
  toastPosition: "top-right",
};

const STORAGE_KEY = "dineflow_preferences_v1";
const USER_THEME_PREFIX = "funova_user_theme_";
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
  resetTheme: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | undefined>(
  undefined
);

async function persistThemeToBackend(userId: string, next: AppPreferences) {
  const token = tokenStorage.getAccessToken();
  if (!token) return;
  try {
    await fetch(`${API_BASE_URL}/auth/preferences`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        user_id: userId,
        theme_id: next.themeId,
        color_mode: next.mode,
        custom_primary_color: next.customPrimary,
        custom_accent_color: next.customAccent,
        updated_at: new Date().toISOString(),
      }),
    });
  } catch {
    // Keep per-user localStorage cache if backend endpoint is unreachable or unavailable.
  }
}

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
  const activeUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    applyThemeAttributes(
      prefs.themeId,
      prefs.mode,
      prefs.customPrimary,
      prefs.customAccent
    );
    const root = document.documentElement;
    root.setAttribute("data-density", prefs.density);
    root.setAttribute("data-accent", prefs.accentStyle);
    root.setAttribute("data-radius", prefs.radiusStyle);
  }, [
    prefs.themeId,
    prefs.mode,
    prefs.customPrimary,
    prefs.customAccent,
    prefs.density,
    prefs.accentStyle,
    prefs.radiusStyle,
  ]);

  const savePrefs = useCallback((next: AppPreferences, syncBackend = true) => {
    try {
      const serialized = JSON.stringify(next);
      localStorage.setItem(STORAGE_KEY, serialized);
      if (activeUserIdRef.current) {
        localStorage.setItem(
          `${USER_THEME_PREFIX}${activeUserIdRef.current}`,
          JSON.stringify({
            themeId: next.themeId,
            mode: next.mode,
            customPrimary: next.customPrimary,
            customAccent: next.customAccent,
          })
        );
      }
      cachedRaw = serialized;
      cachedPrefs = next;
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new Event(PREFS_EVENT));
    if (syncBackend && activeUserIdRef.current) {
      void persistThemeToBackend(activeUserIdRef.current, next);
    }
  }, []);

  useEffect(() => {
    const onUserLoaded = async (ev: Event) => {
      const userId = (ev as CustomEvent<{ userId?: string }>).detail?.userId;
      if (!userId) return;
      activeUserIdRef.current = userId;

      // 1. Apply per-user cached theme immediately
      try {
        const userRaw = localStorage.getItem(`${USER_THEME_PREFIX}${userId}`);
        if (userRaw) {
          const parsed = JSON.parse(userRaw) as Partial<AppPreferences>;
          savePrefs({ ...getPrefsSnapshot(), ...parsed }, false);
        }
      } catch {
        // Ignore
      }

      // 2. Fetch backend preference if available (source of truth)
      const token = tokenStorage.getAccessToken();
      if (!token) return;
      try {
        const res = await fetch(`${API_BASE_URL}/auth/preferences`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          theme_id?: ThemeId;
          color_mode?: AppMode;
          custom_primary_color?: string;
          custom_accent_color?: string;
        };
        if (data?.theme_id || data?.color_mode) {
          savePrefs(
            {
              ...getPrefsSnapshot(),
              ...(data.theme_id ? { themeId: data.theme_id } : {}),
              ...(data.color_mode ? { mode: data.color_mode } : {}),
              ...(data.custom_primary_color ? { customPrimary: data.custom_primary_color } : {}),
              ...(data.custom_accent_color ? { customAccent: data.custom_accent_color } : {}),
            },
            false
          );
        }
      } catch {
        // Backend endpoint optional; local per-user storage persists across refresh/logout/login.
      }
    };

    window.addEventListener("funova:user-loaded", onUserLoaded);
    return () => window.removeEventListener("funova:user-loaded", onUserLoaded);
  }, [savePrefs]);

  const updatePrefs = (patch: Partial<AppPreferences>) => {
    savePrefs({ ...getPrefsSnapshot(), ...patch });
  };

  const toggleMode = () => {
    const current = getPrefsSnapshot();
    savePrefs({ ...current, mode: current.mode === "light" ? "dark" : "light" });
  };

  const toggleSidebar = () => {
    const current = getPrefsSnapshot();
    savePrefs({ ...current, sidebarCollapsed: !current.sidebarCollapsed }, false);
  };

  const resetPrefs = () => {
    savePrefs(DEFAULT_PREFS);
  };

  const resetTheme = () => {
    savePrefs({
      ...getPrefsSnapshot(),
      themeId: DEFAULT_PREFS.themeId,
      mode: DEFAULT_PREFS.mode,
      customPrimary: DEFAULT_PREFS.customPrimary,
      customAccent: DEFAULT_PREFS.customAccent,
    });
  };

  return (
    <PreferencesContext.Provider
      value={{
        prefs,
        updatePrefs,
        toggleMode,
        toggleSidebar,
        resetPrefs,
        resetTheme,
      }}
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
