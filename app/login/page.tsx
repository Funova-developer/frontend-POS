"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import AuthViews from "../components/AuthViews";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  // Where to go after signing in: the address the person came from, if it is one of our own pages.
  const goNext = () => {
    const next = new URLSearchParams(window.location.search).get("next");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
  };

  useEffect(() => {
    if (!isLoading && isAuthenticated) goNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, isLoading]);

  return (
    <AuthViews
      screen="login"
      onSwitchScreen={(next) => {
        if (next === "forgot-password") router.push("/forgot-password");
        else if (next === "accept-invite") router.push("/accept-invite");
        else if (next === "terminal-pin") router.push("/terminal");
      }}
      onLoginSuccess={goNext}
    />
  );
}
