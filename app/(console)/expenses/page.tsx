"use client";

import { Suspense } from "react";
import ExpensesView from "../../components/ExpensesView";
import RouteGuard from "../../components/ui/RouteGuard";
import { PAGE_PERMS } from "../../data/navData";

export default function Page() {
  return (
    <RouteGuard anyOf={PAGE_PERMS.expenses}>
      <Suspense fallback={null}>
        <ExpensesView />
      </Suspense>
    </RouteGuard>
  );
}
