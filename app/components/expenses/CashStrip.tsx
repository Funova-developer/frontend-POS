"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { FaArrowRight, FaPiggyBank, FaWallet } from "react-icons/fa";
import { makeCashApi, type Overview } from "../../lib/api/cashApi";
import { formatRupees } from "../../lib/money";
import { Card, COLOR, Figure } from "../cash/ui";

/** The cash of the outlet right now, so the person who writes a cash expense sees what is left in the safe and the petty box. */
export default function CashStrip({ outletId, refreshKey }: { outletId: string; refreshKey: number }) {
  const api = useMemo(() => makeCashApi(outletId), [outletId]);
  const [o, setO] = useState<Overview | null>(null);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => { api.overview().then((r) => { if (live) setO(r); }).catch(() => { if (live) setO(null); }); }, 0);
    return () => { live = false; clearTimeout(t); };
  }, [api, refreshKey]);
  if (!o) return null;
  return (
    <Card pad="14px 18px">
      <div className="d-flex flex-wrap align-items-stretch gap-3">
        <div style={{ flex: "1 1 220px" }}><Figure icon={<FaPiggyBank />} color="var(--accent)" label="Main cash (safe)" value={formatRupees(o.main_paise)} hint="What the book says is in the safe" /></div>
        {o.settings.petty_enabled && <div style={{ flex: "1 1 220px" }}><Figure icon={<FaWallet />} color={COLOR.petty} label="Petty cash" value={formatRupees(o.petty_paise)} hint="For small daily spends" /></div>}
        <Link href={`/cash?outlet=${outletId}`} className="d-flex align-items-center gap-2 fw-semibold text-decoration-none ms-auto" style={{ color: "var(--accent)", fontSize: 14 }}>Transfer, close the day, or open the cash drawer <FaArrowRight size={12} /></Link>
      </div>
    </Card>
  );
}
