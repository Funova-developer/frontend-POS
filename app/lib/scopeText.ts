import type { ScopeType } from "./api/types";

/** Plain names for where a role applies. "Tenant" is an internal word, so we never show it. */
export const SCOPE_OPTIONS: { value: ScopeType; label: string; description: string }[] = [
  { value: "tenant", label: "Whole business", description: "Every property and outlet you own" },
  { value: "property", label: "One property", description: "A hotel, resort or camp, with all outlets inside it" },
  { value: "outlet", label: "One outlet", description: "A single restaurant, cafe or bar" },
];

export const SCOPE_LABEL: Record<string, string> = {
  tenant: "Whole business",
  property: "Property",
  outlet: "Outlet",
};
