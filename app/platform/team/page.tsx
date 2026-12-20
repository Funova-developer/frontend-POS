"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import PlatformUsersView from "../../components/PlatformUsersView";
import PermissionGuard from "../../components/ui/PermissionGuard";
import { useAuth } from "../../context/AuthContext";

export default function PlatformTeamPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/login");
  }, [isAuthenticated, isLoading, router]);

  if (isLoading || !isAuthenticated) return null;

  return (
    <div className="container-fluid p-3 p-lg-4" style={{ maxWidth: 1400 }}>
      <PermissionGuard platformOnly onFallback={() => router.replace("/")}>
        <PlatformUsersView searchQuery="" />
      </PermissionGuard>
    </div>
  );
}
