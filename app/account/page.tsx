"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import ProfileView from "../components/ProfileView";
import { useAuth } from "../context/AuthContext";

export default function AccountPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, logout } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading || !isAuthenticated) return null;

  return (
    <div className="container-fluid p-3 p-lg-4" style={{ maxWidth: 1200 }}>
      <ProfileView
        onSignOut={async () => {
          await logout();
          router.replace("/login");
        }}
      />
    </div>
  );
}
