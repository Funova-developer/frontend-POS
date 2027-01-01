"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import type { AttendanceApi, Staff } from "../../lib/api/attendanceApi";
import { hiddenEmployees } from "../../lib/attendanceRank";
import { listAllUsers } from "../../lib/attendanceUsers";
import { errText } from "./shared";

export type RankView = { state: "loading" } | { state: "error"; message: string; retry: () => void } | { state: "ready"; hidden: ReadonlySet<string>; people: Staff[] };

/**
 * Which staff this person must not see: people with a login whose access is above his. Loaded once for the outlet, so every tab
 * can leave those people out (lists, counts, charts) and the page of one person can refuse to open.
 */
export function useRankView(api: AttendanceApi, refreshKey: number): RankView {
  const { user } = useAuth();
  const me = user?.id ?? null;
  const [view, setView] = useState<RankView>({ state: "loading" });
  const [again, setAgain] = useState(0);
  const retry = useCallback(() => setAgain((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const staff: Staff[] = [];
        for (let page = 1; page <= 30; page += 1) {
          const r = await api.staff({ status: "all", limit: 100, page });
          staff.push(...r.data);
          if (page >= r.meta.pages) break;
        }
        // Somebody who may not look at the people list (no access to it) sees no login holders but himself: the safe side.
        const visible = await listAllUsers({ status: "all", include_archived: true }).then((u) => new Set(u.map((x) => x.id))).catch(() => new Set<string>());
        if (live) { const hidden = hiddenEmployees(staff, visible, me); setView({ state: "ready", hidden, people: staff.filter((s) => !hidden.has(s.id)) }); }
      } catch (e) {
        if (live) setView({ state: "error", message: errText(e), retry });
      }
    })();
    return () => { live = false; };
  }, [api, me, refreshKey, again, retry]);

  return view;
}
