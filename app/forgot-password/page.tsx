"use client";

import { useRouter } from "next/navigation";
import AuthViews from "../components/AuthViews";

export default function ForgotPasswordPage() {
  const router = useRouter();

  return (
    <AuthViews
      screen="forgot-password"
      onSwitchScreen={(next) => {
        if (next === "login") router.push("/login");
        else if (next === "accept-invite") router.push("/accept-invite");
        else if (next === "terminal-pin") router.push("/terminal");
      }}
      onLoginSuccess={() => router.replace("/")}
    />
  );
}
