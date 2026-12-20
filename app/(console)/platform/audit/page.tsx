"use client";

import PlatformAuditView from "../../../components/PlatformAuditView";
import RouteGuard from "../../../components/ui/RouteGuard";


export default function PlatformAuditPage() {
  return (
    <RouteGuard platformOnly>
      <PlatformAuditView />
    </RouteGuard>
  );
}
