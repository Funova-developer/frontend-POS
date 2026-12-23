"use client";

import PlatformBusinessesView from "../../../components/PlatformBusinessesView";
import RouteGuard from "../../../components/ui/RouteGuard";


export default function PlatformBusinessesPage() {
  return (
    <RouteGuard platformOnly>
      <PlatformBusinessesView />
    </RouteGuard>
  );
}
