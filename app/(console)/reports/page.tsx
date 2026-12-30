"use client";

import { Suspense } from "react";
import ReportsView from "../../components/ReportsView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS["reports"]}>
      <Suspense fallback={null}>
        <ReportsView />
      </Suspense>
    </RouteGuard>
  );
}
