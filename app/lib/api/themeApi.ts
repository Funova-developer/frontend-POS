import { coreRequest } from "../coreApiClient";
import type { Finish, FontId, ThemeId } from "../theme/catalog";

/**
 * Themes and fonts. Businesses choose from what we (the platform) switched on; we switch themes on or off, pick the default
 * theme and font, and choose our own look. See the Swagger section "Themes" for every rule.
 */

export type ThemeScope = "tenant" | "outlet" | "terminal" | "user";
export type ThemeSurface = "web" | "counter" | "captain";
export type ThemeSource = ThemeScope | "platform";

/** What this person sees right now. `version` changes whenever any part of it changes. */
export interface EffectiveTheme {
  theme_id: ThemeId;
  accent_hex: string | null;
  finish: Finish;
  font_id: FontId;
  source: ThemeSource;
  version: string;
}

export interface ThemeInfo { id: ThemeId; name: string; blurb: string; good_for: string }
export interface ThemeOptions {
  themes: ThemeInfo[];
  default_theme: ThemeId;
  font: { id: FontId; name: string };
  can: { business: boolean; personal: boolean; outlets: { id: string; name: string }[] };
  terminals: { device_id: string; name: string; kind: string | null; outlet_id: string }[];
}

export interface Assignment {
  scope: ThemeScope;
  scope_id: string | null;
  outlet_id: string | null;
  outlet_name: string | null;
  theme_id: ThemeId;
  accent_hex: string | null;
  finish: Finish;
  set_by_name: string | null;
  updated_at: string;
}

export interface AssignmentInput { scope: ThemeScope; scope_id?: string; theme_id: ThemeId; accent_hex?: string | null; finish: Finish }

export interface PlatformThemes {
  default_theme: ThemeId;
  default_font: FontId;
  themes: (ThemeInfo & { enabled: boolean; is_default: boolean })[];
  fonts: { id: FontId; name: string; blurb: string; is_default: boolean }[];
  mine: { theme_id: ThemeId; accent_hex: string | null; finish: Finish; is_set: boolean };
}

export interface TenantThemeRules {
  font_id: FontId | null;
  font_effective: FontId;
  themes: { theme_id: ThemeId; name: string; rule: boolean | null; platform_enabled: boolean; available: boolean }[];
}

export const themeApi = {
  effective(surface: ThemeSurface = "web", terminalId?: string, outletId?: string | null) {
    return coreRequest<EffectiveTheme>("/themes/effective", { query: { surface, terminal_id: terminalId }, outletId });
  },
  options() { return coreRequest<ThemeOptions>("/themes/options"); },
  async assignments(outletId?: string) {
    const r = await coreRequest<{ data: Assignment[] }>("/themes/assignments", { query: { outlet_id: outletId } });
    return r.data;
  },
  assign(body: AssignmentInput) { return coreRequest<Assignment>("/themes/assignments", { method: "PUT", body }); },
  clear(scope: ThemeScope, scopeId?: string) {
    return coreRequest<{ removed: boolean }>("/themes/assignments", { method: "DELETE", query: { scope, scope_id: scopeId } });
  },

  platform: {
    view() { return coreRequest<PlatformThemes>("/platform/themes"); },
    setEnabled(themeId: ThemeId, enabled: boolean) {
      return coreRequest<PlatformThemes>("/platform/themes/catalog", { method: "PUT", body: { theme_id: themeId, enabled } });
    },
    setDefaults(b: { default_theme?: ThemeId; default_font?: FontId }) {
      return coreRequest<PlatformThemes>("/platform/themes/defaults", { method: "PUT", body: b });
    },
    setMine(b: { theme_id: ThemeId; accent_hex?: string | null; finish: Finish }) {
      return coreRequest<PlatformThemes>("/platform/themes/mine", { method: "PUT", body: b });
    },
    tenantRules(tenantId: string) { return coreRequest<TenantThemeRules>(`/platform/themes/tenants/${tenantId}`); },
    setTenantRules(tenantId: string, b: { themes?: { theme_id: ThemeId; enabled: boolean }[]; font_id?: FontId | null }) {
      return coreRequest<TenantThemeRules>(`/platform/themes/tenants/${tenantId}`, { method: "PUT", body: b });
    },
    clearTenantRules(tenantId: string) { return coreRequest<TenantThemeRules>(`/platform/themes/tenants/${tenantId}`, { method: "DELETE" }); },
  },
};
