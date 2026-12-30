"use client";

import { useCallback, useMemo, useState } from "react";
import { FaPlus } from "react-icons/fa";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { makeInvoicingApi, type Invoice } from "../lib/api/invoicingApi";
import Button from "./ui/Button";
import { COLOR } from "./cash/ui";
import { UnderTabs } from "./expenses/shared";
import PlanGate from "./PlanGate";
import ClientsTab from "./invoices/ClientsTab";
import InvoiceDetail from "./invoices/InvoiceDetail";
import InvoiceEditor from "./invoices/InvoiceEditor";
import InvoiceList from "./invoices/InvoiceList";
import RegistrationsTab from "./invoices/RegistrationsTab";

const TABS = ["invoices", "clients", "gst"] as const;
type Tab = (typeof TABS)[number];
const LABEL: Record<Tab, string> = { invoices: "Invoices", clients: "Clients", gst: "My GST details" };

/** Formal GST tax invoices for business clients: make, check, issue, collect payment, correct and send. */
export default function InvoicesView() {
  return (
    <div className="d-flex flex-column gap-3">
      <div>
        <h2 style={{ margin: 0, fontSize: 28, letterSpacing: "-0.02em", fontWeight: 800 }}>GST invoices</h2>
        <div style={{ marginTop: 2, fontSize: 14, color: COLOR.mute }}>Tax invoices for your business clients. Every invoice gets its own number that is never reused.</div>
      </div>
      <PlanGate permissions={["bill.view"]} featureName="GST invoices">{({ outletId }) => <Inner outletId={outletId} />}</PlanGate>
    </div>
  );
}

function Inner({ outletId }: { outletId: string }) {
  const { can } = useAuth();
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const api = useMemo(() => makeInvoicingApi(outletId), [outletId]);
  const [refresh, setRefresh] = useState(0);
  const [add, setAdd] = useState(0);
  const [editing, setEditing] = useState<Invoice | "new" | null>(null);
  const tabRaw = params.get("tab"); const tab: Tab = (TABS as readonly string[]).includes(tabRaw ?? "") ? (tabRaw as Tab) : "invoices";
  const open = params.get("inv");
  const go = useCallback((next: { tab?: Tab; inv?: string | null }) => {
    const sp = new URLSearchParams(params.toString());
    if (next.tab !== undefined) { if (next.tab === "invoices") sp.delete("tab"); else sp.set("tab", next.tab); sp.delete("inv"); }
    if (next.inv !== undefined) { if (next.inv) sp.set("inv", next.inv); else sp.delete("inv"); }
    const qs = sp.toString(); router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, pathname, router]);
  const bump = useCallback(() => setRefresh((n) => n + 1), []);

  const canCreate = can("bill.create", outletId);
  const canSettings = can("outlet.settings.manage", outletId);

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-end gap-3">
        <div className="flex-grow-1" style={{ minWidth: 260 }}><UnderTabs tabs={TABS.map((t) => ({ id: t, label: LABEL[t] }))} value={tab} onChange={(t) => go({ tab: t })} /></div>
        {tab === "invoices" && canCreate && <Button size="lg" leftIcon={<FaPlus />} onClick={() => setEditing("new")}>New invoice</Button>}
        {tab === "clients" && canCreate && <Button size="lg" leftIcon={<FaPlus />} onClick={() => setAdd((n) => n + 1)}>Add a client</Button>}
        {tab === "gst" && canSettings && <Button size="lg" leftIcon={<FaPlus />} onClick={() => setAdd((n) => n + 1)}>Add GST details</Button>}
      </div>
      {tab === "invoices" && <InvoiceList api={api} canCreate={canCreate} refreshKey={refresh} onOpen={(id) => go({ inv: id })} onNew={() => setEditing("new")} />}
      {tab === "clients" && <ClientsTab api={api} canEdit={canCreate} addSignal={add} />}
      {tab === "gst" && <RegistrationsTab api={api} canEdit={canSettings} addSignal={add} />}

      {editing && <InvoiceEditor api={api} outletId={outletId} invoice={editing === "new" ? null : editing} canCreateClient={canCreate} onClose={() => setEditing(null)}
        onSaved={(inv) => { setEditing(null); bump(); go({ inv: inv.id }); }} />}
      <InvoiceDetail key={open ?? "none"} api={api} outletId={outletId} id={editing ? null : open} onBack={() => { go({ inv: null }); bump(); }} onEdit={(inv) => setEditing(inv)} onOpen={(id) => go({ inv: id })} onChanged={bump} />
    </div>
  );
}
