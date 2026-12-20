"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import PosCounterView from "../components/pos/PosCounterView";
import { useAuth } from "../context/AuthContext";

export default function PosPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading || !isAuthenticated) return null;

  return (
    <div className="container-fluid p-3 p-lg-4" style={{ maxWidth: 1440 }}>
      <PosCounterView />
    </div>
  );
}
