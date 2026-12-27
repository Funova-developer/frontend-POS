/**
 * Which branches (outlets) a person may switch between, and which one is open now. Plain functions so the rules can be tested.
 *  - Someone whose access covers the whole business (the owner) sees every branch.
 *  - Everyone else sees only the branches their roles reach (a general manager: the branches of the property; a cashier: one).
 */
export interface BranchLike { id: string; name: string; property_id?: string | null; property_name?: string }

export interface AccessLike { perms?: string[]; outlets?: Record<string, string[]> }

export function wholeBusiness(access: AccessLike | undefined | null): boolean {
  return Boolean(access?.perms && access.perms.length > 0);
}

/** The branches this person may open, in a steady order (property, then name). */
export function reachableBranches<T extends BranchLike>(all: T[], access: AccessLike | undefined | null): T[] {
  const ids = new Set(Object.keys(access?.outlets ?? {}));
  const mine = wholeBusiness(access) ? all : all.filter((b) => ids.has(b.id));
  return mine.slice().sort((a, b) => (a.property_name ?? "").localeCompare(b.property_name ?? "") || a.name.localeCompare(b.name));
}

/** The branch to open: the one remembered if still allowed, else the first. Empty when there is none. */
export function pickActive(branches: { id: string }[], remembered: string | null | undefined): string {
  if (remembered && branches.some((b) => b.id === remembered)) return remembered;
  return branches[0]?.id ?? "";
}

/** Branches grouped by property for the menu. A business with one property (or none) gets one group with no title. */
export function groupByProperty<T extends BranchLike>(branches: T[]): { title: string | null; items: T[] }[] {
  const names = new Set(branches.map((b) => b.property_name ?? ""));
  if (names.size <= 1) return branches.length ? [{ title: null, items: branches }] : [];
  const groups = new Map<string, T[]>();
  for (const b of branches) {
    const k = b.property_name || "Other branches";
    groups.set(k, [...(groups.get(k) ?? []), b]);
  }
  return [...groups.entries()].map(([title, items]) => ({ title, items }));
}

/** Matches the typed text against the branch and property names. */
export function filterBranches<T extends BranchLike>(branches: T[], text: string): T[] {
  const q = text.trim().toLowerCase();
  if (!q) return branches;
  return branches.filter((b) => `${b.name} ${b.property_name ?? ""}`.toLowerCase().includes(q));
}
