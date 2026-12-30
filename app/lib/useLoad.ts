"use client";

import { useCallback, useEffect, useEffectEvent, useState } from "react";

/**
 * Loads data again whenever `deps` change (their plain values are compared) or `reload` is called.
 * A late answer of an older request is thrown away.
 */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [version, setVersion] = useState(0);
  const key = `${version}:${JSON.stringify(deps)}`;
  const [got, setGot] = useState<{ key: string; data: T | null; error: string | null } | null>(null);
  const start = useEffectEvent(load);

  useEffect(() => {
    let live = true;
    start()
      .then((data) => { if (live) setGot({ key, data, error: null }); })
      .catch((e: unknown) => { if (live) setGot({ key, data: null, error: e instanceof Error ? e.message : "Could not load." }); });
    return () => { live = false; };
  }, [key]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const loading = got?.key !== key;
  return { data: got?.data ?? null, error: loading ? null : (got?.error ?? null), loading, reload };
}
