"use client";

import { useRouter } from "next/navigation";
import PermissionGuard from "./PermissionGuard";
import { PAGE_PATH } from "../../data/navData";

/** PermissionGuard for a whole page: "Go back" returns to the dashboard. */
export default function RouteGuard({
  anyOf,
  platformOnly,
  children,
}: {
  anyOf?: string[];
  platformOnly?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <PermissionGuard anyOf={anyOf} platformOnly={platformOnly} onFallback={() => router.replace(PAGE_PATH.dashboard)}>
      {children}
    </PermissionGuard>
  );
}
