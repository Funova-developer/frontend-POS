"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaPlus, FaReceipt } from "react-icons/fa";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { makeExpenseApi, type Category, type ExpenseDetail } from "../lib/api/expenseApi";
import { useOutletChoice } from "../lib/useOutletChoice";
import CategoriesTab from "./expenses/CategoriesTab";
import ExpenseDetailDialog from "./expenses/ExpenseDetailDialog";
import ExpenseForm from "./expenses/ExpenseForm";
import ListTab from "./expenses/ListTab";
import SummaryTab from "./expenses/SummaryTab";
import { errText } from "./expenses/shared";
import CashStrip from "./expenses/CashStrip";
import { Card, Chip, COLOR, errorStyle, Tab } from "./cash/ui";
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
          <div style={{ marginBottom: 6 }}><Chip tone="blue" size="md"><FaReceipt size={11} />Expenses</Chip></div>
          <h2 style={{ margin: 0, fontSize: 28, letterSpacing: "-0.02em", fontWeight: 700 }}>What the outlet spends</h2>
          <div style={{ marginTop: 2, fontSize: 14, color: COLOR.mute, maxWidth: 720 }}>Gas, vegetables, rent, salary. Write it down once, add the bill, and see where the money goes. Nothing is ever deleted: a mistake is corrected and the old version stays in the history.</div>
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
  const [form, setForm] = useState<{ editing: ExpenseDetail | null } | null>(null);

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
      <div className="d-flex flex-wrap align-items-center gap-2">
        <div className="d-flex flex-wrap gap-2 flex-grow-1" role="tablist">
          {visible.map((t) => <Tab big key={t} on={tab === t} onClick={() => go({ tab: t })}>{LABEL[t]}</Tab>)}
        </div>
        {caps.create && <Button leftIcon={<FaPlus />} onClick={() => setForm({ editing: null })}>New expense</Button>}
      </div>
      {catError && <div role="alert" style={errorStyle}>{catError}</div>}
      {tab === "list" && <ListTab api={api} refreshKey={refresh} categories={categories} canCreate={caps.create} onOpen={(id) => go({ open: id })} onNew={() => setForm({ editing: null })} />}
      {tab === "summary" && <SummaryTab api={api} refreshKey={refresh} />}
      {tab === "categories" && <CategoriesTab api={api} outletName={outletName} canManage={caps.manage} canBusiness={caps.business} canSeeAll={caps.business} refreshKey={refresh} onChanged={changed} />}

      <ExpenseDetailDialog api={api} id={openId} canCashView={caps.cash} onClose={() => go({ open: null })} onChanged={changed} onCorrect={(e) => setForm({ editing: e })} />
      <ExpenseForm api={api} outletId={outletId} outletName={outletName} open={!!form} editing={form?.editing ?? null} onClose={() => setForm(null)}
        categories={categories} canManageCategories={caps.manage} canBusiness={caps.business} onCategoriesChanged={changed} canSeeCash={caps.cash} canBackdate={caps.past}
        onSaved={(e) => { setForm(null); changed(); go({ open: e.id }); }} />
    </div>
  );
}
