import { coreRequest } from "../coreApiClient";
import type { Finish } from "../theme/catalog";
import type { CustomThemeWire } from "../theme/custom";

/**
 * Themes and fonts. Businesses choose from what we (the platform) switched on; we switch themes on or off, pick the default
 * theme and font, and choose our own look. See the Swagger section "Themes" for every rule.
 */

export type ThemeScope = "tenant" | "outlet" | "terminal" | "user";
export type ThemeSurface = "web" | "counter" | "captain";
export type ThemeSource = ThemeScope | "platform";

/** What this person sees right now. `version` changes whenever any part of it changes. */
export interface EffectiveTheme {
  theme_id: string;
  accent_hex: string | null;
  finish: Finish;
  font_id: string;
  source: ThemeSource;
  custom: CustomThemeWire | null;
  version: string;
}

export interface ThemeInfo {
  id: string;
  name: string;
  blurb: string;
  good_for: string;
  /** True for a theme the platform made (a festival look, say). */
  custom: boolean;
  def: CustomThemeWire | null;
  /** The last day it is available, if it has an end date. */
  ends_on: string | null;
  /** Recently switched on: show a "New" badge. */
  is_new: boolean;
}
export interface ThemeOptions {
  themes: ThemeInfo[];
  default_theme: string;
  new_count: number;
  font: { id: string; name: string };
  can: { business: boolean; personal: boolean; outlets: { id: string; name: string }[] };
  terminals: { device_id: string; name: string; kind: string | null; outlet_id: string }[];
}

export interface Assignment {
  scope: ThemeScope;
  scope_id: string | null;
  outlet_id: string | null;
  outlet_name: string | null;
  theme_id: string;
  accent_hex: string | null;
  finish: Finish;
  set_by_name: string | null;
  updated_at: string;
}

export interface AssignmentInput { scope: ThemeScope; scope_id?: string; theme_id: string; accent_hex?: string | null; finish: Finish }

export type ThemeStatus = "on" | "off" | "scheduled" | "ended";
export type Audience = "all" | "selected";
export interface PlatformTheme extends ThemeInfo {
  enabled: boolean;
  is_default: boolean;
  status: ThemeStatus;
  audience: Audience;
  /** How many businesses a limited theme is for (null for everybody). */
  audience_count: number | null;
  starts_on: string | null;
}
export interface PlatformThemes {
  default_theme: string;
  default_font: string;
  themes: PlatformTheme[];
  fonts: { id: string; name: string; blurb: string; is_default: boolean }[];
  mine: { theme_id: string; accent_hex: string | null; finish: Finish; is_set: boolean };
  custom_limit: number;
}
export interface ThemeAudience { mode: Audience; tenant_ids: string[] }
export interface CustomThemeInput {
  name: string;
  blurb?: string;
  good_for?: string;
  sidebar: string;
  accent: string;
  highlight: string;
  radius?: number;
  warm?: boolean;
  light_sidebar?: boolean;
  finish?: Finish;
  starts_on?: string | null;
  ends_on?: string | null;
  enabled?: boolean;
}

export interface TenantThemeRules {
  font_id: string | null;
  font_effective: string;
  themes: { theme_id: string; name: string; rule: boolean | null; platform_enabled: boolean; available: boolean }[];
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
  /** One outlet with all its counters, or the whole business, goes back to the level above. Personal looks are not touched. */
  reset(b: { scope: "outlet" | "tenant"; outlet_id?: string }) {
    return coreRequest<{ cleared: number }>("/themes/reset", { method: "POST", body: b });
  },

  platform: {
    view() { return coreRequest<PlatformThemes>("/platform/themes"); },
    setEnabled(themeId: string, enabled: boolean) {
      return coreRequest<PlatformThemes>("/platform/themes/catalog", { method: "PUT", body: { theme_id: themeId, enabled } });
    },
    setDefaults(b: { default_theme?: string; default_font?: string }) {
      return coreRequest<PlatformThemes>("/platform/themes/defaults", { method: "PUT", body: b });
    },
    setMine(b: { theme_id: string; accent_hex?: string | null; finish: Finish }) {
      return coreRequest<PlatformThemes>("/platform/themes/mine", { method: "PUT", body: b });
    },
    clearMine() { return coreRequest<PlatformThemes>("/platform/themes/mine", { method: "DELETE" }); },
    resetDefaults() { return coreRequest<PlatformThemes>("/platform/themes/reset-defaults", { method: "POST" }); },
    createCustom(b: CustomThemeInput) { return coreRequest<PlatformThemes>("/platform/themes/custom", { method: "POST", body: b }); },
    updateCustom(id: string, b: Partial<CustomThemeInput>) { return coreRequest<PlatformThemes>(`/platform/themes/custom/${id}`, { method: "PATCH", body: b }); },
    archiveCustom(id: string) { return coreRequest<PlatformThemes>(`/platform/themes/custom/${id}`, { method: "DELETE" }); },
    setSchedule(id: string, b: { starts_on?: string | null; ends_on?: string | null }) {
      return coreRequest<PlatformThemes>(`/platform/themes/${id}/schedule`, { method: "PUT", body: b });
    },
    audience(id: string) { return coreRequest<ThemeAudience>(`/platform/themes/${id}/audience`); },
    setAudience(id: string, b: { mode: Audience; tenant_ids?: string[]; add?: string[]; remove?: string[] }) {
      return coreRequest<ThemeAudience>(`/platform/themes/${id}/audience`, { method: "PUT", body: b });
    },
    tenantRules(tenantId: string) { return coreRequest<TenantThemeRules>(`/platform/themes/tenants/${tenantId}`); },
    setTenantRules(tenantId: string, b: { themes?: { theme_id: string; enabled: boolean }[]; font_id?: string | null }) {
      return coreRequest<TenantThemeRules>(`/platform/themes/tenants/${tenantId}`, { method: "PUT", body: b });
    },
    clearTenantRules(tenantId: string) { return coreRequest<TenantThemeRules>(`/platform/themes/tenants/${tenantId}`, { method: "DELETE" }); },
  },
};
