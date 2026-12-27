"use client";

import { Suspense } from "react";
import QrOrderingView from "../../components/QrOrderingView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS["qr-ordering"]}>
      <Suspense fallback={null}>
        <QrOrderingView />
      </Suspense>
    </RouteGuard>
  );
}
