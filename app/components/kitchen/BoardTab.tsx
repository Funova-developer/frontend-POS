"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FaBolt, FaCheck, FaFire, FaPause, FaUndo, FaVolumeMute, FaVolumeUp } from "react-icons/fa";
import { type KdsActionBody, type KdsApi, type KdsItem, type KdsQueue, type KdsStation, type KdsTicket } from "../../lib/api/kdsApi";
import { ApiError } from "../../lib/apiClient";
import { useToast } from "../../context/ToastContext";
import { ITEM_LABEL, LEVEL_LABEL, LEVEL_TONE, minutesText, newTicketKeys, ORDER_TYPE, skippedText, sortTickets, ticketTitle } from "../../lib/kitchenText";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import { usePolling } from "../qr/shared";
import { useBeep } from "./shared";

const COLUMNS: Array<{ state: KdsTicket["state"]; title: string; empty: string }> = [
  { state: "new", title: "New", empty: "Nothing waiting." },
  { state: "cooking", title: "Cooking", empty: "Nothing on the fire." },
  { state: "ready", title: "Ready to hand over", empty: "No dish is waiting for the waiter." },
];

/** The live kitchen screen: tickets in three columns. Cooks tap one button per ticket. */
export default function BoardTab({ api, canOperate }: { api: KdsApi; canOperate: boolean }) {
  const [queue, setQueue] = useState<KdsQueue | null>(null);
  const [stations, setStations] = useState<KdsStation[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [muted, setMuted] = useState(true);
  const seen = useRef<Set<string> | null>(null);
  const lateSeen = useRef<Set<string>>(new Set());
  const toast = useToast();
  const beep = useBeep();

  useEffect(() => { let live = true; void api.stations().then((r) => { if (live) setStations(r.data); }).catch(() => undefined); return () => { live = false; }; }, [api]);

  const load = useCallback(async () => {
    try {
      const q = await api.queue(picked);
      setQueue(q); setError(null);
      const fresh = newTicketKeys(seen.current, q.tickets);
      const lateNow = q.tickets.filter((t) => t.level === "late" && !lateSeen.current.has(t.key));
      lateNow.forEach((t) => lateSeen.current.add(t.key));
      if (seen.current && !muted) {
        if (fresh.length && q.settings.sound_new) beep("new");
        else if (lateNow.length && q.settings.sound_late) beep("late");
      }
      seen.current = new Set(q.tickets.map((t) => t.key));
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load the kitchen screen."); }
  }, [api, picked, muted, beep]);
  usePolling(load, 5000);
  useEffect(() => { seen.current = null; lateSeen.current = new Set(); }, [picked]);

  const act = async (key: string, body: KdsActionBody, done: string) => {
    setBusyKey(key);
    try {
      const r = await api.act(body);
      if (r.applied.length) toast.success(done, "Done");
      else if (r.skipped.length) toast.warning(skippedText(r.skipped[0].reason), "Not done");
      else toast.info("It was already like that.", "No change");
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      toast.error(code === "KDS_ITEMS_NOT_FOUND" ? "Those dishes are gone from the kitchen. The screen is refreshed." : e instanceof ApiError ? e.message : "Could not do that. Check the internet and try again.", "Not done");
    } finally { setBusyKey(null); void load(); }
  };

  const grouped = useMemo(() => {
    const g: Record<string, KdsTicket[]> = { new: [], cooking: [], ready: [] };
    for (const t of queue?.tickets ?? []) (t.state === "held" ? g.new : g[t.state]).push(t);
    return { new: sortTickets(g.new), cooking: sortTickets(g.cooking), ready: sortTickets(g.ready) };
  }, [queue]);

  if (error && !queue) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!queue) return <LoadingState label="Opening the kitchen screen..." />;
  const stationScope = (t: KdsTicket) => ({ order_id: t.order_id, round_no: t.round_no, ...(picked.length ? { stations: picked } : {}) });
  const nothing = queue.tickets.length === 0;

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <button type="button" className={`pos-pill ${picked.length === 0 ? "active" : ""}`} onClick={() => setPicked([])}>All stations</button>
        {stations.map((s) => {
          const on = picked.includes(s.code);
          return <button key={s.code} type="button" className={`pos-pill ${on ? "active" : ""}`} aria-pressed={on} onClick={() => setPicked((p) => (on ? p.filter((x) => x !== s.code) : [...p, s.code]))}>{s.name}{s.waiting + s.cooking > 0 ? ` · ${s.waiting + s.cooking}` : ""}</button>;
        })}
        <span className="ms-auto d-flex align-items-center gap-2">
          {error && <span className="text-danger" style={{ fontSize: "0.8rem" }} role="status">Connection problem, retrying...</span>}
          <Button variant="ghost" size="sm" leftIcon={muted ? <FaVolumeMute /> : <FaVolumeUp />} onClick={() => { setMuted((m) => !m); if (muted) beep("new"); }} aria-pressed={!muted}>{muted ? "Sound off" : "Sound on"}</Button>
        </span>
      </div>
      {!canOperate && <div className="alert alert-info py-2" role="note" style={{ fontSize: "0.85rem" }}>You can watch the kitchen but not change it. Ask the owner for the kitchen permission to start or finish dishes.</div>}
      {nothing ? (
        <EmptyState title="The kitchen is clear" description="New orders appear here the moment the waiter sends them." />
      ) : (
        <div className="row g-3">
          {COLUMNS.map((c) => (
            <div className="col-12 col-lg-4" key={c.state}>
              <div className="d-flex align-items-center justify-content-between mb-2"><h2 className="h6 fw-bold mb-0">{c.title}</h2><span className="pos-pill" style={{ minHeight: 26, fontSize: "0.75rem" }}>{grouped[c.state as "new"].length}</span></div>
              <div className="d-flex flex-column gap-2">
                {grouped[c.state as "new"].length === 0 && <div className="text-secondary" style={{ fontSize: "0.84rem" }}>{c.empty}</div>}
                {grouped[c.state as "new"].map((t) => <TicketCard key={t.key} t={t} canOperate={canOperate} busy={busyKey === t.key} scope={stationScope(t)} onAct={(body, done) => act(t.key, body, done)} />)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ItemLine({ i }: { i: KdsItem }) {
  const cancelled = i.status === "cancelled";
  return (
    <li className="py-1" style={{ opacity: cancelled ? 0.6 : 1 }}>
      <div className="d-flex gap-2 align-items-baseline">
        <span className="fw-bold">{i.quantity}×</span>
        <span className={cancelled ? "text-decoration-line-through" : "fw-semibold"}>{i.name}{i.variant ? ` (${i.variant})` : ""}</span>
        {i.rush && <FaBolt className="text-danger flex-shrink-0" title="Rush" aria-label="Rush" />}
        {i.status !== "sent" && <span className="ms-auto text-secondary" style={{ fontSize: "0.74rem" }}>{i.held ? "On hold" : ITEM_LABEL[i.status]}</span>}
      </div>
      {(i.modifiers.length > 0 || i.combo.length > 0) && <div className="text-secondary" style={{ fontSize: "0.8rem" }}>{[...i.modifiers, ...i.combo].join(", ")}</div>}
      {i.allergens.length > 0 && <div style={{ fontSize: "0.78rem", color: "var(--bs-danger, #b42318)" }}>Allergens: {i.allergens.join(", ")}</div>}
      {i.note && <div style={{ fontSize: "0.82rem" }}>“{i.note}”</div>}
      {cancelled && <div className="fw-semibold text-danger" style={{ fontSize: "0.78rem" }}>The waiter cancelled this dish</div>}
    </li>
  );
}

function TicketCard({ t, canOperate, busy, scope, onAct }: { t: KdsTicket; canOperate: boolean; busy: boolean; scope: { order_id: string; round_no: number | null; stations?: string[] }; onAct: (b: KdsActionBody, done: string) => void }) {
  const cancelled = t.items.filter((i) => i.status === "cancelled");
  const live = t.items.filter((i) => i.status !== "cancelled");
  const held = live.some((i) => i.held);
  const oldest = Math.max(0, ...live.map((i) => i.elapsed_minutes));
  const tk = { ticket: scope };
  const border = t.level === "late" ? "var(--bs-danger, #b42318)" : t.level === "warn" ? "var(--bs-warning, #b54708)" : "var(--border-color, #d0d5dd)";
  return (
    <article className="pos-surface p-3" style={{ borderLeft: `4px solid ${border}` }} aria-label={ticketTitle(t)}>
      <div className="d-flex justify-content-between align-items-start gap-2">
        <div>
          <div className="fw-bold">{ticketTitle(t)} {t.rush && <FaBolt className="text-danger" aria-label="Rush" />}</div>
          <div className="text-secondary" style={{ fontSize: "0.78rem" }}>{ORDER_TYPE[t.order_type]}{t.captain ? ` · ${t.captain}` : ""}{t.covers ? ` · ${t.covers} guests` : ""}</div>
        </div>
        <div className="text-end"><StatusChip tone={LEVEL_TONE[t.level]}>{LEVEL_LABEL[t.level]}</StatusChip><div className="text-secondary mt-1" style={{ fontSize: "0.76rem" }}>{minutesText(oldest)}</div></div>
      </div>
      <ul className="list-unstyled mb-2 mt-2" style={{ fontSize: "0.9rem" }}>{t.items.map((i) => <ItemLine key={i.id} i={i} />)}</ul>
      {canOperate && (
        <div className="d-flex flex-wrap gap-2">
          {cancelled.length > 0 && <Button size="sm" variant="warning" loading={busy} onClick={() => onAct({ action: "ack_cancel", item_ids: cancelled.map((i) => i.id) }, "Cancellation seen.")}>OK, I saw the cancel</Button>}
          {live.length > 0 && t.state === "new" && !held && <Button size="sm" loading={busy} leftIcon={<FaFire />} onClick={() => onAct({ action: "start", ...tk }, "Cooking started.")}>Start cooking</Button>}
          {held && <Button size="sm" loading={busy} leftIcon={<FaFire />} onClick={() => onAct({ action: "fire", ...tk }, "Sent to cook.")}>Fire now</Button>}
          {!held && live.length > 0 && t.state === "new" && <Button size="sm" variant="secondary" loading={busy} leftIcon={<FaPause />} onClick={() => onAct({ action: "hold", ...tk }, "Put on hold.")}>Hold</Button>}
          {t.state === "cooking" && <Button size="sm" variant="success" loading={busy} leftIcon={<FaCheck />} onClick={() => onAct({ action: "ready", ...tk }, "Marked ready.")}>Ready</Button>}
          {t.state === "cooking" && <Button size="sm" variant="ghost" loading={busy} leftIcon={<FaUndo />} onClick={() => onAct({ action: "undo", ...tk }, "Moved back to New.")}>Not started</Button>}
          {t.state === "ready" && <Button size="sm" variant="success" loading={busy} leftIcon={<FaCheck />} onClick={() => onAct({ action: "serve", ...tk }, "Handed over.")}>Handed over</Button>}
          {t.state === "ready" && <Button size="sm" variant="ghost" loading={busy} leftIcon={<FaUndo />} onClick={() => onAct({ action: "recall", ...tk }, "Sent back to the kitchen.")}>Make again</Button>}
          {live.length > 0 && <Button size="sm" variant="ghost" loading={busy} leftIcon={<FaBolt />} onClick={() => onAct({ action: t.rush ? "unrush" : "rush", ...tk }, t.rush ? "Rush removed." : "Marked rush.")}>{t.rush ? "Remove rush" : "Rush"}</Button>}
        </div>
      )}
    </article>
  );
}
