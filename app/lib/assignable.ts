import type { Outlet, Property, Role, ScopeType } from "./api/types";

/** Roles you may give to somebody: you can only hand out what you hold yourself. An older server says nothing, so then all are shown. */
export const rolesYouCanGive = (roles: Role[]) => roles.filter((r) => r.can_assign !== false);

/** Back-office roles sign in with email, till roles with a counter PIN. Unknown (older server) counts as both. */
export const rolesForSignIn = (roles: Role[], kind: "pin" | "email") =>
  roles.filter((r) => (r.needs_email === undefined ? true : kind === "email" ? r.needs_email : !r.needs_email));

export interface ScopeChoices {
  /** The levels this role may be given at, by this viewer (in display order). */
  types: ScopeType[];
  properties: Property[];
  outlets: Outlet[];
}

/** Which levels, properties and outlets the server allows for this role. */
export function scopeChoices(role: Role | undefined, properties: Property[], outlets: Outlet[]): ScopeChoices {
  const a = role?.assignable;
  if (!a) return { types: ["tenant", "property", "outlet"], properties, outlets };
  const props = properties.filter((p) => a.property_ids.includes(p.id));
  const outs = outlets.filter((o) => a.outlet_ids.includes(o.id));
  const types: ScopeType[] = [];
  if (a.tenant) types.push("tenant");
  if (props.length) types.push("property");
  if (outs.length) types.push("outlet");
  return { types, properties: props, outlets: outs };
}
