"use client";

import { useOutletChoice } from "../../lib/useOutletChoice";
import PageHeader from "../PageHeader";
import Select from "../ui/Select";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";

/** A page about one outlet: the header, the outlet picker and what to show while there is no outlet. */
export default function OutletPage({ permissions, badge, title, subtitle, icon, children }: {
  permissions: string[]; badge: string; title: string; subtitle: string; icon: React.ReactNode; children: (outletId: string) => React.ReactNode;
}) {
  const { outlets, outletId, setOutletId, error, loading } = useOutletChoice(permissions);
  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader badge={badge} title={title} icon={icon} subtitle={subtitle} />
      {outlets.length > 1 && <div style={{ maxWidth: 320 }}><Select value={outletId} onValueChange={setOutletId} options={outlets.map((o) => ({ value: o.id, label: o.name }))} aria-label="Outlet" /></div>}
      {loading ? <LoadingState label="Opening..." /> : error ? <ErrorState message={error} /> : !outletId
        ? <div className="pos-surface p-3 p-md-4"><EmptyState title="No outlet to show" description="You are not set up for any outlet yet. Ask the owner." /></div>
        : <div key={outletId}>{children(outletId)}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: [T, string][]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="d-flex flex-wrap gap-2 mb-3" role="tablist">
      {tabs.map(([id, text]) => <button key={id} type="button" role="tab" aria-selected={value === id} className={`pos-pill ${value === id ? "active" : ""}`} onClick={() => onChange(id)}>{text}</button>)}
    </div>
  );
}
