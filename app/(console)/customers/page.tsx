"use client";

import CustomersView from "../../components/CustomersView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.customers}>
      <CustomersView />
    </RouteGuard>
  );
}
