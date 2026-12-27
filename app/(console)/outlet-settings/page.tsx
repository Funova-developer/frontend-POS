"use client";

import OutletSettingsView from "../../components/OutletSettingsView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS["outlet-settings"]}>
      <OutletSettingsView />
    </RouteGuard>
  );
}
