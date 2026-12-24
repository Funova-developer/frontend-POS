"use client";

import { Suspense } from "react";
import SyncView from "../../components/SyncView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.sync}>
      <Suspense fallback={null}>
        <SyncView />
      </Suspense>
    </RouteGuard>
  );
}
