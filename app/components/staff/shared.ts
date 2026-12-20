import type { IdentityUser, Outlet, Property, Role } from "../../lib/api/types";

/** What every tab of a staff profile needs. */
export interface StaffCtx {
  user: IdentityUser;
  /** You may change this person: you hold `user.manage`, it is not you, and they have less access than you. */
  canEdit: boolean;
  isSelf: boolean;
  roles: Role[];
  outlets: Outlet[];
  properties: Property[];
  /** Reload the person (and tell the tabs to refresh). */
  reload: () => Promise<void>;
}
