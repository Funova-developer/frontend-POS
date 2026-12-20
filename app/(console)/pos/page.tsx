"use client";

import PosCounterView from "../../components/pos/PosCounterView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function PosPage() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.pos}>
      <PosCounterView />
    </RouteGuard>
  );
}
