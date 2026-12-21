"use client";

import { useRouter } from "next/navigation";
import ProfileView from "../../components/ProfileView";
import { useAuth } from "../../context/AuthContext";

export default function ProfilePage() {
  const router = useRouter();
  const { logout } = useAuth();
  return (
    <ProfileView
      onSignOut={async () => {
        await logout();
        router.replace("/login");
      }}
    />
  );
}
