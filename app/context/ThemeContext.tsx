"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "./AuthContext";
import { usePreferences } from "./PreferencesContext";
import { themeApi } from "../lib/api/themeApi";
import { DEFAULT_FONT_ID, DEFAULT_THEME_ID, isThemeId, type Finish, type FontId, type ThemeId } from "../lib/theme/catalog";
import { deriveTheme } from "../lib/theme/derive";
import { THEME_REFRESH_EVENT, readThemeCache, writeThemeCache, type ThemeCache } from "../lib/theme/storage";

interface ThemeContextValue {
  /** What is applied now (the default until the server answers). */
  current: { id: ThemeId; accentHex: string | null; finish: Finish; fontId: FontId };
  /** Ask the server again (after saving a choice, or when the active outlet changed). */
  refresh: () => void;
}

const FALLBACK = { id: DEFAULT_THEME_ID, accentHex: null, finish: "matte" as Finish, fontId: DEFAULT_FONT_ID };
const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function buildCache(version: string, input: ThemeCache["input"]): ThemeCache {
  return {
    version,
    input,
    light: deriveTheme({ ...input, mode: "light" }).vars,
    dark: deriveTheme({ ...input, mode: "dark" }).vars,
  };
}

let applied: string[] = [];
function apply(vars: Record<string, string>) {
  const style = document.documentElement.style;
  for (const k of applied) if (!(k in vars)) style.removeProperty(k);
  for (const [k, v] of Object.entries(vars)) style.setProperty(k, v);
  applied = Object.keys(vars);
}

/**
 * Keeps the colours and font of the whole app in step with the server's answer: paints from the saved copy at once,
 * asks the server in the background, and only repaints when something actually changed.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { prefs } = usePreferences();
  const [cache, setCache] = useState<ThemeCache | null>(() => readThemeCache());
  const [tick, setTick] = useState(0);
  const lastVersion = useRef<string | null>(cache?.version ?? null);

  const refresh = useCallback(() => setTick((n) => n + 1), []);

  // Ask the server: in the background, on sign-in, after a save, and when the person comes back to the tab.
  const realm = user?.realm === "platform" || user?.is_platform_admin ? "platform" : "tenant";
  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      writeThemeCache(null);
      lastVersion.current = null;
      const t = setTimeout(() => setCache(null), 0);
      return () => clearTimeout(t);
    }
    let alive = true;
    (async () => {
      try {
        let input: ThemeCache["input"];
        let version: string;
        if (realm === "platform") {
          const v = await themeApi.platform.view();
          const t = v.mine.is_set ? v.mine.theme_id : v.default_theme;
          input = { id: isThemeId(t) ? t : DEFAULT_THEME_ID, accentHex: v.mine.accent_hex, finish: v.mine.finish, fontId: v.default_font };
          version = JSON.stringify(input);
        } else {
          const e = await themeApi.effective("web");
          input = { id: isThemeId(e.theme_id) ? e.theme_id : DEFAULT_THEME_ID, accentHex: e.accent_hex, finish: e.finish, fontId: e.font_id };
          version = e.version;
        }
        if (!alive || version === lastVersion.current) return;
        const next = buildCache(version, input);
        lastVersion.current = version;
        writeThemeCache(next);
        setCache(next);
      } catch {
        // Offline or not allowed: keep what is on screen. A theme is never worth an error message.
      }
    })();
    return () => {
      alive = false;
    };
  }, [isLoading, isAuthenticated, realm, tick, user?.id]);

  useEffect(() => {
    const again = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", again);
    window.addEventListener(THEME_REFRESH_EVENT, refresh);
    return () => {
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener(THEME_REFRESH_EVENT, refresh);
    };
  }, [refresh]);

  // Paint. Light/Dark is the device's own choice and is applied here from the saved pair.
  useEffect(() => {
    const vars = cache ? cache[prefs.mode] : deriveTheme({ id: DEFAULT_THEME_ID, finish: "matte", mode: prefs.mode }).vars;
    apply(vars);
    document.documentElement.setAttribute("data-theme", cache?.input.id ?? DEFAULT_THEME_ID);
  }, [cache, prefs.mode]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      current: cache ? cache.input : FALLBACK,
      refresh,
    }),
    [cache, refresh],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within a ThemeProvider");
  return ctx;
}
