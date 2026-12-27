"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { menuApi, type OutletMenuItem } from "../../lib/api/menuApi";
import { ApiError } from "../../lib/apiClient";
import { useToast } from "../../context/ToastContext";
import { useLiveStream } from "../../lib/useLiveStream";
import Button from "../ui/Button";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { Section, Toggle } from "./shared";

/** Today's stock for guests: switch a dish off when it is finished and the guest menu stops offering it at once. */
export default function StockTab({ outletId }: { outletId: string }) {
  const [items, setItems] = useState<OutletMenuItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [working, setWorking] = useState<string | null>(null);
  const toast = useToast();

  const load = useCallback(async () => {
    try { const m = await menuApi.outletMenu(outletId); setItems(m.items); setError(null); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the menu."); }
  }, [outletId]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  useLiveStream({ outletId, channels: ["kds"], onChange: () => void load(), pollSeconds: 30 });

  const shown = useMemo(() => (items ?? []).filter((i) => i.is_active && i.listed && (!q.trim() || i.name.toLowerCase().includes(q.trim().toLowerCase()))), [items, q]);
  const out = (items ?? []).filter((i) => !i.available_now && i.is_active).length;

  const flip = async (i: OutletMenuItem, available: boolean) => {
    setWorking(i.id);
    try { await menuApi.setItemAvailability(outletId, i.id, { available, ...(available ? {} : { reason: "Finished" }) }); await load(); toast.success(available ? `${i.name} is back.` : `${i.name} is sold out for guests.`); }
    catch (e) { toast.error(e instanceof ApiError ? e.message : "Could not change it."); } finally { setWorking(null); }
  };
  const reset = async () => { try { await menuApi.resetAvailability(outletId); await load(); toast.success("Everything is back on the menu."); } catch (e) { toast.error(e instanceof ApiError ? e.message : "Could not reset."); } };

  if (error && !items) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!items) return <LoadingState label="Loading the menu..." />;
  return (
    <Section title="Sold out today" subtitle="Switch a dish off when it is finished. Guests see it greyed out, and nobody can order it. The same board is on the Menu page."
      aside={out > 0 ? <Button size="sm" variant="secondary" onClick={() => void reset()}>Bring all {out} back</Button> : undefined}>
      <input className="fv-input mb-2" placeholder="Search a dish" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search a dish" />
      {shown.length === 0 ? <EmptyState title="No dishes found" description="Try another name." /> : shown.map((i) => (
        <div key={i.id} className="border-top"><Toggle label={i.name} help={i.available_now ? "Guests can order it" : `Sold out${i.unavailable_reason ? ` · ${i.unavailable_reason}` : ""}`} checked={i.available_now} disabled={working === i.id} onChange={(v) => void flip(i, v)} /></div>
      ))}
    </Section>
  );
}
