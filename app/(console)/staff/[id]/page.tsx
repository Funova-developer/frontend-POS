"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import StaffProfile from "../../../components/staff/StaffProfile";
import RouteGuard from "../../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../../data/navData";

export default function StaffProfilePage() {
  const params = useParams<{ id: string }>();
  return (
    <RouteGuard anyOf={PAGE_PERMS.users}>
      <Suspense fallback={null}>
        <StaffProfile id={params.id} />
      </Suspense>
    </RouteGuard>
  );
}
