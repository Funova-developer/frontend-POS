"use client";

import { Suspense } from "react";
import OffersView from "../../components/OffersView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.offers}>
      <Suspense fallback={null}>
        <OffersView />
      </Suspense>
    </RouteGuard>
  );
}
