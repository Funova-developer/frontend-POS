"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import SecurityAndAuditView from "../../components/SecurityAndAuditView";
import PermissionGuard from "../../components/ui/PermissionGuard";
import { useAuth } from "../../context/AuthContext";

export default function SecuritySessionsPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/login");
  }, [isAuthenticated, isLoading, router]);

  if (isLoading || !isAuthenticated) return null;

  return (
    <div className="container-fluid p-3 p-lg-4" style={{ maxWidth: 1400 }}>
      <PermissionGuard anyOf={["session.view", "audit.view", "policy.manage"]} onFallback={() => router.replace("/")}>
        <SecurityAndAuditView initialTab="sessions" />
      </PermissionGuard>
    </div>
  );
}
