"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import ForcedPasswordChangeGate from "../../components/ForcedPasswordChangeGate";
import { useAuth } from "../../context/AuthContext";

export default function ChangePasswordGatePage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading || !isAuthenticated) {
    return null;
  }

  return <ForcedPasswordChangeGate onSuccess={() => router.replace("/")} />;
}
