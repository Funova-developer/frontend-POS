"use client";

import StaffHub from "../../../components/StaffHub";
import RouteGuard from "../../../components/ui/RouteGuard";
import { useSearch } from "../../../context/SearchContext";
import { PAGE_PERMS } from "../../../data/navData";

export default function StaffInvitationsPage() {
  const { query } = useSearch();
  return (
    <RouteGuard anyOf={PAGE_PERMS.users}>
      <StaffHub searchQuery={query} />
    </RouteGuard>
  );
}
