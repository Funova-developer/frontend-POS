"use client";

import RolesView from "../../components/RolesView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function RolesPage() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.roles}>
      <RolesView />
    </RouteGuard>
  );
}
