"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { usePreferences } from "./context/PreferencesContext";
import { PAGE_PATH } from "./data/navData";

/** "/" only decides where to go: the person's chosen landing page (the console checks sign-in). */
export default function Home() {
  const router = useRouter();
  const { prefs } = usePreferences();
  useEffect(() => {
    router.replace(PAGE_PATH[prefs.defaultPage] ?? PAGE_PATH.dashboard);
  }, [prefs.defaultPage, router]);
  return null;
}
