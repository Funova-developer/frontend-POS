"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

/**
 * Keeps the open tab in the address (?tab=sessions) so refresh, back and shared links land on the same tab.
 * The default tab (the first one unless told otherwise) and is kept out of the address to keep links short.
 */
export function useTabParam<T extends string>(allowed: readonly T[], fallback?: T): [T, (next: T) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get("tab");
  const base = fallback ?? allowed[0];
  const current = (allowed as readonly string[]).includes(raw ?? "") ? (raw as T) : base;

  const setTab = useCallback(
    (next: T) => {
      const sp = new URLSearchParams(params.toString());
      if (next === base) sp.delete("tab");
      else sp.set("tab", next);
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [base, params, pathname, router]
  );

  return [current, setTab];
}
