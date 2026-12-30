"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaPlus } from "react-icons/fa";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { makeExpenseApi, type Category, type ExpenseDetail } from "../lib/api/expenseApi";
import { useOutletChoice } from "../lib/useOutletChoice";
import CategoriesTab from "./expenses/CategoriesTab";
import ExpenseDetailDialog from "./expenses/ExpenseDetailDialog";
import ExpenseForm from "./expenses/ExpenseForm";
import HistoryDialog from "./expenses/HistoryDialog";
import { useToast } from "../context/ToastContext";
import ListTab from "./expenses/ListTab";
import SummaryTab from "./expenses/SummaryTab";
import { errText, UnderTabs } from "./expenses/shared";
import CashStrip from "./expenses/CashStrip";
import { Card, COLOR, errorStyle } from "./cash/ui";
import Button from "./ui/Button";
import Select from "./ui/Select";
import { EmptyState, ErrorState, LoadingState } from "./ui/StateBoxes";

const TABS = ["list", "summary", "categories"] as const;
type Tab = (typeof TABS)[number];
const LABEL: Record<Tab, string> = { list: "Expenses", summary: "Summary", categories: "Categories" };

/** What the outlet spends: write it down, attach the bill, see where the money goes. Cash expenses move the cash book by themselves. */
export default function ExpensesView() {
  const { outlets, outletId, setOutletId, error, loading } = useOutletChoice(["expense.view", "expense.create", "expense.category.manage"]);
  let body: React.ReactNode;
  if (loading) body = <LoadingState label="Opening expenses..." />;
  else if (error) body = <ErrorState message={error} />;
  else if (!outletId) body = <Card><EmptyState title="No outlet to show" description="You are not set up for any outlet yet. Ask the owner." /></Card>;
  else body = <Inner key={outletId} outletId={outletId} outletName={outlets.find((o) => o.id === outletId)?.name ?? "this outlet"} />;
  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex flex-wrap align-items-end justify-content-between gap-3">
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 28, letterSpacing: "-0.02em", fontWeight: 800 }}>Expenses</h2>
          <div style={{ marginTop: 2, fontSize: 14, color: COLOR.mute }}>What the outlet spends: write it down once, keep the bill, see where the money goes.</div>
        </div>
        {outlets.length > 1 && <div style={{ width: 260 }}><Select value={outletId} onValueChange={setOutletId} options={outlets.map((o) => ({ value: o.id, label: o.name }))} aria-label="Outlet" /></div>}
      </div>
      {body}
    </div>
  );
}

function Inner({ outletId, outletName }: { outletId: string; outletName: string }) {
  const { can } = useAuth();
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const api = useMemo(() => makeExpenseApi(outletId), [outletId]);
  const caps = {
    view: can("expense.view", outletId), create: can("expense.create", outletId), manage: can("expense.category.manage", outletId),
    business: can("expense.category.manage"), past: can("expense.past.edit", outletId), cash: can("cash.view", outletId),
  };
  const visible = TABS.filter((t) => (t === "categories" ? caps.manage || caps.view : t === "list" || t === "summary" ? caps.view : true));
  const raw = params.get("tab"); const tab: Tab = (visible as readonly string[]).includes(raw ?? "") ? (raw as Tab) : visible[0] ?? "list";
  const openId = params.get("open");

  const [refresh, setRefresh] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [catError, setCatError] = useState<string | null>(null);
  const toast = useToast();
  const [form, setForm] = useState<{ editing: ExpenseDetail | null } | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const editById = useCallback(async (id: string) => {
    try { const e = await api.get(id); if (!e.can.edit) { toast.info("This expense cannot be edited by you now. Open it to see why."); return; } setForm({ editing: e }); } catch (x) { toast.error(errText(x)); }
  }, [api, toast]);

  const loadCategories = useCallback(async () => {
    try { setCategories(await api.categories({})); setCatError(null); } catch (e) { setCatError(errText(e)); }
  }, [api]);
  useEffect(() => { const t = setTimeout(() => void loadCategories(), 0); return () => clearTimeout(t); }, [loadCategories, refresh]);

  const go = useCallback((next: { tab?: Tab; open?: string | null }) => {
    const sp = new URLSearchParams(params.toString());
    if (next.tab !== undefined) { if (next.tab === visible[0]) sp.delete("tab"); else sp.set("tab", next.tab); sp.delete("open"); }
    if (next.open !== undefined) { if (next.open) sp.set("open", next.open); else sp.delete("open"); }
    const qs = sp.toString(); router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, pathname, router, visible]);
  const changed = useCallback(() => setRefresh((n) => n + 1), []);

  return (
    <div className="d-flex flex-column gap-3">
      {caps.cash && <CashStrip outletId={outletId} refreshKey={refresh} />}
      <div className="d-flex flex-wrap align-items-end gap-3">
        <div className="flex-grow-1" style={{ minWidth: 260 }}><UnderTabs tabs={visible.map((t) => ({ id: t, label: LABEL[t] }))} value={tab} onChange={(t) => go({ tab: t })} /></div>
        {caps.create && <Button size="lg" leftIcon={<FaPlus />} onClick={() => setForm({ editing: null })}>New expense</Button>}
      </div>
      {catError && <div role="alert" style={errorStyle}>{catError}</div>}
      {tab === "list" && <ListTab api={api} outletName={outletName} refreshKey={refresh} categories={categories} canCreate={caps.create} onOpen={(id) => go({ open: id })} onEdit={(id) => void editById(id)} onHistory={setHistoryId} onNew={() => setForm({ editing: null })} />}
      {tab === "summary" && <SummaryTab api={api} refreshKey={refresh} />}
      {tab === "categories" && <CategoriesTab api={api} outletName={outletName} canManage={caps.manage} canBusiness={caps.business} canSeeAll={caps.business} refreshKey={refresh} onChanged={changed} />}

      <ExpenseDetailDialog api={api} id={openId} refreshKey={refresh} canCashView={caps.cash} onClose={() => go({ open: null })} onChanged={changed} onCorrect={(e) => setForm({ editing: e })} />
      <HistoryDialog api={api} id={historyId} onClose={() => setHistoryId(null)} />
      <ExpenseForm api={api} outletId={outletId} outletName={outletName} open={!!form} editing={form?.editing ?? null} onClose={() => setForm(null)}
        categories={categories} canManageCategories={caps.manage} canBusiness={caps.business} onCategoriesChanged={changed} canSeeCash={caps.cash} canBackdate={caps.past}
        onSaved={() => { if (form?.editing) go({ open: null }); setForm(null); changed(); }} />
    </div>
  );
}
