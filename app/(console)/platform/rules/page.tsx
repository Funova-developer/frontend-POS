"use client";

import SecurityAndAuditView from "../../../components/SecurityAndAuditView";
import RouteGuard from "../../../components/ui/RouteGuard";

export default function PlatformRulesPage() {
  return (
    <RouteGuard platformOnly>
      <SecurityAndAuditView initialTab="policies" />
    </RouteGuard>
  );
}
