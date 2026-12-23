"use client";

import { useRouter } from "next/navigation";
import DashboardView from "../../components/DashboardView";
import { PAGE_PATH } from "../../data/navData";

export default function DashboardPage() {
  const router = useRouter();
  return <DashboardView onNavigate={(page) => router.push(PAGE_PATH[page])} />;
}
