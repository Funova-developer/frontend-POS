"use client";

import AppearanceView from "../../components/theme/AppearanceView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function AppearancePage() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.appearance}>
      <AppearanceView />
    </RouteGuard>
  );
}
