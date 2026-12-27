"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { orgApi } from "./api/orgApi";
import type { Outlet } from "./api/types";

let cache: { at: number; list: Promise<Outlet[]> } | null = null;
/** The active outlets, fetched once for a while so the Offers tabs and forms do not each ask. */
const loadOutlets = (): Promise<Outlet[]> => {
  if (!cache || Date.now() - cache.at > 30_000) {
    const list = orgApi.listOutlets().then((all) => all.filter((o) => o.is_active !== false && o.status !== "inactive"));
    cache = { at: Date.now(), list };
    list.catch(() => { cache = null; });
  }
  return cache.list;
};

/**
 * The outlets for the Offers screens, for one permission (`coupon.manage` or `loyalty.manage`).
 *  all        every active outlet of the business
 *  mine       the outlets where the person holds the permission (all of them for the owner)
 *  everywhere the permission is held for the whole business (so a thing for "every outlet" may be made and changed)
 *  names      outlet id to name
 */
export function useOfferOutlets(permission: string) {
  const { can } = useAuth();
  const [all, setAll] = useState<Outlet[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    loadOutlets().then((l) => { if (live) setAll(l); }).catch(() => { if (live) setAll([]); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, []);
  const everywhere = can(permission);
  const mine = useMemo(() => all.filter((o) => can(permission, o.id)), [all, can, permission]);
  const names = useMemo(() => Object.fromEntries(all.map((o) => [o.id, o.name])) as Record<string, string>, [all]);
  return { all, mine, everywhere, names, loading };
}
