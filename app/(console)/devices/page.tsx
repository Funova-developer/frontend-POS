"use client";

import DevicesView from "../../components/DevicesView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function DevicesPage() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.devices}>
      <DevicesView />
    </RouteGuard>
  );
}
