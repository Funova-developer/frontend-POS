"use client";

import { Suspense } from "react";
import KitchenView from "../../components/KitchenView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.kitchen}>
      <Suspense fallback={null}>
        <KitchenView />
      </Suspense>
    </RouteGuard>
  );
}
