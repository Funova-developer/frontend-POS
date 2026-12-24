"use client";

import { useEffect, useState } from "react";
import { featuresApi } from "./api/crmApi";

/**
 * Which paid features this business has switched on (loyalty, coupons, ...). Asked once and kept,
 * because the plan does not change while someone is working. A failed ask means "unknown": screens
 * then show the feature as off instead of an error, and the server still refuses what is not allowed.
 */
let cache: Promise<Record<string, boolean>> | null = null;
const load = () => (cache ??= featuresApi.list()
  .then((r) => Object.fromEntries(r.features.map((f) => [f.key, f.enabled])))
  .catch(() => { cache = null; return {} as Record<string, boolean>; }));

export function useFeatures() {
  const [map, setMap] = useState<Record<string, boolean> | null>(null);
  useEffect(() => { let live = true; void load().then((m) => { if (live) setMap(m); }); return () => { live = false; }; }, []);
  return { ready: map !== null, on: (key: string) => !!map?.[key] };
}
