"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "./AuthContext";
import { usePreferences } from "./PreferencesContext";
import { themeApi } from "../lib/api/themeApi";
import { DEFAULT_FONT_ID, DEFAULT_THEME_ID, type Finish } from "../lib/theme/catalog";
import { isCustomWire, type CustomThemeWire } from "../lib/theme/custom";
import { PAGE_PERMS } from "../data/navData";
import { deriveTheme } from "../lib/theme/derive";
import { THEME_REFRESH_EVENT, readThemeCache, writeThemeCache, type ThemeCache } from "../lib/theme/storage";

interface ThemeContextValue {
  /** What is applied now (the default until the server answers). */
  current: { id: string; accentHex: string | null; finish: Finish; fontId: string; custom?: CustomThemeWire | null };
  /** Ask the server again (after saving a choice, or when the active outlet changed). */
  refresh: () => void;
  /** Themes switched on recently that this person has not opened Appearance to see yet (drives the small dot on the menu). */
  hasUnseenNew: boolean;
  /** Call when the person has seen the New themes. */
  markNewSeen: () => void;
}

const SEEN_KEY = "funova_theme_seen_v1";
const readSeen = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};

const FALLBACK = { id: DEFAULT_THEME_ID as string, accentHex: null, finish: "matte" as Finish, fontId: DEFAULT_FONT_ID as string, custom: null };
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
  const { user, isAuthenticated, isLoading, canAnywhere } = useAuth();
  const { prefs } = usePreferences();
  const [cache, setCache] = useState<ThemeCache | null>(() => readThemeCache());
  const [tick, setTick] = useState(0);
  const lastVersion = useRef<string | null>(cache?.version ?? null);
  const [newIds, setNewIds] = useState<string[]>([]);
  const [seen, setSeen] = useState<string[]>([]);
  const canSeeThemes = (PAGE_PERMS.appearance ?? []).some((p) => canAnywhere(p));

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
          const def = v.themes.find((x) => x.id === t);
          input = { id: def ? t : DEFAULT_THEME_ID, accentHex: v.mine.accent_hex, finish: v.mine.finish, fontId: v.default_font, custom: def?.def ?? null };
          version = JSON.stringify(input);
        } else {
          const e = await themeApi.effective("web");
          input = { id: e.theme_id, accentHex: e.accent_hex, finish: e.finish, fontId: e.font_id, custom: isCustomWire(e.custom) ? e.custom : null };
          version = e.version;
          if (canSeeThemes) {
            const o = await themeApi.options().catch(() => null);
            if (alive && o) {
              setSeen(readSeen());
              setNewIds(o.themes.filter((x) => x.is_new).map((x) => x.id));
            }
          }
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
  }, [isLoading, isAuthenticated, realm, tick, user?.id, canSeeThemes]);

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

  const markNewSeen = useCallback(() => {
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...readSeen(), ...newIds])].slice(-100)));
    } catch {
      // Not worth an error: the dot simply shows again next time.
    }
    setSeen((old) => [...new Set([...old, ...newIds])]);
  }, [newIds]);

  const hasUnseenNew = realm === "tenant" && newIds.some((id) => !seen.includes(id));
  const value = useMemo<ThemeContextValue>(
    () => ({
      current: cache ? cache.input : FALLBACK,
      refresh,
      hasUnseenNew,
      markNewSeen,
    }),
    [cache, refresh, hasUnseenNew, markNewSeen],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within a ThemeProvider");
  return ctx;
}
