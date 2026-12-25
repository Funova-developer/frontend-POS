"use client";

import { Suspense } from "react";
import CashView from "../../components/CashView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.cash}>
      <Suspense fallback={null}>
        <CashView />
      </Suspense>
    </RouteGuard>
  );
}
