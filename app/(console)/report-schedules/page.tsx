"use client";

import { Suspense } from "react";
import SchedulesView from "../../components/SchedulesView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS["report-schedules"]}>
      <Suspense fallback={null}>
        <SchedulesView />
      </Suspense>
    </RouteGuard>
  );
}
