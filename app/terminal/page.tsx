"use client";

import { useRouter } from "next/navigation";
import AuthViews from "../components/AuthViews";

export default function TerminalPage() {
  const router = useRouter();

  return (
    <AuthViews
      screen="terminal-pin"
      onSwitchScreen={(next) => {
        if (next === "login") router.push("/login");
        else if (next === "forgot-password") router.push("/forgot-password");
        else if (next === "accept-invite") router.push("/accept-invite");
      }}
      onLoginSuccess={() => router.replace("/")}
    />
  );
}
