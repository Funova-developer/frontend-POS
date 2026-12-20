"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import AuthViews from "../components/AuthViews";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace("/");
    }
  }, [isAuthenticated, isLoading, router]);

  return (
    <AuthViews
      screen="login"
      onSwitchScreen={(next) => {
        if (next === "forgot-password") router.push("/forgot-password");
        else if (next === "accept-invite") router.push("/accept-invite");
        else if (next === "terminal-pin") router.push("/terminal");
      }}
      onLoginSuccess={() => router.replace("/")}
    />
  );
}
