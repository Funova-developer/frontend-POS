"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { FaConciergeBell, FaQrcode } from "react-icons/fa";
import { makeQrApi } from "../../lib/api/qrApi";
import { useAuth } from "../../context/AuthContext";
import { ATTENTION_EVENTS, beep, useLiveStream } from "../../lib/useLiveStream";

/**
 * A small strip that tells cashier, captain and manager that guests have ordered or called from their phone.
 * It only shows for people who may act on QR orders, and only when something is waiting.
 */
export default function QrInbox({ outletId }: { outletId: string | null }) {
  const { can } = useAuth();
  const allowed = !!outletId && (can("guest.operate", outletId) || can("guest.manage", outletId));
  const api = useMemo(() => makeQrApi(outletId), [outletId]);
  const [n, setN] = useState({ orders: 0, calls: 0, tables: [] as string[] });

  const load = useCallback(async () => {
    if (!allowed) return;
    try {
      const [o, c] = await Promise.all([api.orders("pending"), api.requests()]);
      const names = [...new Set([...o.data.map((x) => x.table?.name ?? "Pickup"), ...c.data.map((x) => x.table.name)])];
      setN({ orders: o.data.length, calls: c.data.length, tables: names });
    } catch { /* the strip is only a hint: the QR page shows real errors */ }
  }, [api, allowed]);
  useLiveStream({ outletId, channels: ["service"], enabled: allowed, onChange: () => void load(), onEvent: (t) => { if (ATTENTION_EVENTS.has(t)) beep(); }, pollSeconds: 15 });

  if (!allowed || n.orders + n.calls === 0) return null;
  return (
    <Link href="/qr-ordering" className="d-flex align-items-center gap-3 rounded-3 px-3 py-2 text-decoration-none" role="status"
      style={{ background: "var(--accent-soft)", border: "1px solid var(--accent)", color: "var(--text-primary)" }}>
      <span className="d-inline-flex align-items-center gap-2 fw-semibold"><FaQrcode aria-hidden /> Guests on their phone</span>
      {n.orders > 0 && <span className="fw-semibold">{n.orders} {n.orders === 1 ? "order" : "orders"} to accept</span>}
      {n.calls > 0 && <span className="d-inline-flex align-items-center gap-1 fw-semibold"><FaConciergeBell aria-hidden /> {n.calls} {n.calls === 1 ? "call" : "calls"}</span>}
      <span className="text-secondary small text-truncate">{n.tables.slice(0, 4).join(", ")}{n.tables.length > 4 ? ` +${n.tables.length - 4}` : ""}</span>
      <span className="ms-auto fw-semibold">Open</span>
    </Link>
  );
}
