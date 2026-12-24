"use client";

import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { orgApi } from "./api/orgApi";
import { Outlet } from "./api/types";
import { ApiError } from "./apiClient";

const KEY = "funova_setup_outlet_id";

/**
 * The outlets this person may look at for one kind of work (menu, tables, settings), and the one chosen now.
 * Only outlets where the person holds `permission` are offered, so a manager of one outlet never sees the others.
 * The choice is remembered per browser tab session. `error` is set when nothing can be shown.
 */
export function useOutletChoice(permissions: string[]) {
  const { can } = useAuth();
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [outletId, setOutletIdState] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const key = permissions.join("|");

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const all = (await orgApi.listOutlets()).filter((o) => o.is_active !== false && o.status !== "inactive");
        const allowed = all.filter((o) => permissions.some((p) => can(p, o.id)));
        if (!live) return;
        setOutlets(allowed);
        let saved = "";
        try { saved = sessionStorage.getItem(KEY) ?? ""; } catch { /* storage can be blocked */ }
        setOutletIdState((cur) => cur || (allowed.some((o) => o.id === saved) ? saved : allowed[0]?.id || ""));
        setError(allowed.length === 0 ? "You do not have access to any outlet for this page." : null);
      } catch (e) {
        if (live) setError(e instanceof ApiError ? e.message : "Could not load your outlets.");
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, can]);

  const setOutletId = (id: string) => {
    setOutletIdState(id);
    try { sessionStorage.setItem(KEY, id); } catch { /* ignore */ }
  };
  return { outlets, outletId, setOutletId, error, loading };
}
