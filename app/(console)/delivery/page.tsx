"use client";

import { Suspense } from "react";
import DeliveryView from "../../components/DeliveryView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS["delivery"]}>
      <Suspense fallback={null}>
        <DeliveryView />
      </Suspense>
    </RouteGuard>
  );
}
