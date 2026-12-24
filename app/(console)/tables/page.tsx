"use client";

import TablesView from "../../components/TablesView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.tables}>
      <TablesView />
    </RouteGuard>
  );
}
