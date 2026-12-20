"use client";

import { Suspense } from "react";
import StaffHub from "../../components/StaffHub";
import RouteGuard from "../../components/ui/RouteGuard";
import { useSearch } from "../../context/SearchContext";
import { PAGE_PERMS } from "../../data/navData";

export default function StaffPage() {
  const { query } = useSearch();
  return (
    <RouteGuard anyOf={PAGE_PERMS.users}>
      <Suspense fallback={null}>
        <StaffHub searchQuery={query} />
      </Suspense>
    </RouteGuard>
  );
}
