"use client";

import SettingsView from "../../components/SettingsView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function SettingsPage() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.settings}>
      <SettingsView />
    </RouteGuard>
  );
}
