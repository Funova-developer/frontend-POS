"use client";

import { Suspense } from "react";
import AccountingView from "../../components/AccountingView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS["accounting"]}>
      <Suspense fallback={null}>
        <AccountingView />
      </Suspense>
    </RouteGuard>
  );
}
