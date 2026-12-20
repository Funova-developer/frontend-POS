"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import ForcedTwoStepSetupGate from "../../components/ForcedTwoStepSetupGate";
import { useAuth } from "../../context/AuthContext";

export default function TwoStepSetupGatePage() {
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

  return <ForcedTwoStepSetupGate onSuccess={() => router.replace("/")} />;
}
