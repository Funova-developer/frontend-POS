"use client";

import OrganizationView from "../../components/OrganizationView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function OrganizationPage() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.organization}>
      <OrganizationView />
    </RouteGuard>
  );
}
