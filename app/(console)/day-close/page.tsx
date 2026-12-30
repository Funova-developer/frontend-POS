"use client";

import { Suspense } from "react";
import DayCloseView from "../../components/DayCloseView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS["day-close"]}>
      <Suspense fallback={null}>
        <DayCloseView />
      </Suspense>
    </RouteGuard>
  );
}
