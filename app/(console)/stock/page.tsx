"use client";

import { Suspense } from "react";
import StockView from "../../components/StockView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.stock}>
      <Suspense fallback={null}>
        <StockView />
      </Suspense>
    </RouteGuard>
  );
}
