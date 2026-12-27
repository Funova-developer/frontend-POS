"use client";

import { useCallback, useMemo, useState } from "react";
import { FaFileInvoiceDollar, FaIdCard, FaUsers } from "react-icons/fa";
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
const TAB_ICON: Record<Tab, React.ReactNode> = {
  invoices: <FaFileInvoiceDollar size={12} />,
  clients: <FaUsers size={12} />,
  gst: <FaIdCard size={12} />,
};

function InvoiceHeroIllustration() {
  return (
    <div
      className="rounded-circle d-flex align-items-center justify-content-center"
      style={{
        width: 76,
        height: 76,
        background: "radial-gradient(circle at 30% 30%, rgba(76, 199, 154, 0.25), rgba(16, 185, 129, 0.08))",
        border: "1px solid rgba(16, 185, 129, 0.2)",
      }}
      aria-hidden="true"
    >
      <svg width="44" height="44" viewBox="0 0 48 48" fill="none">
        <defs>
          <linearGradient id="fvInvGrad" x1="10" y1="6" x2="38" y2="42" gradientUnits="userSpaceOnUse">
            <stop stopColor="#2ecc8d" />
            <stop offset="1" stopColor="#0f6b4a" />
          </linearGradient>
        </defs>
        <path
          d="M12 6H30L38 14V40C38 41.1 37.1 42 36 42H12C10.9 42 10 41.1 10 40V8C10 6.9 10.9 6 12 6Z"
          fill="url(#fvInvGrad)"
        />
        <line x1="16" y1="20" x2="32" y2="20" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
        <line x1="16" y1="27" x2="28" y2="27" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
        <line x1="16" y1="34" x2="24" y2="34" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    </div>
  );
}

/** Formal GST tax invoices for business clients: make, check, issue, collect payment, correct and send. */
export default function InvoicesView() {
  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        variant="hero"
        badge="GST invoices"
        title="Tax invoices for your business clients"
        icon={<FaFileInvoiceDollar size={11} />}
        illustration={<InvoiceHeroIllustration />}
        subtitle="Make a GST invoice, check it, issue it, note the payments and send the PDF. Every invoice gets its own number that is never reused."
      />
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
            {TABS.map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} className={`pos-pill d-inline-flex align-items-center gap-2 ${tab === t ? "active" : ""}`} onClick={() => go({ tab: t })}>
                {TAB_ICON[t]}
                <span>{LABEL[t]}</span>
              </button>
            ))}
          </div>
          {tab === "invoices" && <InvoiceList api={api} canCreate={canCreate} refreshKey={refresh} onOpen={(id) => go({ inv: id })} onNew={() => setEditing("new")} />}
          {tab === "clients" && <ClientsTab api={api} canEdit={canCreate} />}
          {tab === "gst" && <RegistrationsTab api={api} canEdit={canSettings} />}
        </>
      )}
    </div>
  );
}
