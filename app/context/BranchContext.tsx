"use client";

import { usePathname } from "next/navigation";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import { orgApi } from "../lib/api/orgApi";
import type { Outlet } from "../lib/api/types";
import { outletStorage } from "../lib/coreApiClient";
import { pickActive, reachableBranches } from "../lib/branchChoice";

/** The key the setup pages (menu, tables, settings) read their outlet from, so they open on the branch chosen at the top. */
const SETUP_KEY = "funova_setup_outlet_id";
const ALL_KEY = "funova_scope_all";

/** Pages about people can look at every branch together. Pages that need one branch (counter, cash, menu) never do. */
export const pageSupportsAll = (pathname: string) => pathname === "/staff" || pathname.startsWith("/staff/invitations");

interface BranchContextValue {
  branches: Outlet[];
  activeId: string;
  active: Outlet | null;
  loading: boolean;
  /** True when there is more than one branch to choose from. */
  canSwitch: boolean;
  setActive: (id: string) => void;
  /** True on pages that can show every branch at once (the staff list). */
  supportsAll: boolean;
  /** True when "All outlets" is chosen and the page supports it. */
  allSelected: boolean;
  chooseAll: () => void;
}

const BranchContext = createContext<BranchContextValue | undefined>(undefined);

export function BranchProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const platform = user?.realm === "platform" || Boolean(user?.is_platform_admin);
  const [all, setAll] = useState<Outlet[] | null>(null);
  const [chosen, setChosen] = useState("");
  const pathname = usePathname();
  const [scopeAll, setScopeAll] = useState(() => {
    try { return sessionStorage.getItem(ALL_KEY) !== "0"; } catch { return true; }
  });
  const loading = isAuthenticated && !platform && all === null;

  useEffect(() => {
    if (!isAuthenticated || platform) return;
    let live = true;
    void (async () => {
      let list: Outlet[] = [];
      try {
        list = (await orgApi.listOutlets()).filter((o) => o.is_active !== false && o.status !== "inactive");
      } catch {
        // People who may not list outlets still have their own: show them by id.
        list = Object.keys(user?.access?.outlets ?? {}).map((id, i) => ({ id, name: i === 0 ? "My branch" : `Branch ${i + 1}` }));
      }
      if (live) setAll(list);
    })();
    return () => { live = false; };
  }, [isAuthenticated, platform, user?.access?.outlets]);

  const branches = useMemo(() => reachableBranches(all ?? [], user?.access), [all, user?.access]);

  // The branch in use: what the person picked, else what they used last time, else their default.
  const activeId = useMemo(() => {
    if (all === null) return "";
    let remembered: string | null = chosen || outletStorage.getOutletId();
    if (!chosen) { try { remembered = sessionStorage.getItem(SETUP_KEY) || remembered; } catch { /* storage can be blocked */ } }
    return pickActive(branches, remembered);
  }, [all, branches, chosen]);

  // Keep the rest of the app (core calls, setup pages) pointed at the same branch.
  useEffect(() => {
    if (!activeId) return;
    outletStorage.setOutletId(activeId);
    try { sessionStorage.setItem(SETUP_KEY, activeId); } catch { /* ignore */ }
  }, [activeId]);

  const setActive = useCallback((id: string) => {
    if (!branches.some((b) => b.id === id)) return;
    setChosen(id);
    setScopeAll(false);
    try { sessionStorage.setItem(ALL_KEY, "0"); } catch { /* ignore */ }
  }, [branches]);
  const chooseAll = useCallback(() => {
    setScopeAll(true);
    try { sessionStorage.setItem(ALL_KEY, "1"); } catch { /* ignore */ }
  }, []);
  const supportsAll = pageSupportsAll(pathname || "") && branches.length > 1;
  const allSelected = supportsAll && scopeAll;

  const value = useMemo<BranchContextValue>(() => ({
    branches, activeId, active: branches.find((b) => b.id === activeId) ?? null, loading, canSwitch: branches.length > 1, setActive, supportsAll, allSelected, chooseAll,
  }), [branches, activeId, loading, setActive, supportsAll, allSelected, chooseAll]);

  return <BranchContext.Provider value={value}>{children}</BranchContext.Provider>;
}

export function useBranch() {
  const ctx = useContext(BranchContext);
  if (!ctx) throw new Error("useBranch must be used within a BranchProvider");
  return ctx;
}
