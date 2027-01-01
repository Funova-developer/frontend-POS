"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import StaffPage from "../../../../components/attendance/StaffPage";
import RouteGuard from "../../../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../../../data/navData";

export default function AttendanceStaffPage() {
  const params = useParams<{ id: string }>();
  return (
    <RouteGuard anyOf={PAGE_PERMS.attendance}>
      <Suspense fallback={null}>
        <StaffPage id={params.id} />
      </Suspense>
    </RouteGuard>
  );
}
