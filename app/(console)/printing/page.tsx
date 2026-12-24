"use client";

import PrintingView from "../../components/PrintingView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function PrintingPage() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.printing}>
      <PrintingView />
    </RouteGuard>
  );
}
