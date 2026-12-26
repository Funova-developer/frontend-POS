"use client";

import { useCallback, useEffect, useState } from "react";
import type { Paged } from "../../lib/api/crmApi";
import { ApiError } from "../../lib/apiClient";

/** `fetcher` must stay the same function between renders (wrap it in useCallback). */
export function usePaged<T>(fetcher: (page: number) => Promise<Paged<T>>) {
  const [page, setPage] = useState(1);
  const [res, setRes] = useState<Paged<T> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => { try { setRes(await fetcher(page)); setError(null); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load this list."); } }, [page, fetcher]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  return { page, setPage, res, error, load };
}
