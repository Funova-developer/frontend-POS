"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

interface SearchState {
  query: string;
  setQuery: (q: string) => void;
  /** True while a page that can be searched is open. */
  available: boolean;
  register: () => () => void;
}

const SearchContext = createContext<SearchState>({ query: "", setQuery: () => {}, available: false, register: () => () => {} });

/** The header search box. It only shows on pages that read it (lists of people, stock, invoices and so on). */
export function SearchProvider({ children }: { children: React.ReactNode }) {
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(0);
  const register = useCallback(() => {
    setCount((n) => n + 1);
    return () => setCount((n) => Math.max(0, n - 1));
  }, []);
  const value = useMemo(() => ({ query, setQuery, available: count > 0, register }), [query, count, register]);
  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>;
}

/** For a page that can be searched: reading it also tells the header to show the search box. */
export function useSearch() {
  const ctx = useContext(SearchContext);
  const { register } = ctx;
  useEffect(() => register(), [register]);
  return ctx;
}

/** For the shell: the same state, without counting as a searchable page. */
export function useSearchState() {
  return useContext(SearchContext);
}
