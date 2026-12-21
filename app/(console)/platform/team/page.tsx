"use client";

import PlatformUsersView from "../../../components/PlatformUsersView";
import RouteGuard from "../../../components/ui/RouteGuard";
import { useSearch } from "../../../context/SearchContext";

export default function PlatformTeamPage() {
  const { query } = useSearch();
  return (
    <RouteGuard platformOnly>
      <PlatformUsersView searchQuery={query} />
    </RouteGuard>
  );
}
