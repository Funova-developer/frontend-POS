"use client";

import { Suspense } from "react";
import InvoicesView from "../../components/InvoicesView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.invoices}>
      <Suspense fallback={null}>
        <InvoicesView />
      </Suspense>
    </RouteGuard>
  );
}
