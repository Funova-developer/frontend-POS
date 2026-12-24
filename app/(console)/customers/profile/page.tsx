"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import CustomerProfileView from "../../../components/CustomerProfileView";
import RouteGuard from "../../../components/ui/RouteGuard";
import { EmptyState } from "../../../components/ui/StateBoxes";
import { PAGE_PERMS } from "../../../data/navData";

/** One customer, by address /customers/profile?id=... (a fixed address, so the page can be prepared ahead). */
function Inner() {
  const id = useSearchParams().get("id");
  return id ? <CustomerProfileView id={id} /> : <EmptyState title="No customer chosen" description="Open a customer from the Customers list." />;
}

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.customers}>
      <Suspense fallback={null}>
        <Inner />
      </Suspense>
    </RouteGuard>
  );
}
