"use client";

import SecurityAndAuditView from "../../components/SecurityAndAuditView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function SecurityPage() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.security}>
      <SecurityAndAuditView />
    </RouteGuard>
  );
}
