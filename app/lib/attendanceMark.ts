/**
 * Who may a manager mark by hand?
 *  - a person with no login (no user_id) is always below a manager: yes;
 *  - a person with a login: only when the identity list shows them to this manager (the list hides everyone above him), and himself too (a person may mark his own day).
 * The list is the same one the Staff page uses, so "my level and below" means the same thing in both places.
 */
export function markableIds(people: { employee_id: string; user_id: string | null }[], visibleUserIds: ReadonlySet<string>, myUserId: string | null): Set<string> {
  const ok = new Set<string>();
  for (const p of people) {
    if (!p.user_id) { ok.add(p.employee_id); continue; }
    if (p.user_id === myUserId) { ok.add(p.employee_id); continue; }
    if (visibleUserIds.has(p.user_id)) ok.add(p.employee_id);
  }
  return ok;
}
