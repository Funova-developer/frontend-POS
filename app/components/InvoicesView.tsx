"use client";

import { useCallback, useMemo, useState } from "react";
import { FaFileInvoiceDollar } from "react-icons/fa";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { makeInvoicingApi, type Invoice } from "../lib/api/invoicingApi";
import PageHeader from "./PageHeader";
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
      <PageHeader badge="GST invoices" title="Tax invoices for your business clients" icon={<FaFileInvoiceDollar />} subtitle="Make a GST invoice, check it, issue it, note the payments and send the PDF. Every invoice gets its own number that is never reused." />
      <PlanGate permissions={["bill.view"]} featureName="GST invoices">{({ outletId }) => <Inner outletId={outletId} />}</PlanGate>
    </div>
  );
}

function Inner({ outletId }: { outletId: string }) {
  const { can } = useAuth();
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const api = useMemo(() => makeInvoicingApi(outletId), [outletId]);
  const [refresh, setRefresh] = useState(0);
  const [editing, setEditing] = useState<Invoice | "new" | null>(null);
  const tabRaw = params.get("tab"); const tab: Tab = (TABS as readonly string[]).includes(tabRaw ?? "") ? (tabRaw as Tab) : "invoices";
  const open = params.get("inv");
  const go = useCallback((next: { tab?: Tab; inv?: string | null }) => {
    const sp = new URLSearchParams(params.toString());
    if (next.tab !== undefined) { if (next.tab === "invoices") sp.delete("tab"); else sp.set("tab", next.tab); sp.delete("inv"); }
    if (next.inv !== undefined) { if (next.inv) sp.set("inv", next.inv); else sp.delete("inv"); }
    const qs = sp.toString(); router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, pathname, router]);

  const canCreate = can("bill.create", outletId);
  const canSettings = can("outlet.settings.manage", outletId);

  return (
    <div className="pos-surface p-3 p-md-4">
      {editing ? (
        <InvoiceEditor api={api} invoice={editing === "new" ? null : editing} canCreateClient={canCreate} onBack={() => { const e = editing; setEditing(null); if (e === "new") go({ inv: null }); }} onSaved={(inv) => { setEditing(null); setRefresh((n) => n + 1); go({ tab: "invoices", inv: inv.id }); }} />
      ) : open ? (
        <InvoiceDetail key={open} api={api} outletId={outletId} id={open} onBack={() => { go({ inv: null }); setRefresh((n) => n + 1); }} onEdit={(inv) => setEditing(inv)} onOpen={(id) => go({ inv: id })} onChanged={() => setRefresh((n) => n + 1)} />
      ) : (
        <>
          <div className="d-flex flex-wrap gap-2 mb-3" role="tablist">
            {TABS.map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} className={`pos-pill ${tab === t ? "active" : ""}`} onClick={() => go({ tab: t })}>{LABEL[t]}</button>)}
          </div>
          {tab === "invoices" && <InvoiceList api={api} canCreate={canCreate} refreshKey={refresh} onOpen={(id) => go({ inv: id })} onNew={() => setEditing("new")} />}
          {tab === "clients" && <ClientsTab api={api} canEdit={canCreate} />}
          {tab === "gst" && <RegistrationsTab api={api} canEdit={canSettings} />}
        </>
      )}
    </div>
  );
}
