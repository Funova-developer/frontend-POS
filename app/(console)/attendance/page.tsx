"use client";

import { Suspense } from "react";
import AttendanceView from "../../components/AttendanceView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.attendance}>
      <Suspense fallback={null}>
        <AttendanceView />
      </Suspense>
    </RouteGuard>
  );
}
