"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import InvitesView from "../components/InvitesView";
import PermissionGuard from "../components/ui/PermissionGuard";
import { useAuth } from "../context/AuthContext";

export default function InvitesPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading || !isAuthenticated) return null;

  return (
    <div className="container-fluid p-3 p-lg-4" style={{ maxWidth: 1400 }}>
      <PermissionGuard anyOf={["user.view", "user.manage"]} onFallback={() => router.replace("/")}>
        <InvitesView />
      </PermissionGuard>
    </div>
  );
}
