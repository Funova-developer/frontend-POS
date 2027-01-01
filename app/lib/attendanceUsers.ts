import { usersApi } from "./api/usersApi";
import type { IdentityUser } from "./api/types";

/** Every page of a people list (the server gives at most 100 in one go). */
export async function listAllUsers(query: Parameters<typeof usersApi.listUsers>[0], maxPages = 20): Promise<IdentityUser[]> {
  const out: IdentityUser[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const r = await usersApi.listUsers({ ...query, page, limit: 100 });
    const rows = Array.isArray(r) ? r : r.data ?? r.items ?? [];
    out.push(...rows);
    const pages = Array.isArray(r) ? 1 : r.total_pages ?? r.meta?.pages ?? (rows.length === 100 ? page + 1 : page);
    if (page >= pages || rows.length === 0) break;
  }
  return out;
}
