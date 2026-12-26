"use client";

import PlatformThemesView from "../../../components/theme/PlatformThemesView";
import RouteGuard from "../../../components/ui/RouteGuard";

export default function PlatformThemesPage() {
  return (
    <RouteGuard platformOnly>
      <PlatformThemesView />
    </RouteGuard>
  );
}
