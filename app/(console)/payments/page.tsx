"use client";

import { Suspense } from "react";
import PaymentsView from "../../components/PaymentsView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS["payments"]}>
      <Suspense fallback={null}>
        <PaymentsView />
      </Suspense>
    </RouteGuard>
  );
}
