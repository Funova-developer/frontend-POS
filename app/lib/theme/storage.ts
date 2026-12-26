import type { Finish } from "./catalog";
import type { CustomThemeWire } from "./custom";

/**
 * The theme is kept on the device so the page paints in the right colours at once, before any network call.
 * The boot script in app/layout.tsx reads the same key, so keep the shape and key in step with it.
 */
export const THEME_STORAGE_KEY = "funova_theme_v1";
export const THEME_REFRESH_EVENT = "funova-theme-refresh";

export interface ThemeCache {
  /** Changes whenever the server's answer changes. */
  version: string;
  input: { id: string; accentHex: string | null; finish: Finish; fontId: string; custom?: CustomThemeWire | null };
  light: Record<string, string>;
  dark: Record<string, string>;
}

export function readThemeCache(): ThemeCache | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as ThemeCache;
    return c && c.light && c.dark && c.input ? c : null;
  } catch {
    return null;
  }
}

export function writeThemeCache(c: ThemeCache | null) {
  if (typeof window === "undefined") return;
  try {
    if (c) localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(c));
    else localStorage.removeItem(THEME_STORAGE_KEY);
  } catch {
    // Storage can be full or blocked; the theme then simply loads from the server every time.
  }
}

/** Runs in <head> before the first paint. Plain ES5 on purpose: it is inlined into every page. */
export const THEME_BOOT_SCRIPT = `(function(){try{var d=document.documentElement;var p=JSON.parse(localStorage.getItem('dineflow_preferences_v1')||'{}');var m=p.mode==='dark'?'dark':'light';d.setAttribute('data-mode',m);d.setAttribute('data-bs-theme',m);var t=JSON.parse(localStorage.getItem('${THEME_STORAGE_KEY}')||'null');if(!t||!t[m])return;var v=t[m];for(var k in v){d.style.setProperty(k,v[k]);}}catch(e){}})();`;
