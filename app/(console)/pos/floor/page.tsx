"use client";

import PosCounterView from "../../../components/pos/PosCounterView";
import RouteGuard from "../../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../../data/navData";

/** Running orders, tables, QR orders, kitchen and approvals in one place: the older counter view, kept for work that is not billing. */
export default function PosFloorPage() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.pos}>
      <PosCounterView />
    </RouteGuard>
  );
}
