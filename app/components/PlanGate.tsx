"use client";

import { useEffect, useState, type ReactNode } from "react";
import { coreRequest } from "../lib/coreApiClient";
import { useAuth } from "../context/AuthContext";
import { useOutletChoice } from "../lib/useOutletChoice";
import Select from "./ui/Select";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

export interface GateContext { outletId: string; outletName: string; featureOn: boolean }

/**
 * The part every outlet screen shares: pick the outlet, check that the plan of that outlet has the feature,
 * check that the person may open the screen, then show the content.
 * With `optional` the content is shown even when the feature is off (the screen then tells the person itself).
 */
export default function PlanGate({ permissions, feature, featureName, optional, children }: {
  permissions: string[]; feature?: string; featureName: string; optional?: boolean; children: (ctx: GateContext) => ReactNode;
}) {
  const { can } = useAuth();
  const { outlets, outletId, setOutletId, error, loading } = useOutletChoice(permissions);
  const [plan, setPlan] = useState<"checking" | "on" | "off" | "failed">("checking");
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!outletId || !feature) return;
    let live = true;
    const t = setTimeout(() => {
      setPlan("checking");
      coreRequest<{ features: Array<{ key: string; enabled: boolean }> }>("/features", { outletId })
        .then((r) => { if (live) setPlan(r.features.find((f) => f.key === feature)?.enabled ? "on" : "off"); })
        .catch(() => { if (live) setPlan("failed"); });
    }, 0);
    return () => { live = false; clearTimeout(t); };
  }, [outletId, feature, tries]);

  const allowed = !!outletId && permissions.some((p) => can(p, outletId));
  const outletName = outlets.find((o) => o.id === outletId)?.name ?? "";
  let body: ReactNode;
  if (loading || (outletId && feature && plan === "checking")) body = <LoadingState label="Checking your plan..." />;
  else if (error) body = <ErrorState message={error} />;
  else if (!outletId) body = <div className="pos-surface p-3 p-md-4"><EmptyState title="No outlet to show" description="You are not set up for any outlet yet. Ask the owner." /></div>;
  else if (!allowed) body = <div className="pos-surface p-3 p-md-4"><EmptyState title="You do not have access" description={`Ask the owner to give you the ${featureName} permission.`} /></div>;
  else if (feature && plan === "failed") body = <ErrorState message="Could not check your plan." onRetry={() => setTries((n) => n + 1)} />;
  else if (feature && plan === "off" && !optional) body = <div className="pos-surface p-3 p-md-4"><EmptyState title={`${featureName} is not switched on here`} description="It is not part of the plan for this outlet. Ask Funova to add it." /></div>;
  else body = <div key={outletId}>{children({ outletId, outletName, featureOn: !feature || plan === "on" })}</div>;

  return (
    <div className="d-flex flex-column gap-3">
      {outlets.length > 1 && <div style={{ maxWidth: 320 }}><Select value={outletId} onValueChange={setOutletId} options={outlets.map((o) => ({ value: o.id, label: o.name }))} /></div>}
      {body}
    </div>
  );
}
