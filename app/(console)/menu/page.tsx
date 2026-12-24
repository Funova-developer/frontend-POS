"use client";

import MenuView from "../../components/MenuView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.menu}>
      <MenuView />
    </RouteGuard>
  );
}
