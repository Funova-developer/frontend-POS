"use client";

import CounterPos from "../../components/counter/CounterPos";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function PosPage() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.pos}>
      <CounterPos />
    </RouteGuard>
  );
}
